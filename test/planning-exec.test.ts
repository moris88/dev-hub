import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { appendBugs, setTaskMark, streamPreview, writeRefusal } from '@shared/planning/changes'
import { packageJsonRefusal, parsePackageRequests, scriptSignatures } from '@shared/planning/commands'
import { unifiedDiff } from '@shared/planning/diff'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir() } }))
vi.mock('../src/main/services/app-notify', () => ({ notifyApp: () => {} }))

const ai = vi.hoisted(() => ({
  results: [] as unknown[],
  prompts: [] as string[],
  paths: ['src/a.ts'] as string[],
  fail: '',
  during: null as null | (() => Promise<void>),
  text: '',
  update: [] as unknown[],
}))
vi.mock('../src/main/services/app-config', () => ({
  getStorage: () => ({ listGitRepos: async () => [] }),
}))
vi.mock('../src/main/services/ai-usage', () => ({ recordUsage: vi.fn() }))
vi.mock('../src/main/services/ai', () => ({
  explain: (e: unknown) => e,
  callTool: async (_s: string, prompt: string, tool: { name: string }) => {
    if (tool.name !== 'submit_doc_update') return { input: { paths: ai.paths }, model: 'm' }
    ai.prompts.push(prompt)
    return { input: ai.update.shift(), model: 'm' }
  },
  client: async () => ({
    model: 'm',
    userSystem: '',
    anthropic: {
      messages: {
        stream: (body: { messages: { content: string }[] }) => {
          ai.prompts.push(body.messages[0]?.content ?? '')
          let listener: (d: string) => void = () => {}
          return {
            on: (_e: string, l: (d: string) => void) => {
              listener = l
            },
            finalMessage: async () => {
              if (ai.fail) throw new Error(ai.fail)
              if (ai.text) {
                listener(ai.text)
                return {
                  content: [{ type: 'text', text: ai.text }],
                  stop_reason: 'end_turn',
                  usage: {},
                }
              }
              const input = ai.results.shift()
              listener(JSON.stringify(input))
              await ai.during?.()
              return {
                content: [{ type: 'tool_use', input }],
                stop_reason: 'tool_use',
                usage: {},
              }
            },
          }
        },
      },
    },
  }),
}))

import { generate } from '../src/main/services/planning/agent'
import * as closing from '../src/main/services/planning/closing'
import { approveDoc, saveDraft } from '../src/main/services/planning/documents'
import * as exec from '../src/main/services/planning/execute'
import * as planning from '../src/main/services/planning/session'

describe('Planning: modifiche', () => {
  it('vieta percorsi fuori cartella, riservati o gestiti dall’app', () => {
    for (const bad of [
      '../x',
      '/etc/x',
      'C:/x',
      '.git/hooks/pre-commit',
      'a/.GIT/x',
      'GIT~1/config',
      '.env',
      'node_modules/a.js',
      'TODO.md',
      'pnpm-lock.yaml',
      'a/con.ts',
      'a./b',
    ])
      expect(writeRefusal(bad, []), bad).toBeTruthy()
    expect(writeRefusal('src/a.ts', [])).toBeNull()
    expect(writeRefusal('docs/todo.md', [])).toBeNull()
    expect(writeRefusal('src/a.ts', ['src/**'])).toBeTruthy()
  })

  it('aggiorna solo la casella del task e accoda i bug', () => {
    const todo = '# TODO\r\n- [ ] uno\r\n  - [ ] nota\r\n- [ ] due\r\n'
    expect(setTaskMark(todo, 1, 'running')).toBe('# TODO\r\n- [ ] uno\r\n  - [ ] nota\r\n- [~] due\r\n')
    const first = appendBugs('', [{ description: 'a | b\nc', file: '', severity: 'alta' }])
    expect(first).toContain('| BUG-001 | a \\| b c | — | alta | Aperto |')
    const second = appendBugs(`${first}\nnote mie\n`, [{ description: 'd', file: 'x', severity: 'bassa' }])
    expect(second.indexOf('BUG-002')).toBeLessThan(second.indexOf('note mie'))
  })

  it('mostra il file in arrivo e il diff', () => {
    const raw = '{"files":[{"path":"src/a.ts","action":"create","content":"uno\\ndue \\"x\\" \\u00e'
    expect(streamPreview(raw)).toEqual({
      file: 'src/a.ts',
      code: 'uno\ndue "x" ',
    })
    expect(unifiedDiff('a\nb\nc\n', 'a\nB\nc\n')).toBe('@@ -1,3 +1,3 @@\n a\n-b\n+B\n c')
    expect(unifiedDiff('', 'x\n')).toBe('@@ -0,0 +1,1 @@\n+x')
    expect(unifiedDiff('x', 'x')).toBe('')
  })
})

describe('Planning: comandi', () => {
  it('accetta solo nomi e versioni semplici', () => {
    expect(parsePackageRequests([{ name: '@scope/x', version: '~1.2' }])).toEqual([
      { name: '@scope/x', version: '1.2', dev: false },
    ])
    expect(parsePackageRequests([{ name: 'x', version: '1 || curl' }])[0]?.version).toBe('')
    for (const name of ['-g', 'x; rm -rf /', 'https://x/y.tgz', 'a&b'])
      expect(() => parsePackageRequests([{ name }])).toThrow()
  })

  it('protegge dipendenze, configurazioni e firma degli script', () => {
    expect(packageJsonRefusal('{"name":"a"}', '{"name":"b","scripts":{"x":"y"}}')).toBeNull()
    expect(packageJsonRefusal(null, '{"dependencies":{}}')).toBeNull()
    expect(packageJsonRefusal(null, '{"packageManager":"pnpm@1.0.0"}')).toMatch(/packageManager/)
    expect(packageJsonRefusal('{}', '{')).toMatch(/JSON/)
    for (const file of ['.npmrc', 'a/.yarnrc.yml', '.pnpmfile.cjs', 'pnpm-workspace.yaml', '.yarn/x.cjs'])
      expect(writeRefusal(file, []), file).toBeTruthy()
    expect(
      scriptSignatures({
        scripts: { test: 't', posttest: 'p', 'bad name': 'x' },
      }),
    ).toEqual([
      { name: 'test', signature: 'test: t\nposttest: p' },
      { name: 'posttest', signature: 'posttest: p' },
    ])
  })
})

describe('Planning: esecuzione', { timeout: 30_000 }, () => {
  let tmp = ''
  let dir = ''
  let id = ''
  let planDir = ''
  /** I documenti del planning stanno nella sua cartella (`planning/<nome>`), CLAUDE.md e README.md nella radice. */
  const at = async (name: string) => {
    const s = await planning.readSession(dir, id).catch(() => null)
    if (s) planDir = s.dir
    return /^(PLAN|TODO|BUGS|ENDING|TESTING)\.md$/.test(name)
      ? path.join(dir, planDir, name)
      : path.join(dir, name)
  }
  const read = async (name: string) => fs.readFile(await at(name), 'utf-8')
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir }).toString().trim()
  const edit = (find: string, replace: string) => ({
    files: [{ path: 'src/a.ts', action: 'edit', edits: [{ find, replace }] }],
    summary: 'fatto',
  })
  const run = () => exec.runTask(dir, id, crypto.randomUUID(), () => {})

  beforeAll(async () => {
    tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-plan-exec-')))
  })
  afterAll(async () => {
    await fs.rm(tmp, { recursive: true, force: true })
  })
  beforeEach(async () => {
    dir = path.join(tmp, 'app')
    await fs.rm(dir, { recursive: true, force: true })
    await fs.mkdir(path.join(dir, 'src'), { recursive: true })
    await fs.writeFile(path.join(dir, 'src/a.ts'), '\uFEFFexport const a = 1\r\nexport const b = 2\r\n')
    await fs.writeFile(path.join(dir, 'src/other.ts'), 'x\n')
    git('init', '-q', '-b', 'main')
    git('config', 'user.email', 't@t')
    git('config', 'user.name', 't')
    git('config', 'core.autocrlf', 'false')
    git('add', '-A')
    git('commit', '-qm', 'base')
    Object.assign(ai, {
      results: [],
      prompts: [],
      paths: ['src/a.ts'],
      fail: '',
      during: null,
      text: '',
      update: [],
    })
    const s = await planning.startSession(dir, 'create')
    id = s.id
    await planning.change(dir, id, (x) => ({
      ...x,
      contextAt: '2026-12-22T10:00:00.000Z',
      contextDoc: '# Progetto',
    }))
    await planning.advance(dir, id)
    await planning.saveRequirements(dir, id, {
      functional: 'Filtro per data',
      nonFunctional: '',
      extra: '',
    })
    await planning.advance(dir, id)
    const plan = [
      'Riepilogo requisito',
      'File/Codice esistente da modificare',
      'Nuovo codice/componenti da creare',
      'Nuovi pacchetti npm da installare',
      'Punti di attenzione e rischi',
      'Dubbi e Domande per l’utente',
    ]
    await saveDraft(dir, id, 'PLAN', `# P\n${plan.map((h) => `## ${h}\nx`).join('\n')}`)
    await approveDoc(dir, id, 'PLAN', false)
    await saveDraft(
      dir,
      id,
      'TODO',
      '# TODO\nLegenda\n- [ ] cambia a\n- [ ] cambia b\n- [ ] chiave (manuale)',
    )
    await approveDoc(dir, id, 'TODO', false)
  })

  it('parte solo con l’albero pulito, sul ramo proposto', async () => {
    await fs.writeFile(path.join(dir, 'src/other.ts'), 'sporco\n')
    expect((await exec.executionInfo(dir, id)).dirty).toEqual(['src/other.ts'])
    await expect(exec.startExecution(dir, id, 'planning/x')).rejects.toThrow(/non committate/)
    await expect(run()).rejects.toThrow(/Prima avvia/)
    git('checkout', '--', 'src/other.ts')
    const info = await exec.executionInfo(dir, id)
    expect(info).toMatchObject({
      dirty: [],
      suggestedBranch: 'planning/filtro-per-data',
    })
    const s = await exec.startExecution(dir, id, info.suggestedBranch)
    expect(s.git.branch).toBe('planning/filtro-per-data')
    await expect(planning.backTo(dir, id, 'todo')).rejects.toThrow(/già iniziata/)
    git('switch', '-q', 'main')
    await expect(run()).rejects.toThrow(/torna lì/)
  })

  it('esegue i task in ordine mantenendo BOM e a capo, e annulla l’ultimo', async () => {
    await exec.startExecution(dir, id, '')
    ai.results = [
      edit('a = 1', 'a = 10'),
      {
        ...edit('b = 2', 'b = 20'),
        bugs: [{ description: 'nome ambiguo', severity: 'bassa' }],
      },
    ]
    expect((await run()).status).toBe('done')
    expect(await read('src/a.ts')).toBe('\uFEFFexport const a = 10\r\nexport const b = 2\r\n')
    expect(await read('TODO.md')).toContain('- [X] cambia a')
    const second = await run()
    expect(ai.prompts.at(-1)).toContain('cambia a — fatto')
    expect(await read('BUGS.md')).toContain('nome ambiguo')
    const [t1, t2] = second.session.tasks
    const [diff] = await exec.taskDiff(dir, id, t2?.id)
    expect(diff?.patch).toContain('+export const b = 20')
    expect((await run()).status).toBe('manual')
    expect(await read('TODO.md')).toContain('- [#] chiave (manuale)')
    await expect(exec.restoreTask(dir, id, t1?.id, false)).rejects.toThrow(/sull’ultimo/)
    const t3 = second.session.tasks[2]
    await exec.restoreTask(dir, id, t3?.id, false)
    // modificato a mano dopo il task: serve la conferma
    await fs.appendFile(path.join(dir, 'src/a.ts'), '// mio\r\n')
    expect((await exec.restoreTask(dir, id, t2?.id, false)).conflicts).toEqual(['src/a.ts'])
    expect(await read('src/a.ts')).toContain('// mio')
    const back = await exec.restoreTask(dir, id, t2?.id, true)
    expect(back.session.tasks[1]?.status).toBe('todo')
    expect(await read('src/a.ts')).toBe('\uFEFFexport const a = 10\r\nexport const b = 2\r\n')
  })

  it('riprova una volta, poi blocca, annota il bug e non scrive niente', async () => {
    await exec.startExecution(dir, id, '')
    ai.results = [edit('non c’è', 'x'), edit('a = 1', 'a = 3')]
    expect((await run()).status).toBe('done')
    expect(ai.prompts[1]).toContain('non trovo')
    const before = await read('src/a.ts')
    // file mai letto, percorso fuori dalla cartella
    ai.results = [
      { files: [{ path: 'src/other.ts', action: 'delete' }], summary: '' },
      {
        files: [{ path: '../fuori.ts', action: 'create', content: 'x' }],
        summary: '',
      },
    ]
    const out = await run()
    expect(out.status).toBe('blocked')
    expect(out.session.tasks[1]?.status).toBe('todo')
    expect(await read('TODO.md')).toContain('- [ ] cambia b')
    expect(await read('BUGS.md')).toContain('bloccato')
    expect(await read('src/a.ts')).toBe(before)
    expect(await read('src/other.ts')).toBe('x\n')
    await expect(fs.stat(path.join(tmp, 'fuori.ts'))).rejects.toThrow()
  })

  it('non sovrascrive un file cambiato nel frattempo; gli errori di rete non sono bug', async () => {
    await exec.startExecution(dir, id, '')
    ai.results = [edit('a = 1', 'a = 5')]
    ai.during = () => fs.writeFile(path.join(dir, 'src/a.ts'), 'mio\n')
    await expect(run()).rejects.toThrow(/cambiato/)
    ai.during = null
    ai.fail = 'rete assente'
    await expect(run()).rejects.toThrow(/rete/)
    expect(await read('src/a.ts')).toBe('mio\n')
    expect((await planning.inspectFolder(dir)).sessions[0]?.tasks[0]?.status).toBe('todo')
    await expect(read('BUGS.md')).rejects.toThrow()
  })

  const PKG = JSON.stringify(
    {
      name: 'app',
      scripts: { pretest: 'node -e "1"', test: 'node check.js' },
    },
    null,
    2,
  )
  /** Il controllo passa solo se `a` non è stato rotto. */
  async function withProject() {
    await fs.writeFile(path.join(dir, 'package.json'), PKG)
    await fs.writeFile(
      path.join(dir, 'check.js'),
      "if (require('fs').readFileSync('src/a.ts','utf8').includes('ROTTO')) { console.log('a è rotto'); process.exit(1) }",
    )
    git('add', '-A')
    git('commit', '-qm', 'progetto')
    await exec.startExecution(dir, id, '')
  }
  const approve = async () => {
    const { scripts } = await exec.scriptsInfo(dir, id)
    return exec.setChecks(
      dir,
      id,
      scripts.filter((s) => s.name === 'test'),
    )
  }
  const quiet = () => {}

  it('esegue solo lo script approvato così com’era, segnala il fallimento e fa correggere', async () => {
    await withProject()
    await expect(exec.setChecks(dir, id, [{ name: 'test', signature: 'test: altro' }])).rejects.toThrow(
      /cambiato/,
    )
    expect((await approve()).settings.checks[0]?.signature).toBe('pretest: node -e "1"\ntest: node check.js')
    const original = await read('src/a.ts')
    ai.results = [edit('a = 1', 'a = "ROTTO"'), edit('"ROTTO"', '7')]
    const out = await run()
    expect(out.status).toBe('checks')
    expect(out.session.tasks[0]?.checks[0]).toMatchObject({ ok: false })
    expect(out.session.tasks[0]?.checks[0]?.output).toContain('a è rotto')
    expect(await read('BUGS.md')).toContain('Controllo «test» fallito')
    const t1 = out.session.tasks[0]?.id
    const fixed = await exec.fixTask(dir, id, t1, 'f1', quiet)
    expect(ai.prompts.at(-1)).toContain('a è rotto')
    expect(fixed.status).toBe('done')
    expect(fixed.session.tasks[0]?.checks[0]).toMatchObject({ ok: true })
    // l'annullamento torna all'inizio del task, non a metà della correzione
    await exec.restoreTask(dir, id, t1, false)
    expect(await read('src/a.ts')).toBe(original)
  }, 30_000)

  it('non esegue uno script cambiato dopo l’approvazione', async () => {
    await withProject()
    await approve()
    const marker = path.join(dir, 'eseguito')
    await fs.writeFile(
      path.join(dir, 'package.json'),
      PKG.replace('node check.js', "node -e \\\"require('fs').writeFileSync('eseguito','')\\\""),
    )
    const out = await exec.checkNow(dir, id, '', 'c1', quiet)
    expect(out.checks[0]?.output).toMatch(/cambiato/)
    await expect(fs.stat(marker)).rejects.toThrow()
    expect((await exec.scriptsInfo(dir, id)).scripts.find((s) => s.name === 'test')).toMatchObject({
      approved: false,
      changed: true,
    })
  })

  it('chiede conferma per i pacchetti e non lascia cambiare le dipendenze a mano', async () => {
    await withProject()
    const sneaky = {
      files: [
        {
          path: 'package.json',
          action: 'edit',
          edits: [
            {
              find: '"name": "app",',
              replace: '"name": "app", "dependencies": { "x": "1" },',
            },
          ],
        },
      ],
      summary: '',
    }
    ai.paths = ['package.json', 'src/a.ts']
    ai.results = [
      sneaky,
      {
        ...edit('a = 1', 'a = 4'),
        packages: [{ name: 'zod', version: '^3.2.1', dev: true }],
      },
    ]
    const out = await run()
    expect(ai.prompts[1]).toContain('i pacchetti si chiedono')
    expect(out.status).toBe('installs')
    expect(await read('package.json')).toBe(PKG)
    expect(out.session.installs).toMatchObject([
      { id: 'i1', name: 'zod', version: '3.2.1', status: 'pending' },
    ])
    expect((await exec.scriptsInfo(dir, id)).installCommands.i1).toBe(
      'npm install --save-dev zod@3.2.1 --ignore-scripts',
    )
    if (process.platform === 'win32') return
    const bin = path.join(tmp, 'bin')
    await fs.mkdir(bin, { recursive: true })
    await fs.writeFile(path.join(bin, 'npm'), '#!/bin/sh\necho "$@" > args.txt\n', { mode: 0o755 })
    const before = process.env.PATH
    process.env.PATH = `${bin}${path.delimiter}${before}`
    try {
      const done = await exec.install(dir, id, 'i1', 'n1', quiet)
      expect(done.ok).toBe(true)
      expect(done.session.installs[0]?.status).toBe('installed')
      expect(await read('args.txt')).toBe('install --save-dev zod@3.2.1 --ignore-scripts\n')
      await expect(exec.install(dir, id, 'i1', 'n2', quiet)).rejects.toThrow(/in attesa/)
    } finally {
      process.env.PATH = before
    }
  }, 30_000)

  const write = (kind: string) =>
    generate(dir, id, { runId: crypto.randomUUID(), kind, instruction: '' }, () => {})
  const skipRest = async () => {
    for (const t of (await planning.inspectFolder(dir)).sessions[0]?.tasks ?? [])
      if (t.status === 'todo') await exec.markTask(dir, id, t.id, 'skip')
  }
  const reports = async () => {
    ai.text =
      '# Fine\n## Changelog\ncambiato a\n## File creati e modificati\n- inventato.ts\n## Note di rilascio\nn'
    const ending = (await write('ENDING')).session.drafts.ENDING ?? ''
    await approveDoc(dir, id, 'ENDING', true)
    ai.text = '# Test\n## Preparazione\nx\n## Passi di test\n1. apri\n'
    await write('TESTING')
    await approveDoc(dir, id, 'TESTING', true)
    ai.text = ''
    return ending
  }

  it('chiude: resoconto, problema segnalato, aggiornamento di CLAUDE.md e pulizia', async () => {
    await fs.writeFile(path.join(dir, 'CLAUDE.md'), '# Mio\r\n\r\nValore: 1\r\nResto\r\n')
    await exec.startExecution(dir, id, '')
    await expect(planning.advance(dir, id)).rejects.toThrow(/task da affrontare/)
    ai.results = [edit('a = 1', 'a = 10')]
    await run()
    await skipRest()
    expect((await planning.advance(dir, id)).step).toBe('closing')
    await expect(closing.validate(dir, id)).rejects.toThrow(/Prima approva/)
    await expect(write('CLAUDE')).rejects.toThrow(/test sono andati bene/)
    // l'elenco dei file lo scrive l'app, non l'AI
    const ending = await reports()
    expect(ending).toContain('- `src/a.ts` (modificato)')
    expect(ending).not.toContain('inventato')
    expect(await read('ENDING.md')).toBe(ending)

    const back = await closing.reportProblem(dir, id, 'il filtro non va\nsu date vuote')
    expect(back.step).toBe('execution')
    expect(back.tasks.at(-1)).toMatchObject({
      id: 't4',
      status: 'todo',
      title: 'Correggi: il filtro non va',
    })
    expect(back.docs.ENDING).toBeUndefined()
    expect(await read('TODO.md')).toContain(
      '- [ ] Correggi: il filtro non va\n  il filtro non va\n  su date vuote',
    )
    expect(await read('BUGS.md')).toContain('su date vuote')
    ai.results = [edit('a = 10', 'a = 11')]
    expect((await run()).status).toBe('done')
    await planning.advance(dir, id)
    await reports()
    await closing.validate(dir, id)

    const change = { edits: [{ find: 'Valore: 1', replace: 'Valore: 11' }] }
    ai.update = [{ edits: [{ find: 'assente', replace: 'x' }] }, change]
    const proposed = await write('CLAUDE')
    expect(ai.prompts.at(-1)).toContain('non trovo')
    expect(proposed.session.drafts.CLAUDE).toBe('# Mio\n\nValore: 11\nResto\n')
    expect((await closing.closingInfo(dir, id)).docs.CLAUDE.patch).toContain('+Valore: 11')
    expect(await read('CLAUDE.md')).toContain('Valore: 1\r\n')
    await fs.appendFile(path.join(dir, 'CLAUDE.md'), 'a mano\r\n')
    await expect(approveDoc(dir, id, 'CLAUDE', true)).rejects.toThrow(/è cambiato dopo la proposta/)
    ai.update = [change]
    await write('CLAUDE')
    const saved = await approveDoc(dir, id, 'CLAUDE', true)
    expect(saved.session.closing.docs.CLAUDE).toBe('updated')
    expect(await read('CLAUDE.md')).toBe('# Mio\r\n\r\nValore: 11\r\nResto\r\na mano\r\n')
    ai.update = [{ edits: [] }]
    await fs.writeFile(path.join(dir, 'README.md'), 'readme\n')
    expect((await write('README')).session.closing.docs.README).toBe('unchanged')

    await closing.finish(dir, id, ['PLAN', 'TODO', 'NON-ESISTE'])
    await expect(read('PLAN.md')).rejects.toThrow()
    await expect(read('TODO.md')).rejects.toThrow()
    expect(await read('ENDING.md')).toContain('Changelog')
    // concludere non archivia: il planning resta nella cartella, concluso, finché non lo archivi a mano
    expect((await planning.inspectFolder(dir)).sessions[0]?.phase).toBe('completed')
    const archived = await fs.readdir(path.join(dir, '.devhub/planning/archive/docs'))
    expect(archived.some((f) => f.endsWith('PLAN.md'))).toBe(true)
    expect(archived.some((f) => f.endsWith('TODO.md'))).toBe(true)
  }, 120_000)

  it('chiede di rileggere TODO.md se cambiato a mano', async () => {
    await exec.startExecution(dir, id, '')
    await fs.appendFile(await at('TODO.md'), '- [ ] quarto\n')
    await expect(run()).rejects.toThrow(/Rileggi/)
    expect((await exec.reloadTasks(dir, id)).tasks.map((t) => t.id)).toEqual(['t1', 't2', 't3', 't4'])
  })
})
