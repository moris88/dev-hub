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
  answers: [] as Record<string, unknown>[],
  userData: '',
  opened: [] as string[],
}))
vi.mock('electron', () => ({
  app: { getPath: () => store.userData },
  safeStorage: {
    isAsyncEncryptionAvailable: async () => true,
    encryptStringAsync: async (s: string) => Buffer.from(s.split('').reverse().join('')),
    decryptStringAsync: async (b: Buffer) => ({
      result: b.toString().split('').reverse().join(''),
      shouldReEncrypt: false,
    }),
  },
  shell: { openExternal: async (u: string) => void store.opened.push(u) },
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

import * as gh from '../src/main/services/git-github'
import { writeToken } from '../src/main/services/github-token'

let hasGit = true
try {
  execFileSync('git', ['--version'])
} catch {
  hasGit = false
}
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, stdio: 'pipe' }).toString()
const TOKEN = 'ghp_abcdefghijklmnopqrstuvwxyz0123456789'
const fetched: { url: string; method: string; body: Record<string, unknown> | undefined }[] = []
let responses: unknown[] = []

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 })
describe.skipIf(!hasGit)('GitHub: PR e issue con AI su una repo vera', () => {
  let tmp = ''
  let root = ''
  let repo: GitRepo
  const update = (over: Partial<GitRepo>) => {
    repo = normalizeGitRepo({ ...repo, ...over })
    store.repos.set(repo.id, repo)
  }

  beforeAll(async () => {
    tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-gh-')))
    store.userData = path.join(tmp, 'userData')
    await fs.mkdir(store.userData)
    root = path.join(tmp, 'repo')
    await fs.mkdir(root)
    sh(root, 'init', '-q', '-b', 'main')
    sh(root, 'config', 'user.email', 't@t.it')
    sh(root, 'config', 'user.name', 'Test')
    await fs.writeFile(path.join(root, 'a.ts'), 'uno\n')
    sh(root, 'add', '.')
    sh(root, 'commit', '-q', '-m', 'feat: base')
    sh(root, 'remote', 'add', 'origin', 'git@github.com:o/r.git')
    sh(root, 'update-ref', 'refs/remotes/origin/main', 'HEAD')
    sh(root, 'checkout', '-q', '-b', 'feature/x')
    await fs.mkdir(path.join(root, '.github'))
    await fs.writeFile(
      path.join(root, '.github', 'pull_request_template.md'),
      '## Cosa cambia\n## Come testare\n',
    )
    await fs.writeFile(path.join(root, 'a.ts'), 'uno\ndue\n')
    await fs.writeFile(path.join(root, 'pnpm-lock.yaml'), 'lock: 1\n')
    sh(root, 'add', '.')
    sh(root, 'commit', '-q', '-m', 'feat(ui): aggiunge due', '-m', 'Dettaglio del cambio')
    repo = normalizeGitRepo({ id: 'r1', name: 'repo', path: root })
    store.repos.set('r1', repo)
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      fetched.push({
        url,
        method: String(init.method),
        body: init.body ? JSON.parse(String(init.body)) : undefined,
      })
      const next = responses.shift() ?? {}
      return new Response(JSON.stringify(next), { status: 200 })
    })
  })
  afterAll(async () => {
    vi.unstubAllGlobals()
    await fs.rm(tmp, { recursive: true, force: true })
  })
  beforeEach(() => {
    store.prompts.length = 0
    store.answers.length = 0
    store.opened.length = 0
    fetched.length = 0
    responses = []
    update({ aiBlocked: false, aiExclude: [], commitInstructions: '' })
  })

  it('senza token la repo è riconosciuta ma le operazioni chiedono di collegare GitHub', async () => {
    const state = await gh.githubState('r1')
    expect(state.remote).toEqual({ owner: 'o', repo: 'r' })
    expect(state.token.configured).toBe(false)
    await expect(gh.githubIssues('r1', {})).rejects.toThrow(/Collega GitHub/)
    expect(fetched).toHaveLength(0)
  })

  it('salva il token solo dopo averlo verificato con GitHub', async () => {
    responses.push({ login: 'maurizio' })
    const st = await gh.githubTokenSave(TOKEN)
    expect(st).toMatchObject({ configured: true, login: 'maurizio' })
    expect(fetched[0]?.url).toBe('https://api.github.com/user')
    await expect(gh.githubTokenSave('corto')).rejects.toThrow(/Non sembra/)
    expect(fetched).toHaveLength(1)
    // il token non è sul disco in chiaro
    expect(await fs.readFile(path.join(store.userData, 'github-token.bin'), 'utf-8')).not.toContain(TOKEN)
  })

  it('anteprima della PR: commit, file inviati ed esclusi, ramo non pubblicato', async () => {
    const p = await gh.githubPrPreview('r1', 'main', [])
    expect(p).toMatchObject({
      base: 'main',
      head: 'feature/x',
      commits: 1,
      hasTemplate: true,
      published: false,
    })
    expect(p.included.map((f) => f.path).sort()).toEqual(['.github/pull_request_template.md', 'a.ts'])
    expect(p.excluded.map((f) => f.path)).toEqual(['pnpm-lock.yaml'])
    expect(store.prompts).toHaveLength(0)
    await expect(gh.githubPrPreview('r1', 'feature/x', [])).rejects.toThrow(/già sul ramo di base/)
    await expect(gh.githubPrPreview('r1', 'non-esiste', [])).rejects.toThrow(/non esiste/)
    await expect(gh.githubPrPreview('r1', '--evil', [])).rejects.toThrow(/ramo di base/)
  })

  it('la bozza usa commit, modello e istruzioni; non invia i file esclusi', async () => {
    update({ commitInstructions: 'Cita sempre il ticket' })
    store.answers.push({ title: 'feat(ui): aggiunge due', body: '## Cosa cambia\nDue.', notes: '' })
    const d = await gh.githubPrDraft('r1', 'main', [])
    expect(d.title).toBe('feat(ui): aggiunge due')
    const prompt = store.prompts[0] ?? ''
    expect(prompt).toContain('feat(ui): aggiunge due')
    expect(prompt).toContain('Dettaglio del cambio')
    expect(prompt).toContain('## Come testare')
    expect(prompt).toContain('Cita sempre il ticket')
    expect(prompt).not.toContain('lock: 1')
  })

  it('una repo bloccata non invia nulla', async () => {
    update({ aiBlocked: true })
    await expect(gh.githubPrDraft('r1', 'main', [])).rejects.toThrow(/Non inviare all’AI/)
    expect(store.prompts).toHaveLength(0)
  })

  it('crea la PR solo se il ramo è pubblicato e senza commit in sospeso', async () => {
    await expect(gh.githubPrCreate('r1', { base: 'main', title: 'T' })).rejects.toThrow(
      /non è ancora pubblicato/,
    )
    sh(root, 'config', 'branch.feature/x.remote', 'origin')
    sh(root, 'config', 'branch.feature/x.merge', 'refs/heads/feature/x')
    sh(root, 'update-ref', 'refs/remotes/origin/feature/x', 'HEAD~1')
    await expect(gh.githubPrCreate('r1', { base: 'main', title: 'T' })).rejects.toThrow(
      /1 commit non pubblicati/,
    )
    sh(root, 'update-ref', 'refs/remotes/origin/feature/x', 'HEAD')
    expect((await gh.githubPrPreview('r1', 'main', [])).published).toBe(true)
    responses.push({
      number: 5,
      title: 'T',
      html_url: 'https://github.com/o/r/pull/5',
      head: { ref: 'feature/x' },
      base: { ref: 'main' },
      user: { login: 'm' },
    })
    const out = await gh.githubPrCreate('r1', { base: 'main', title: 'T', body: 'B', draft: true })
    expect(out.pull.number).toBe(5)
    expect(fetched[0]).toMatchObject({
      method: 'POST',
      url: 'https://api.github.com/repos/o/r/pulls',
      body: { head: 'feature/x', base: 'main', draft: true },
    })
  })

  it('la bozza di issue invia solo il testo dell’utente e tiene le etichette esistenti', async () => {
    responses.push(
      [
        { name: 'bug', color: 'ff0000' },
        { name: 'ui', color: '00ff00' },
      ],
      [],
      [],
    )
    store.answers.push({ title: 'Il pulsante non risponde', body: 'Dettagli', labels: ['bug', 'inventata'] })
    const d = await gh.githubIssueDraft('r1', 'Il pulsante Salva non fa nulla')
    expect(d.labels).toEqual(['bug'])
    expect(store.prompts[0]).toContain('Il pulsante Salva non fa nulla')
    expect(store.prompts[0]).toContain('bug, ui')
    expect(store.prompts[0]).not.toContain('a.ts')
    await expect(gh.githubIssueDraft('r1', '  ')).rejects.toThrow(/Descrivi/)
    await expect(gh.githubIssueState('r1', 3, 'boh')).rejects.toThrow(/Stato non valido/)
    await expect(gh.githubIssueComment('r1', 3, ' ')).rejects.toThrow(/Scrivi il commento/)
  })

  it('un remote che non è GitHub.com non è usabile; si aprono solo pagine github.com', async () => {
    sh(root, 'remote', 'set-url', 'origin', 'https://gitlab.com/o/r.git')
    expect((await gh.githubState('r1')).remote).toBeNull()
    await expect(gh.githubIssues('r1', {})).rejects.toThrow(/non è un indirizzo di GitHub/)
    sh(root, 'remote', 'set-url', 'origin', 'git@github.com:o/r.git')
    await gh.githubOpen('https://github.com/o/r/pull/5')
    expect(store.opened).toEqual(['https://github.com/o/r/pull/5'])
    await expect(gh.githubOpen('https://evil.com/x')).rejects.toThrow(/github\.com/)
    await expect(gh.githubOpen('file:///etc/passwd')).rejects.toThrow(/github\.com/)
    await writeToken(TOKEN, 'm')
  })
})
