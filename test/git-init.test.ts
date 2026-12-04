import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { type GitRepo, normalizeGitRepo, validateInitRequest } from '@shared/git'
import { DEFAULT_SCAFFOLD } from '@shared/git-scaffold'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => ({ repos: new Map<string, unknown>() }))
vi.mock('electron', () => ({
  app: { getPath: () => os.tmpdir() },
  shell: { openPath: async () => '' },
}))
vi.mock('../src/main/services/app-config', () => ({
  getStorage: () => ({
    listGitRepos: async () => [...store.repos.values()],
    saveGitRepo: async (r: GitRepo) => {
      store.repos.set(r.id, r)
      return r
    },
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

const base = {
  branch: 'main',
  userName: '',
  userEmail: '',
  remoteUrl: '',
  scaffold: null,
  runId: '',
}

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
    const { repo, warnings } = await initRepo({
      ...base,
      parentDir: tmp,
      name: 'completa',
      branch: 'sviluppo',
      userName: 'Maurizio T',
      userEmail: 'm@example.it',
      remoteUrl: 'https://github.com/u/completa.git',
    })
    const dir = path.join(tmp, 'completa')
    expect(warnings).toEqual([])
    expect(repo.path).toBe(dir)
    expect(store.repos.has(repo.id)).toBe(true)
    expect(sh(dir, 'symbolic-ref', '--short', 'HEAD')).toBe('sviluppo')
    expect(sh(dir, 'config', '--local', 'user.name')).toBe('Maurizio T')
    expect(sh(dir, 'config', '--local', 'user.email')).toBe('m@example.it')
    expect(sh(dir, 'remote', 'get-url', 'origin')).toBe('https://github.com/u/completa.git')
  })

  it('senza autore né remote non scrive niente di superfluo; usa main se il ramo manca', async () => {
    const { repo } = await initRepo({
      ...base,
      branch: '',
      parentDir: tmp,
      name: 'minima',
    })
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
    await expect(initRepo({ ...base, parentDir: tmp, name: 'vuota' })).resolves.toMatchObject({
      repo: { name: 'vuota' },
    })
    await fs.mkdir(path.join(tmp, 'piena'))
    await fs.writeFile(path.join(tmp, 'piena', 'a.txt'), 'x')
    await expect(initRepo({ ...base, parentDir: tmp, name: 'piena' })).rejects.toThrow(/non è vuota/)
    await expect(initRepo({ ...base, parentDir: tmp, name: 'completa' })).rejects.toThrow(/non è vuota/)
    await expect(initRepo({ ...base, parentDir: path.join(tmp, 'assente'), name: 'x' })).rejects.toThrow(
      /non esiste/,
    )
    await expect(initRepo({ ...base, parentDir: tmp, name: '../fuga' })).rejects.toThrow(
      /caratteri non validi/,
    )
    await expect(initRepo(null)).rejects.toThrow()
  })

  it('se un passo fallisce toglie la cartella creata', async () => {
    await expect(
      initRepo({
        ...base,
        parentDir: tmp,
        name: 'fallita',
        userName: 'M',
        userEmail: 'x',
      }),
    ).rejects.toThrow(/email/)
    await expect(fs.access(path.join(tmp, 'fallita'))).rejects.toThrow()
    expect(normalizeGitRepo({}).tags).toEqual([])
  })

  describe.skipIf(process.platform === 'win32')('con scaffolding (pnpm finto)', () => {
    let bin = ''
    let log = ''
    const oldPath = process.env.PATH
    const fakePm = async (body: string, pm = 'pnpm') => {
      await fs.writeFile(path.join(bin, pm), `#!/bin/sh\necho "$@" >> "${log}"\n${body}\n`, {
        mode: 0o755,
      })
    }
    beforeAll(async () => {
      bin = await fs.mkdtemp(path.join(tmp, 'bin-'))
      log = path.join(bin, 'calls.log')
      process.env.PATH = `${bin}${path.delimiter}${oldPath}`
    })
    afterAll(() => {
      process.env.PATH = oldPath
    })

    it('scrive i file, installa con pnpm e attiva husky', async () => {
      await fs.writeFile(log, '')
      await fakePm('exit 0')
      const { repo, warnings } = await initRepo({
        ...base,
        parentDir: tmp,
        name: 'vite-ok',
        scaffold: DEFAULT_SCAFFOLD,
      })
      const dir = path.join(tmp, 'vite-ok')
      expect(warnings).toEqual([])
      expect(repo.path).toBe(dir)
      await expect(fs.access(path.join(dir, 'vite.config.ts'))).resolves.toBeUndefined()
      expect((await fs.stat(path.join(dir, '.husky', 'commit-msg'))).mode & 0o111).not.toBe(0)
      const pkg = JSON.parse(await fs.readFile(path.join(dir, 'package.json'), 'utf-8')) as {
        scripts: Record<string, string>
      }
      expect(pkg.scripts.prepare).toBe('husky')
      const calls = (await fs.readFile(log, 'utf-8')).split('\n').filter(Boolean)
      expect(calls[0]).toBe('--version')
      expect(calls).toContain('add react react-dom')
      expect(calls.some((c) => c.startsWith('add -D vite typescript'))).toBe(true)
      expect(calls).toContain('exec husky')
    })

    it('con npm e yarn usa i loro comandi e gli hook di husky adatti', async () => {
      await fakePm('exit 0', 'npm')
      await fakePm('exit 0', 'yarn')
      for (const pm of ['npm', 'yarn'] as const) {
        await fs.writeFile(log, '')
        const name = `vite-${pm}`
        const { warnings } = await initRepo({
          ...base,
          parentDir: tmp,
          name,
          scaffold: { ...DEFAULT_SCAFFOLD, pm },
        })
        expect(warnings).toEqual([])
        const calls = (await fs.readFile(log, 'utf-8')).split('\n').filter(Boolean)
        expect(calls).toContain(pm === 'npm' ? 'install react react-dom' : 'add react react-dom')
        expect(calls.some((c) => c.startsWith(pm === 'npm' ? 'install -D vite' : 'add -D vite'))).toBe(true)
        expect(calls).toContain(pm === 'npm' ? 'exec --no -- husky' : 'husky')
        const hook = await fs.readFile(path.join(tmp, name, '.husky', 'commit-msg'), 'utf-8')
        expect(hook).toBe(
          pm === 'npm' ? 'npx --no -- commitlint --edit "$1"\n' : 'yarn commitlint --edit "$1"\n',
        )
      }
    })

    it('se l’installazione fallisce la repo resta e si ricevono i comandi manuali', async () => {
      await fs.writeFile(log, '')
      await fakePm('[ "$1" = "--version" ] && exit 0\nexit 1')
      const { warnings } = await initRepo({
        ...base,
        parentDir: tmp,
        name: 'vite-ko',
        scaffold: DEFAULT_SCAFFOLD,
      })
      expect(warnings.join(' ')).toMatch(/non è riuscita.*pnpm add react react-dom/)
      await expect(fs.access(path.join(tmp, 'vite-ko', 'package.json'))).resolves.toBeUndefined()
      expect(sh(path.join(tmp, 'vite-ko'), 'rev-parse', '--is-inside-work-tree')).toBe('true')
    })

    it('senza pnpm avvisa ma crea i file', async () => {
      await fs.rm(path.join(bin, 'pnpm'))
      process.env.PATH = `${bin}${path.delimiter}${path.dirname(execFileSync('which', ['git']).toString().trim())}`
      try {
        const { warnings } = await initRepo({
          ...base,
          parentDir: tmp,
          name: 'vite-nopnpm',
          scaffold: { ...DEFAULT_SCAFFOLD, husky: false },
        })
        expect(warnings.join(' ')).toMatch(/pnpm non è installato/)
        await expect(fs.access(path.join(tmp, 'vite-nopnpm', 'index.html'))).resolves.toBeUndefined()
      } finally {
        process.env.PATH = `${bin}${path.delimiter}${oldPath}`
      }
    })
  })
})
