import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { type GitRepo, normalizeGitRepo, validateInitRequest } from '@shared/git'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => ({ repos: new Map<string, unknown>() }))
vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir() }, shell: { openPath: async () => '' } }))
vi.mock('../src/main/services/app-config', () => ({
  getStorage: () => ({
    listGitRepos: async () => [...store.repos.values()],
    saveGitRepo: async (r: GitRepo) => (store.repos.set(r.id, r), r),
    removeGitRepo: async (id: string) => void store.repos.delete(id),
    readSettings: async () => ({ git: {} }),
  }),
}))

import { initRepo } from '../src/main/services/git-init'

let hasGit = true
try {
  execFileSync('git', ['--version'])
} catch {
  hasGit = false
}
const sh = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, stdio: 'pipe' }).toString().trim()

const base = { branch: 'main', userName: '', userEmail: '', remoteUrl: '' }

describe('validateInitRequest', () => {
  const ok = { ...base, parentDir: 'C:/progetti', name: 'nuovo' }
  it('accetta una richiesta minima e una completa', () => {
    expect(validateInitRequest(ok)).toBeNull()
    expect(
      validateInitRequest({
        ...ok,
        parentDir: '/home/m',
        userName: 'Maurizio',
        userEmail: 'm@x.it',
        remoteUrl: 'git@github.com:u/r.git',
      }),
    ).toBeNull()
  })
  it('rifiuta cartella, nome, ramo, autore e remote non validi', () => {
    expect(validateInitRequest({ ...ok, parentDir: '' })).toMatch(/Scegli la cartella/)
    expect(validateInitRequest({ ...ok, parentDir: 'relativo' })).toMatch(/Scegli la cartella/)
    expect(validateInitRequest({ ...ok, name: 'a/b' })).toMatch(/caratteri non validi/)
    for (const branch of ['', 'a b', '-x', 'a..b', 'x.lock', 'a@{1}'])
      expect(validateInitRequest({ ...ok, branch }), branch).toMatch(/ramo/)
    expect(validateInitRequest({ ...ok, userName: 'M' })).toMatch(/sia il nome sia l’email/)
    expect(validateInitRequest({ ...ok, userName: 'M', userEmail: 'non-email' })).toMatch(
      /email non è valida/,
    )
    expect(validateInitRequest({ ...ok, remoteUrl: 'ext::sh -c boom' })).toMatch(/non valido|spazi/)
  })
})

describe.skipIf(!hasGit)('initRepo su cartelle vere', () => {
  let tmp = ''
  beforeAll(async () => {
    tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-init-')))
  })
  afterAll(async () => {
    await fs.rm(tmp, { recursive: true, force: true })
  })

  it('crea la cartella, inizializza il ramo, imposta autore e origin solo per la repo e la aggiunge all’elenco', async () => {
    const repo = await initRepo({
      parentDir: tmp,
      name: 'completa',
      branch: 'sviluppo',
      userName: 'Maurizio T',
      userEmail: 'm@example.it',
      remoteUrl: 'https://github.com/u/completa.git',
    })
    const dir = path.join(tmp, 'completa')
    expect(repo.path).toBe(dir)
    expect(store.repos.has(repo.id)).toBe(true)
    expect(sh(dir, 'symbolic-ref', '--short', 'HEAD')).toBe('sviluppo')
    expect(sh(dir, 'config', '--local', 'user.name')).toBe('Maurizio T')
    expect(sh(dir, 'config', '--local', 'user.email')).toBe('m@example.it')
    expect(sh(dir, 'remote', 'get-url', 'origin')).toBe('https://github.com/u/completa.git')
  })

  it('senza autore né remote non scrive niente di superfluo; usa main se il ramo manca', async () => {
    const repo = await initRepo({ parentDir: tmp, name: 'minima' })
    const dir = path.join(tmp, 'minima')
    expect(repo.name).toBe('minima')
    expect(sh(dir, 'symbolic-ref', '--short', 'HEAD')).toBe('main')
    expect(
      sh(dir, 'config', '--local', '--list')
        .split('\n')
        .filter((l) => /^(user|remote)\./.test(l)),
    ).toEqual([])
  })

  it('accetta una cartella già creata ma vuota; rifiuta cartelle piene o già repo', async () => {
    await fs.mkdir(path.join(tmp, 'vuota'))
    await expect(initRepo({ parentDir: tmp, name: 'vuota' })).resolves.toMatchObject({ name: 'vuota' })
    await fs.mkdir(path.join(tmp, 'piena'))
    await fs.writeFile(path.join(tmp, 'piena', 'a.txt'), 'x')
    await expect(initRepo({ parentDir: tmp, name: 'piena' })).rejects.toThrow(/non è vuota/)
    await expect(initRepo({ parentDir: tmp, name: 'completa' })).rejects.toThrow(/non è vuota/)
    await expect(initRepo({ parentDir: path.join(tmp, 'assente'), name: 'x' })).rejects.toThrow(/non esiste/)
    await expect(initRepo({ parentDir: tmp, name: '../fuga' })).rejects.toThrow(/caratteri non validi/)
    await expect(initRepo(null)).rejects.toThrow()
  })

  it('se un passo fallisce toglie la cartella creata', async () => {
    await expect(
      initRepo({ parentDir: tmp, name: 'fallita', userName: 'M', userEmail: 'x', remoteUrl: '' }),
    ).rejects.toThrow(/email/)
    await expect(fs.access(path.join(tmp, 'fallita'))).rejects.toThrow()
    expect(normalizeGitRepo({}).tags).toEqual([])
  })
})
