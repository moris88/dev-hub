import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { type GitRepo, normalizeGitRepo } from '@shared/git'
import type { PlanItem } from '@shared/git-rebase'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => ({
  repos: new Map<string, unknown>(),
  settings: { git: { verifyConventional: true, commitLanguage: 'it', cloneDir: '' } },
  prompts: [] as string[],
  answers: [] as Record<string, unknown>[],
  opened: [] as string[],
}))
vi.mock('electron', () => ({
  app: { getPath: () => os.tmpdir() },
  shell: {
    openPath: async (p: string) => {
      store.opened.push(p)
      return ''
    },
  },
}))
vi.mock('../src/main/services/app-config', () => ({
  getStorage: () => ({
    listGitRepos: async () => [...store.repos.values()],
    saveGitRepo: async (r: GitRepo) => {
      store.repos.set(r.id, r)
      return r
    },
    removeGitRepo: async (id: string) => void store.repos.delete(id),
    readSettings: async () => store.settings,
  }),
}))
vi.mock('../src/main/services/ai', () => ({
  callTool: async (_s: string, prompt: string) => {
    store.prompts.push(prompt)
    const a = store.answers.shift()
    if (!a) throw new Error('nessuna risposta preparata')
    return { input: a, model: 'm' }
  },
}))

import * as rb from '../src/main/services/git-rebase'

let hasGit = true
try {
  execFileSync('git', ['--version'])
} catch {
  hasGit = false
}
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, stdio: 'pipe' }).toString()
const RANGE = { kind: 'count' as const, count: 4 }

vi.setConfig({ testTimeout: 40_000, hookTimeout: 60_000 })
describe.skipIf(!hasGit)('rebase guidato: elenco, esecuzione e conflitti su repo vere', () => {
  let tmp = ''
  let n = 0
  beforeAll(async () => {
    tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-rebase-')))
  })
  afterAll(async () => {
    await fs.rm(tmp, { recursive: true, force: true })
  })
  beforeEach(() => {
    store.prompts.length = 0
    store.answers.length = 0
    store.opened.length = 0
  })

  /** main con un commit base e il ramo feature/x con quattro commit: form, wip, fix typo, validazione. */
  async function makeRepo(extra: Partial<GitRepo> = {}) {
    const root = path.join(tmp, `r${++n}`)
    await fs.mkdir(root)
    sh(root, 'init', '-q', '-b', 'main')
    sh(root, 'config', 'user.email', 't@t.it')
    sh(root, 'config', 'user.name', 'Test')
    // Ignora core.autocrlf globale (attivo su Windows): riscriverebbe i fine riga.
    sh(root, 'config', 'core.autocrlf', 'false')
    await fs.writeFile(path.join(root, 'base.txt'), 'base\n')
    sh(root, 'add', '.')
    sh(root, 'commit', '-q', '-m', 'chore: base')
    sh(root, 'checkout', '-q', '-b', 'feature/x')
    const commit = async (file: string, content: string, msg: string) => {
      await fs.writeFile(path.join(root, file), content)
      sh(root, 'add', '.')
      sh(root, 'commit', '-q', '-m', msg)
      return sh(root, 'rev-parse', 'HEAD').trim()
    }
    const hashes = [
      await commit('form.txt', 'uno\n', 'feat: aggiunge il form'),
      await commit('notes.txt', 'wip\n', 'wip'),
      await commit('form.txt', 'uno\ndue\n', 'fix typo'),
      await commit('valid.txt', 'v\n', 'feat: validazione'),
    ] as [string, string, string, string]
    const id = `r${n}`
    store.repos.set(id, normalizeGitRepo({ id, name: id, path: root, ...extra }))
    return { id, root, hashes }
  }
  const items = (hashes: string[], ...a: [string, string?][]): PlanItem[] =>
    a.map(([action, message], i) => ({
      hash: hashes[i] as string,
      action: action as PlanItem['action'],
      message: message ?? '',
    }))
  const subjects = (root: string) => sh(root, 'log', '--format=%s', 'main..HEAD').trim().split('\n')

  it('elenca i commit dal più vecchio e segnala base, ramo e modifiche in corso', async () => {
    const { id, root, hashes } = await makeRepo()
    const list = await rb.rebaseList(id, RANGE)
    expect(list.commits.map((c) => c.hash)).toEqual(hashes)
    expect(list).toMatchObject({
      branch: 'feature/x',
      publishedCount: 0,
      protectedBranch: false,
      dirty: false,
    })
    expect(list.onto).toBe(sh(root, 'rev-parse', 'main').trim())
    expect((await rb.rebaseList(id, { kind: 'base', base: 'main' })).commits).toHaveLength(4)
    await fs.writeFile(path.join(root, 'base.txt'), 'modificato\n')
    expect((await rb.rebaseList(id, RANGE)).dirty).toBe(true)
    await expect(rb.rebaseList(id, { kind: 'count', count: 9 })).rejects.toThrow(/meno di 10 commit/)
    await expect(rb.rebaseList(id, { kind: 'unpublished' })).rejects.toThrow(/non ha un upstream/)
    await expect(rb.rebaseList(id, { kind: 'base', base: 'non-esiste' })).rejects.toThrow(/non esiste/)
    await expect(rb.rebaseList(id, { kind: 'base', base: '--evil' })).rejects.toThrow(/ramo di base/)
  })

  it('esegue il piano: unisce, elimina, riscrive i messaggi e lascia un backup per tornare indietro', async () => {
    const { id, root, hashes } = await makeRepo()
    const before = sh(root, 'rev-parse', 'HEAD').trim()
    const out = await rb.rebaseStart(id, {
      range: RANGE,
      plan: items(
        hashes,
        ['pick', 'feat(form): form completo\n\nCon il secondo campo.'],
        ['drop'],
        ['fixup'],
        ['reword', 'feat(form): validazione dei campi'],
      ),
      autostash: false,
      allowPublished: false,
    })
    expect(out).toMatchObject({ done: true, conflicts: [] })
    expect(subjects(root)).toEqual(['feat(form): validazione dei campi', 'feat(form): form completo'])
    expect(sh(root, 'log', '-1', '--format=%B', 'HEAD~1')).toContain('Con il secondo campo.')
    // il contenuto di form.txt include anche il fix; notes.txt (wip) è sparito
    expect(await fs.readFile(path.join(root, 'form.txt'), 'utf-8')).toBe('uno\ndue\n')
    await expect(fs.access(path.join(root, 'notes.txt'))).rejects.toThrow()
    // backup: il ref punta al vecchio HEAD e compare nello stato
    expect(out.backupRef).toMatch(/^refs\/devhub\/backup\/feature-x-\d{14}$/)
    expect(sh(root, 'rev-parse', out.backupRef as string).trim()).toBe(before)
    const state = await rb.rebaseState(id)
    expect(state.inProgress).toBe(false)
    expect(state.backups[0]?.ref).toBe(out.backupRef)
    // la cartella di lavoro dentro .git è stata ripulita
    await expect(fs.access(path.join(root, '.git', 'devhub-rebase'))).rejects.toThrow()
    // tornare indietro come indicato
    sh(root, 'reset', '-q', '--hard', out.backupRef as string)
    expect(subjects(root)).toHaveLength(4)
  })

  it('un rebase che non cambia nulla (tutti pick) riesce e non lascia residui', async () => {
    const { id, root, hashes } = await makeRepo()
    const out = await rb.rebaseStart(id, {
      range: RANGE,
      plan: items(hashes, ['pick'], ['pick'], ['pick'], ['pick']),
      autostash: false,
      allowPublished: false,
    })
    expect(out.done).toBe(true)
    expect(subjects(root)).toHaveLength(4)
  })

  it('rifiuta piani non validi, vecchi o con forme strane', async () => {
    const { id, hashes } = await makeRepo()
    const call = (plan: unknown) =>
      rb.rebaseStart(id, { range: RANGE, plan, autostash: false, allowPublished: false })
    await expect(call(items(hashes, ['squash'], ['pick'], ['pick'], ['pick']))).rejects.toThrow(
      /non può essere unito/,
    )
    await expect(call(items(hashes, ['reword'], ['pick'], ['pick'], ['pick']))).rejects.toThrow(
      /Scrivi il nuovo messaggio/,
    )
    await expect(call(items(hashes, ['drop'], ['drop'], ['drop'], ['drop']))).rejects.toThrow(
      /tienine almeno uno/,
    )
    await expect(call(items(hashes, ['pick'], ['pick'], ['pick'], ['pick']).slice(1))).rejects.toThrow(
      /non corrisponde/,
    )
    await expect(call([{ hash: '--evil', action: 'pick', message: '' }])).rejects.toThrow(/Piano non valido/)
    await expect(call('boh')).rejects.toThrow(/Piano non valido/)
  })

  it('con modifiche non committate chiede di accantonarle; con autostash le riapplica alla fine', async () => {
    const { id, root, hashes } = await makeRepo()
    await fs.writeFile(path.join(root, 'base.txt'), 'locale\n')
    const plan = items(hashes, ['pick'], ['drop'], ['pick'], ['pick'])
    await expect(
      rb.rebaseStart(id, { range: RANGE, plan, autostash: false, allowPublished: false }),
    ).rejects.toThrow(/modifiche non committate/)
    expect(sh(root, 'for-each-ref', 'refs/devhub/backup').trim()).toBe('')
    const out = await rb.rebaseStart(id, { range: RANGE, plan, autostash: true, allowPublished: false })
    expect(out.done).toBe(true)
    expect(await fs.readFile(path.join(root, 'base.txt'), 'utf-8')).toBe('locale\n')
  })

  it('commit già pubblicati: servono una conferma esplicita e un ramo non protetto', async () => {
    const { id, root, hashes } = await makeRepo()
    sh(root, 'remote', 'add', 'origin', path.join(tmp, 'non-serve'))
    sh(root, 'update-ref', 'refs/remotes/origin/feature/x', hashes[1] as string)
    sh(root, 'config', 'branch.feature/x.remote', 'origin')
    sh(root, 'config', 'branch.feature/x.merge', 'refs/heads/feature/x')
    const list = await rb.rebaseList(id, { kind: 'unpublished' })
    expect(list.commits.map((c) => c.hash)).toEqual([hashes[2], hashes[3]])
    expect(list.publishedCount).toBe(0)
    const all = await rb.rebaseList(id, RANGE)
    expect(all.commits.map((c) => c.published)).toEqual([true, true, false, false])
    const plan = items(hashes, ['pick'], ['drop'], ['pick'], ['pick'])
    await expect(
      rb.rebaseStart(id, { range: RANGE, plan, autostash: false, allowPublished: false }),
    ).rejects.toThrow(/già pubblicati.*push forzato/)
    expect(
      (await rb.rebaseStart(id, { range: RANGE, plan, autostash: false, allowPublished: true })).done,
    ).toBe(true)
  })

  it('un ramo protetto con commit pubblicati non si riscrive da qui', async () => {
    const { id, root } = await makeRepo()
    sh(root, 'checkout', '-q', 'main')
    await fs.writeFile(path.join(root, 'm.txt'), '1\n')
    sh(root, 'add', '.')
    sh(root, 'commit', '-q', '-m', 'feat: su main')
    sh(root, 'remote', 'add', 'origin', path.join(tmp, 'non-serve'))
    sh(root, 'update-ref', 'refs/remotes/origin/main', 'HEAD')
    sh(root, 'config', 'branch.main.remote', 'origin')
    sh(root, 'config', 'branch.main.merge', 'refs/heads/main')
    const list = await rb.rebaseList(id, { kind: 'count', count: 1 })
    expect(list).toMatchObject({ protectedBranch: true, publishedCount: 1 })
    const hash = list.commits[0]?.hash as string
    await expect(
      rb.rebaseStart(id, {
        range: { kind: 'count', count: 1 },
        plan: [{ hash, action: 'reword', message: 'feat: altro' }],
        autostash: false,
        allowPublished: true,
      }),
    ).rejects.toThrow(/ramo protetto/)
  })

  it('un merge commit nell’intervallo non è supportato', async () => {
    const { id, root } = await makeRepo()
    sh(root, 'checkout', '-q', '-b', 'altro', 'main')
    await fs.writeFile(path.join(root, 'altro.txt'), 'a\n')
    sh(root, 'add', '.')
    sh(root, 'commit', '-q', '-m', 'feat: altro')
    sh(root, 'checkout', '-q', 'feature/x')
    sh(root, 'merge', '-q', '--no-ff', '-m', 'merge altro', 'altro')
    await expect(rb.rebaseList(id, { kind: 'base', base: 'main' })).rejects.toThrow(/commit di merge/)
  })

  it('conflitto: si ferma, mostra i file, si annulla tornando com’era; o si risolve e si continua', async () => {
    const { id, root } = await makeRepo()
    // due commit sullo stesso file, riordinati → conflitto
    sh(root, 'checkout', '-q', 'main')
    sh(root, 'checkout', '-q', '-b', 'conf')
    const w = async (c: string, m: string) => {
      await fs.writeFile(path.join(root, 'shared.txt'), c)
      sh(root, 'add', '.')
      sh(root, 'commit', '-q', '-m', m)
      return sh(root, 'rev-parse', 'HEAD').trim()
    }
    const a = await w('A\n', 'feat: a')
    const b = await w('B\n', 'feat: b')
    const range = { kind: 'count' as const, count: 2 }
    const swapped: PlanItem[] = [
      { hash: b, action: 'pick', message: '' },
      { hash: a, action: 'pick', message: '' },
    ]
    const head = sh(root, 'rev-parse', 'HEAD').trim()

    const out = await rb.rebaseStart(id, { range, plan: swapped, autostash: false, allowPublished: false })
    expect(out.done).toBe(false)
    expect(out.conflicts).toEqual(['shared.txt'])
    const state = await rb.rebaseState(id)
    expect(state).toMatchObject({ inProgress: true, conflicts: ['shared.txt'] })
    expect(state.total).toBeGreaterThan(0)
    await expect(rb.rebaseList(id, range)).rejects.toThrow(/operazione a metà/)
    const stuck = await rb.rebaseContinue(id)
    expect(stuck).toMatchObject({ done: false, conflicts: ['shared.txt'] })
    expect(stuck.message).toMatch(/ancora file in conflitto/)

    await rb.rebaseOpenFile(id, 'shared.txt')
    expect(store.opened).toEqual([path.join(root, 'shared.txt')])
    await expect(rb.rebaseOpenFile(id, '../fuori.txt')).rejects.toThrow(/dentro la repo/)
    await expect(rb.rebaseOpenFile(id, path.join(root, 'shared.txt'))).rejects.toThrow(/Percorso non valido/)

    expect((await rb.rebaseAbort(id)).done).toBe(true)
    expect(sh(root, 'rev-parse', 'HEAD').trim()).toBe(head)
    expect((await rb.rebaseState(id)).inProgress).toBe(false)
    await expect(rb.rebaseAbort(id)).rejects.toThrow(/nessun rebase in corso/)

    // seconda volta: si risolve e si continua
    const again = await rb.rebaseStart(id, { range, plan: swapped, autostash: false, allowPublished: false })
    expect(again.done).toBe(false)
    await fs.writeFile(path.join(root, 'shared.txt'), 'risolto\n')
    sh(root, 'add', 'shared.txt')
    let next = await rb.rebaseContinue(id)
    // il secondo commit può conflittare di nuovo: lo si risolve allo stesso modo
    while (!next.done) {
      await fs.writeFile(path.join(root, 'shared.txt'), 'risolto 2\n')
      sh(root, 'add', 'shared.txt')
      next = await rb.rebaseContinue(id)
    }
    expect(next.done).toBe(true)
    expect(subjects(root).slice(0, 2)).toEqual(['feat: a', 'feat: b'])
  })

  it('rebase su un ramo: anteprima, sposta i commit sopra la punta e lascia un backup', async () => {
    const { id, root } = await makeRepo()
    // main avanza di un commit mentre feature/x resta indietro
    sh(root, 'checkout', '-q', 'main')
    await fs.writeFile(path.join(root, 'main-nuovo.txt'), 'm\n')
    sh(root, 'add', '.')
    sh(root, 'commit', '-q', '-m', 'feat: novità su main')
    sh(root, 'checkout', '-q', 'feature/x')

    const pre = await rb.rebaseOntoPreview(id, 'main')
    expect(pre).toMatchObject({
      branch: 'feature/x',
      base: 'main',
      behind: 1,
      upToDate: false,
      publishedCount: 0,
      dirty: false,
      hasMerges: false,
    })
    expect(pre.commits.map((c) => c.subject)).toEqual([
      'feat: aggiunge il form',
      'wip',
      'fix typo',
      'feat: validazione',
    ])
    await expect(rb.rebaseOntoPreview(id, 'feature/x')).rejects.toThrow(/ramo diverso/)
    await expect(rb.rebaseOntoPreview(id, 'non-esiste')).rejects.toThrow(/non esiste/)
    await expect(rb.rebaseOntoPreview(id, '--evil')).rejects.toThrow(/Scegli il ramo/)

    const out = await rb.rebaseOnto(id, { base: 'main', autostash: false, allowPublished: false })
    expect(out).toMatchObject({ done: true, conflicts: [] })
    expect(out.backupRef).toBeTruthy()
    expect(sh(root, 'rev-parse', 'HEAD~4').trim()).toBe(sh(root, 'rev-parse', 'main').trim())
    expect(subjects(root)).toHaveLength(4)
    expect(sh(root, 'rev-parse', out.backupRef as string).trim()).not.toBe(
      sh(root, 'rev-parse', 'HEAD').trim(),
    )
    // ora è già sopra la base
    expect((await rb.rebaseOntoPreview(id, 'main')).upToDate).toBe(true)
    await expect(
      rb.rebaseOnto(id, { base: 'main', autostash: false, allowPublished: false }),
    ).rejects.toThrow(/già aggiornato/)
  })

  it('rebase su un ramo: modifiche non committate chiedono autostash; il conflitto si ferma e si annulla', async () => {
    const { id, root } = await makeRepo()
    sh(root, 'checkout', '-q', 'main')
    await fs.writeFile(path.join(root, 'form.txt'), 'conflitto da main\n')
    sh(root, 'add', '.')
    sh(root, 'commit', '-q', '-m', 'feat: form su main')
    sh(root, 'checkout', '-q', 'feature/x')
    const head = sh(root, 'rev-parse', 'HEAD').trim()

    await fs.writeFile(path.join(root, 'base.txt'), 'sporco\n')
    await expect(
      rb.rebaseOnto(id, { base: 'main', autostash: false, allowPublished: false }),
    ).rejects.toThrow(/modifiche non committate/)
    sh(root, 'checkout', '--', 'base.txt')

    const out = await rb.rebaseOnto(id, { base: 'main', autostash: false, allowPublished: false })
    expect(out.done).toBe(false)
    expect(out.conflicts).toEqual(['form.txt'])
    expect((await rb.rebaseState(id)).inProgress).toBe(true)
    expect((await rb.rebaseAbort(id)).done).toBe(true)
    expect(sh(root, 'rev-parse', 'HEAD').trim()).toBe(head)
  })

  it('la proposta dell’AI usa i commit e le esclusioni, e restituisce un piano eseguibile', async () => {
    const { id, root, hashes } = await makeRepo()
    await fs.writeFile(path.join(root, 'pnpm-lock.yaml'), 'lock: 1\n')
    sh(root, 'add', '.')
    sh(root, 'commit', '-q', '-m', 'chore: lock')
    const range = { kind: 'count' as const, count: 5 }
    const preview = await rb.rebaseAiPreview(id, range, [])
    expect(preview.commits).toBe(5)
    expect(preview.excluded.map((e) => e.path)).toContain('pnpm-lock.yaml')
    expect(store.prompts).toHaveLength(0)
    store.answers.push({
      summary: 'Unisco il fix al form',
      plan: [
        { hash: hashes[0]?.slice(0, 10), action: 'pick', message: '', reason: '' },
        { hash: hashes[2]?.slice(0, 10), action: 'fixup', message: '', reason: 'typo' },
        { hash: hashes[1]?.slice(0, 10), action: 'drop', message: '', reason: 'wip' },
      ],
    })
    const plan = await rb.rebasePropose(id, range, [])
    expect(store.prompts[0]).toContain('feat: aggiunge il form')
    expect(store.prompts[0]).not.toContain('lock: 1')
    expect(plan.items).toHaveLength(5)
    expect(plan.warnings.join()).toMatch(/non ha indicato/)
    expect(plan.summary).toBe('Unisco il fix al form')
  })

  it('l’AI non parte con segreti non esclusi o su una repo bloccata', async () => {
    const { id, root } = await makeRepo()
    await fs.writeFile(path.join(root, 'k.ts'), "export const key = 'AKIAABCDEFGHIJKLMNOP'\n")
    sh(root, 'add', '.')
    sh(root, 'commit', '-q', '-m', 'feat: chiave')
    const range = { kind: 'count' as const, count: 5 }
    expect((await rb.rebaseAiPreview(id, range, [])).secrets).toHaveLength(1)
    await expect(rb.rebasePropose(id, range, [])).rejects.toThrow(/segreti in: k\.ts/)
    store.repos.set(id, normalizeGitRepo({ ...(store.repos.get(id) as GitRepo), aiBlocked: true }))
    await expect(rb.rebaseAiPreview(id, range, [])).rejects.toThrow(/Non inviare all’AI/)
    expect(store.prompts).toHaveLength(0)
  })
})
