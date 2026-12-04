import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { GitRepo } from '@shared/git'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => ({ repos: new Map<string, unknown>() }))
vi.mock('../src/main/services/app-config', () => ({
  getStorage: () => ({
    listGitRepos: async () => [...store.repos.values()],
    saveGitRepo: async (r: GitRepo) => {
      store.repos.set(r.id, r)
      return r
    },
    removeGitRepo: async (id: string) => void store.repos.delete(id),
  }),
}))

import * as git from '../src/main/services/git'

let hasGit = true
try {
  execFileSync('git', ['--version'])
} catch {
  hasGit = false
}

const ENV = {
  ...process.env,
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 't@test.it',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 't@test.it',
}
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, stdio: 'pipe' })

// Git vero: sul runner Windows della CI processi lenti e file in parallelo superano i limiti predefiniti.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 })
describe.skipIf(!hasGit)('git: servizio con una repo vera', () => {
  let tmp = ''
  let root = ''
  let empty = ''
  let repo: GitRepo

  beforeAll(async () => {
    tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-git-')))
    root = path.join(tmp, 'progetto')
    empty = path.join(tmp, 'vuota')
    await fs.mkdir(path.join(root, 'src'), { recursive: true })
    await fs.mkdir(empty)
    sh(empty, 'init', '-q', '-b', 'main')
    sh(root, 'init', '-q', '-b', 'main')
    await fs.writeFile(path.join(root, 'a.txt'), 'uno\n')
    sh(root, 'add', '.')
    sh(root, 'commit', '-q', '-m', 'feat: uno')
    await fs.writeFile(path.join(root, 'b.txt'), 'due\n')
    sh(root, 'add', '.')
    sh(root, 'commit', '-q', '-m', 'fix: due è accentato', '-m', 'Corpo del messaggio')
    // stato sporco: modificato, rinominato, non tracciato con spazi
    await fs.writeFile(path.join(root, 'a.txt'), 'uno\nmodificato\n')
    sh(root, 'mv', 'b.txt', 'src/b.txt')
    await fs.writeFile(path.join(root, 'nuovo file.txt'), 'x')
  })

  afterAll(async () => {
    await fs.rm(tmp, { recursive: true, force: true })
  })

  it('riconosce git e la versione', async () => {
    const info = await git.gitInfo(true)
    expect(info.available).toBe(true)
    expect(info.supported).toBe(true)
  })

  it('aggiunge una repo anche scegliendo una sottocartella, senza duplicati', async () => {
    repo = await git.addRepo(path.join(root, 'src'))
    expect(path.normalize(repo.path)).toBe(path.normalize(root))
    expect(repo.name).toBe('progetto')
    const again = await git.addRepo(root)
    expect(again.id).toBe(repo.id)
    expect(await git.listRepos()).toHaveLength(1)
  })

  it('rifiuta una cartella che non è una repo', async () => {
    const plain = path.join(tmp, 'semplice')
    await fs.mkdir(plain)
    await expect(git.addRepo(plain)).rejects.toThrow(/non è una repo/)
  })

  it('legge lo stato', async () => {
    const s = await git.status(repo.id)
    expect(s.branch).toBe('main')
    expect(s.upstream).toBeNull()
    expect(s.operation).toBeNull()
    const byPath = Object.fromEntries(s.files.map((f) => [f.path, f]))
    expect(byPath['a.txt']).toMatchObject({ worktree: 'modified' })
    expect(byPath['src/b.txt']).toMatchObject({ index: 'renamed', origPath: 'b.txt' })
    expect(byPath['nuovo file.txt']).toMatchObject({ worktree: 'untracked' })
  })

  it('segnala un merge lasciato a metà', async () => {
    const mergeHead = path.join(root, '.git', 'MERGE_HEAD')
    await fs.writeFile(mergeHead, `${'a'.repeat(40)}\n`)
    expect((await git.status(repo.id)).operation).toBe('merge')
    await fs.rm(mergeHead)
  })

  it('legge il log con paginazione e ricerca', async () => {
    const page = await git.log(repo.id, { limit: 10, skip: 0 })
    expect(page.commits.map((c) => c.subject)).toEqual(['fix: due è accentato', 'feat: uno'])
    expect(page.commits[0]?.refs).toContain('HEAD → main')
    expect(page.hasMore).toBe(false)
    const first = await git.log(repo.id, { limit: 1, skip: 0 })
    expect(first.hasMore).toBe(true)
    const second = await git.log(repo.id, { limit: 1, skip: 1 })
    expect(second.commits[0]?.subject).toBe('feat: uno')
    expect(second.hasMore).toBe(false)
    expect((await git.log(repo.id, { limit: 10, skip: 0, search: 'UNO' })).commits).toHaveLength(1)
    expect((await git.log(repo.id, { limit: 10, skip: 0, ref: 'all' })).commits).toHaveLength(2)
    expect((await git.log(repo.id, { limit: 10, skip: 0, path: 'a.txt' })).commits).toHaveLength(1)
  })

  it('rifiuta riferimenti con caratteri strani', async () => {
    await expect(git.log(repo.id, { limit: 10, skip: 0, ref: '--output=/tmp/x' })).rejects.toThrow(
      /non valido/,
    )
    await expect(git.log(repo.id, { limit: 10, skip: 0, ref: 'nonesiste' })).rejects.toThrow(/non trovato/)
  })

  it('mostra il dettaglio di un commit', async () => {
    const [head] = (await git.log(repo.id, { limit: 1, skip: 0 })).commits
    const d = await git.show(repo.id, head?.hash ?? '')
    expect(d.body).toBe('Corpo del messaggio')
    expect(d.files).toEqual([{ path: 'b.txt', status: 'A', additions: 1, deletions: 0 }])
    expect(d.patch).toContain('+due')
    expect(d.truncated).toBe(false)
    await expect(git.show(repo.id, '--help')).rejects.toThrow(/non valido/)
  })

  it('gestisce una repo senza commit', async () => {
    const e = await git.addRepo(empty)
    expect((await git.log(e.id, { limit: 10, skip: 0 })).commits).toEqual([])
    const s = await git.status(e.id)
    expect(s.head).toBeNull()
    expect(s.branch).toBe('main')
  })

  it('elenca i rami e aggiorna nome e blocco AI', async () => {
    sh(root, 'branch', 'feature/prova')
    expect(await git.branches(repo.id)).toEqual(expect.arrayContaining(['main', 'feature/prova']))
    const updated = await git.updateRepo({ ...repo, name: 'Dev Hub', aiBlocked: true, path: '/altrove' })
    expect(updated).toMatchObject({ name: 'Dev Hub', aiBlocked: true, path: repo.path })
  })

  it('spiega che la cartella non esiste più e permette di ricollegarla', async () => {
    const moved = path.join(tmp, 'spostata')
    await fs.rename(root, moved)
    await expect(git.status(repo.id)).rejects.toThrow(/non esiste più/)
    const relinked = await git.relinkRepo(repo.id, moved)
    expect(path.normalize(relinked.path)).toBe(path.normalize(moved))
    expect((await git.status(repo.id)).branch).toBe('main')
  })
})
