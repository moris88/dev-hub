import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { type GitRepo, normalizeGitRepo } from '@shared/git'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => ({
  repos: new Map<string, unknown>(),
  settings: {
    git: { verifyConventional: true, commitLanguage: 'it', cloneDir: '' },
  },
  prompts: [] as string[],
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
  callTool: async (_system: string, prompt: string) => {
    store.prompts.push(prompt)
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
/** Costruita a pezzi: scritta intera farebbe scattare il controllo dei segreti su questo file. */
const assigned = (value: string) => `const ${'token'} = "${value}"\n`
const good = {
  type: 'feat',
  scope: 'ui',
  subject: 'aggiunge il pulsante',
  body: '',
  breaking: false,
  notes: '',
  split: [],
}

// Git vero: sul runner Windows della CI processi lenti e file in parallelo superano i limiti predefiniti.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 })
describe.skipIf(!hasGit)('commit con AI: raccolta, esclusioni e risposta', () => {
  let tmp = ''
  let root = ''
  let repo: GitRepo
  const update = (over: Partial<GitRepo>) => {
    repo = normalizeGitRepo({ ...repo, ...over })
    store.repos.set(repo.id, repo)
  }

  beforeAll(async () => {
    tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-gitai-')))
    root = path.join(tmp, 'repo')
    await fs.mkdir(root)
    sh(root, 'init', '-q', '-b', 'main')
    sh(root, 'config', 'user.email', 't@t.it')
    sh(root, 'config', 'user.name', 'Test')
    await fs.writeFile(path.join(root, 'a.ts'), 'uno\n')
    sh(root, 'add', '.')
    sh(root, 'commit', '-q', '-m', 'feat(ui): base')
    sh(root, 'commit', '-q', '--allow-empty', '-m', 'feat(ui): secondo')
    repo = normalizeGitRepo({ id: 'r1', name: 'repo', path: root })
    store.repos.set('r1', repo)
  })
  afterAll(async () => fs.rm(tmp, { recursive: true, force: true }))
  beforeEach(async () => {
    store.prompts.length = 0
    store.answers.length = 0
    update({
      aiBlocked: false,
      aiExclude: [],
      secretAllow: [],
      commitInstructions: '',
    })
    sh(root, 'reset', '-q')
    await fs.writeFile(path.join(root, 'a.ts'), 'uno\ndue\n')
    await fs.rm(path.join(root, '.env'), { force: true })
    await fs.rm(path.join(root, 'pnpm-lock.yaml'), { force: true })
    await fs.rm(path.join(root, 'b.ts'), { force: true })
  })

  it('senza nulla in stage non chiama l’AI', async () => {
    await expect(git.commitAiSuggest('r1', [])).rejects.toThrow(/Nessun file in stage/)
    expect(store.prompts).toHaveLength(0)
  })

  it('una repo bloccata non invia niente', async () => {
    sh(root, 'add', 'a.ts')
    update({ aiBlocked: true })
    await expect(git.commitAiSuggest('r1', [])).rejects.toThrow(/Non inviare all’AI/)
    await expect(git.commitAiPreview('r1', [])).rejects.toThrow(/Non inviare all’AI/)
    expect(store.prompts).toHaveLength(0)
  })

  it('invia solo il diff utile, con lingua, stile e senza lockfile né .env', async () => {
    await fs.writeFile(path.join(root, 'pnpm-lock.yaml'), 'lock\n')
    await fs.writeFile(path.join(root, '.env'), 'X=1\n')
    sh(root, 'add', '-f', '.')
    update({ commitInstructions: 'Metti sempre il ticket nel corpo' })
    store.answers.push(good)
    const out = await git.commitAiSuggest('r1', [])
    expect(out.message).toBe('feat(ui): aggiunge il pulsante')
    expect(out.sent.files).toBe(1)
    const prompt = store.prompts[0] ?? ''
    expect(prompt).toContain('+due')
    expect(prompt).toContain('italiano')
    expect(prompt).toContain('Metti sempre il ticket')
    expect(prompt).not.toContain('X=1')
    expect(prompt).not.toContain('lock\n')
    expect(prompt).toContain('pnpm-lock.yaml')
  })

  it('il riepilogo elenca inclusi, esclusi e regole lette', async () => {
    await fs.writeFile(path.join(root, 'pnpm-lock.yaml'), 'lock\n')
    await fs.writeFile(path.join(root, 'CONTRIBUTING.md'), 'Usa i commit convenzionali.\nAltro.\n')
    sh(root, 'add', '-f', 'a.ts', 'pnpm-lock.yaml', 'CONTRIBUTING.md')
    const p = await git.commitAiPreview('r1', [])
    expect(p.included.map((f) => f.path)).toEqual(['a.ts'])
    expect([...p.excluded].sort((x, y) => x.path.localeCompare(y.path))).toEqual([
      { path: 'CONTRIBUTING.md', reason: 'documentazione' },
      { path: 'pnpm-lock.yaml', reason: 'lockfile' },
    ])
    expect(p.rulesFrom).toEqual(['CONTRIBUTING.md'])
    expect(store.prompts).toHaveLength(0)
    await fs.rm(path.join(root, 'CONTRIBUTING.md'))
    sh(root, 'rm', '-q', '--cached', 'CONTRIBUTING.md')
  })

  it('un falso positivo segnalato non blocca più, finché la riga non cambia', async () => {
    await fs.writeFile(path.join(root, 'b.ts'), assigned('abcdefgh12345678'))
    sh(root, 'add', 'b.ts')
    const [found] = (await git.commitAiPreview('r1', [])).secrets
    // valori che non sono impronte vengono ignorati
    expect((await git.allowSecrets('r1', ['x', 12])).secretAllow).toEqual([])
    await git.allowSecrets('r1', [found?.mark, found?.mark])
    expect((await git.commitAiPreview('r1', [])).secrets).toEqual([])
    store.answers.push(good)
    await git.commitAiSuggest('r1', [])
    expect(store.prompts[0]).toContain('abcdefgh12345678')
    await fs.writeFile(path.join(root, 'b.ts'), assigned('zzzzzzzz99999999'))
    sh(root, 'add', 'b.ts')
    expect((await git.commitAiPreview('r1', [])).secrets).toHaveLength(1)
    expect((await git.clearAllowedSecrets('r1')).secretAllow).toEqual([])
  })

  it('si ferma se nel diff ci sono segreti, finché il file non è escluso', async () => {
    await fs.writeFile(path.join(root, 'b.ts'), 'const token = "abcdefgh12345678"\n')
    sh(root, 'add', 'a.ts', 'b.ts')
    const p = await git.commitAiPreview('r1', [])
    expect(p.secrets.map((s) => s.path)).toEqual(['b.ts'])
    expect(JSON.stringify(p)).not.toContain('abcdefgh12345678')
    await expect(git.commitAiSuggest('r1', [])).rejects.toThrow(/segreti in: b\.ts/)
    expect(store.prompts).toHaveLength(0)
    store.answers.push(good)
    const out = await git.commitAiSuggest('r1', ['b.ts'])
    expect(out.sent.files).toBe(1)
    expect(store.prompts[0]).not.toContain('abcdefgh12345678')
  })

  it('rispetta le esclusioni della repo', async () => {
    sh(root, 'add', 'a.ts')
    update({ aiExclude: ['*.ts'] })
    await expect(git.commitAiSuggest('r1', [])).rejects.toThrow(/Nessun file di codice in stage/)
  })

  it('rigenera una volta se il messaggio non è conforme', async () => {
    sh(root, 'add', 'a.ts')
    store.answers.push({ ...good, type: 'strano', scope: null, subject: 'Fatto delle cose.' }, good)
    const out = await git.commitAiSuggest('r1', [])
    expect(out.warnings).toEqual([])
    expect(out.message).toBe('feat(ui): aggiunge il pulsante')
    expect(store.prompts).toHaveLength(2)
    expect(store.prompts[1]).toMatch(/non era valida/)
  })

  it('se anche la seconda risposta non è valida restituisce gli avvisi', async () => {
    sh(root, 'add', 'a.ts')
    const bad = { ...good, type: 'strano', scope: null, subject: 'x' }
    store.answers.push(bad, bad)
    const out = await git.commitAiSuggest('r1', [])
    expect(out.warnings.length).toBeGreaterThan(0)
  })

  it('toglie i co-autori e tiene solo i gruppi di split con file reali', async () => {
    await fs.writeFile(path.join(root, 'b.ts'), 'x\n')
    sh(root, 'add', 'a.ts', 'b.ts')
    store.answers.push({
      ...good,
      body: 'Perché serve.\n\nCo-Authored-By: Claude <noreply@anthropic.com>',
      notes: 'Mancano i test',
      split: [
        { files: ['a.ts'], message: 'feat(ui): a', reason: 'ui' },
        {
          files: ['b.ts', 'inventato.ts'],
          message: 'chore: b',
          reason: 'altro',
        },
        { files: ['inventato.ts'], message: 'chore: z', reason: 'x' },
      ],
    })
    const out = await git.commitAiSuggest('r1', [])
    expect(out.message).toBe('feat(ui): aggiunge il pulsante\n\nPerché serve.')
    expect(out.message).not.toMatch(/Co-Authored/i)
    expect(out.notes).toBe('Mancano i test')
    expect(out.split.map((g) => g.files)).toEqual([['a.ts'], ['b.ts']])
  })
})
