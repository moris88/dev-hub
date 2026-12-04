import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { type GitRepo, normalizeGitRepo } from '@shared/git'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => ({
  repos: new Map<string, unknown>(),
  settings: { git: { verifyConventional: true, commitLanguage: 'it', cloneDir: '' } },
  prompts: [] as string[],
  tools: [] as string[],
  answers: [] as Record<string, unknown>[],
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
  callTool: async (_system: string, prompt: string, tool: { name: string }) => {
    store.prompts.push(prompt)
    store.tools.push(tool.name)
    const answer = store.answers.shift()
    if (!answer) throw new Error('nessuna risposta preparata')
    return { input: answer, model: 'm' }
  },
}))

import * as git from '../src/main/services/git'

let hasGit = true
try {
  execFileSync('git', ['--version'])
} catch {
  hasGit = false
}
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, stdio: 'pipe' }).toString()
const review = (findings: unknown[] = [], summary = 'Sintesi') => ({ summary, verdict: 'Giudizio', findings })

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 })
describe.skipIf(!hasGit)('revisione AI: ambiti, esclusioni e risposta', () => {
  let tmp = ''
  let root = ''
  let repo: GitRepo
  let firstCommit = ''
  const update = (over: Partial<GitRepo>) => {
    repo = normalizeGitRepo({ ...repo, ...over })
    store.repos.set(repo.id, repo)
  }

  beforeAll(async () => {
    tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-gitrev-')))
    root = path.join(tmp, 'repo')
    await fs.mkdir(root)
    sh(root, 'init', '-q', '-b', 'main')
    sh(root, 'config', 'user.email', 't@t.it')
    sh(root, 'config', 'user.name', 'Test')
    await fs.writeFile(path.join(root, 'a.ts'), 'uno\ndue\ntre\n')
    sh(root, 'add', '.')
    sh(root, 'commit', '-q', '-m', 'feat: base')
    firstCommit = sh(root, 'rev-parse', 'HEAD').trim()
    repo = normalizeGitRepo({ id: 'r1', name: 'repo', path: root })
    store.repos.set('r1', repo)
  })
  afterAll(async () => {
    await fs.rm(tmp, { recursive: true, force: true })
  })
  beforeEach(() => {
    store.prompts.length = 0
    store.tools.length = 0
    store.answers.length = 0
    update({ aiBlocked: false, aiExclude: [] })
  })

  it('rifiuta quando non c’è nulla da rivedere o l’ambito non è valido', async () => {
    await expect(git.reviewPreview('r1', { kind: 'staged' }, {})).rejects.toThrow(/Nessun file in stage/)
    await expect(git.reviewRun('r1', { kind: 'commit', hash: '--oops' }, {})).rejects.toThrow(
      /Commit non valido/,
    )
    await expect(git.reviewRun('r1', { kind: 'branch', base: '-x' }, {})).rejects.toThrow(/ramo di base/)
    await expect(git.reviewRun('r1', { kind: 'branch', base: 'non-esiste' }, {})).rejects.toThrow(
      /non esiste/,
    )
    await expect(git.reviewRun('r1', {}, {})).rejects.toThrow(/Cosa vuoi rivedere/)
  })

  it('rivede le modifiche in stage con contesto ampio e non invia i file esclusi', async () => {
    await fs.writeFile(path.join(root, 'a.ts'), 'uno\nDUE\ntre\nquattro\n')
    await fs.writeFile(path.join(root, 'pnpm-lock.yaml'), 'lock: 1\n')
    sh(root, 'add', '.')
    const preview = await git.reviewPreview('r1', { kind: 'staged' }, {})
    expect(preview.included.map((f) => f.path)).toEqual(['a.ts'])
    expect(preview.excluded.map((f) => f.path)).toEqual(['pnpm-lock.yaml'])
    expect(preview.groups).toBe(1)
    expect(store.prompts).toHaveLength(0)

    store.answers.push(
      review([
        {
          category: 'bug',
          severity: 'high',
          file: 'a.ts',
          line: 2,
          title: 'Riga sospetta',
          explanation: 'x',
          suggestion: 'y',
        },
      ]),
    )
    const out = await git.reviewRun('r1', { kind: 'staged' }, {})
    expect(out.findings).toHaveLength(1)
    expect(out.findings[0]).toMatchObject({ file: 'a.ts', line: 2 })
    expect(out.patches['a.ts']).toContain('+DUE')
    expect(store.tools).toEqual(['submit_review'])
    expect(store.prompts[0]).toContain('a.ts')
    expect(store.prompts[0]).not.toContain('lock: 1')
    sh(root, 'commit', '-q', '-m', 'fix: modifica')
  })

  it('tutte le modifiche = anche quelle non in stage; ambito commit e ramo', async () => {
    await fs.writeFile(path.join(root, 'a.ts'), 'uno\nDUE\ntre\nquattro\ncinque\n')
    const all = await git.reviewPreview('r1', { kind: 'all' }, {})
    expect(all.included.map((f) => f.path)).toEqual(['a.ts'])
    await expect(git.reviewPreview('r1', { kind: 'staged' }, {})).rejects.toThrow(/Nessun file in stage/)
    sh(root, 'checkout', '-q', '--', 'a.ts')

    const head = sh(root, 'rev-parse', 'HEAD').trim()
    const commit = await git.reviewPreview('r1', { kind: 'commit', hash: head }, {})
    expect(commit.included.map((f) => f.path).sort()).toEqual(
      ['a.ts', 'pnpm-lock.yaml'].filter((p) => p !== 'pnpm-lock.yaml'),
    )
    // il primo commit (senza genitori) è rivedibile
    const root1 = await git.reviewPreview('r1', { kind: 'commit', hash: firstCommit }, {})
    expect(root1.included).toHaveLength(1)

    sh(root, 'branch', 'base', firstCommit)
    const branch = await git.reviewPreview('r1', { kind: 'branch', base: 'base' }, {})
    expect(branch.scopeLabel).toContain('base')
    expect(branch.included.map((f) => f.path)).toContain('a.ts')
  })

  it('con possibili segreti si ferma finché non li escludi; una repo bloccata non invia nulla', async () => {
    await fs.writeFile(path.join(root, 'k.ts'), "export const key = 'AKIAABCDEFGHIJKLMNOP'\n")
    sh(root, 'add', 'k.ts')
    const preview = await git.reviewPreview('r1', { kind: 'staged' }, {})
    expect(preview.secrets).toHaveLength(1)
    await expect(git.reviewRun('r1', { kind: 'staged' }, {})).rejects.toThrow(/segreti in: k\.ts/)
    expect(store.prompts).toHaveLength(0)
    store.answers.push(review())
    await expect(git.reviewRun('r1', { kind: 'staged' }, { excludePaths: ['k.ts'] })).rejects.toThrow(
      /esclusi/,
    )
    update({ aiBlocked: true })
    await expect(git.reviewPreview('r1', { kind: 'staged' }, {})).rejects.toThrow(/Non inviare all’AI/)
    expect(store.prompts).toHaveLength(0)
    sh(root, 'reset', '-q')
    await fs.rm(path.join(root, 'k.ts'))
  })

  it('con più gruppi fa una chiamata per gruppo e una sintesi; il contenuto intero è opzionale', async () => {
    const big = (n: string) =>
      Array.from({ length: 700 }, (_, i) => `const ${n}${i} = ${i} // riga lunga di prova per riempire`).join(
        '\n',
      )
    for (const n of ['p', 'q', 'r']) await fs.writeFile(path.join(root, `${n}.ts`), `${big(n)}\n`)
    sh(root, 'add', '.')
    const preview = await git.reviewPreview('r1', { kind: 'staged' }, {})
    expect(preview.groups).toBeGreaterThan(1)
    for (let i = 0; i < preview.groups; i++) store.answers.push(review([], `parte ${i}`))
    store.answers.push({ summary: 'Unica', verdict: 'Ok' })
    const out = await git.reviewRun('r1', { kind: 'staged' }, {})
    expect(out.groups).toBe(preview.groups)
    expect(out.summary).toBe('Unica')
    expect(store.tools.at(-1)).toBe('submit_summary')
    expect(store.prompts.some((p) => p.includes('Contenuto intero'))).toBe(false)

    store.prompts.length = 0
    store.tools.length = 0
    await fs.writeFile(path.join(root, 'piccolo.ts'), 'const a = 1\n')
    sh(root, 'reset', '-q')
    sh(root, 'add', 'piccolo.ts')
    store.answers.push(review())
    await git.reviewRun('r1', { kind: 'staged' }, { includeFiles: true })
    expect(store.prompts[0]).toContain('Contenuto intero')
    expect(store.prompts[0]).toContain('1| const a = 1')
  })
})
