import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  DEFAULT_GIT_SETTINGS,
  type GitRepo,
  normalizeGitSettings,
  repoNameFromUrl,
  validateCloneUrl,
  validateFolderName,
} from '@shared/git'
import { explainGitError } from '@shared/git-parse'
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
import { setOutputSink } from '../src/main/services/git-hooks'

describe('clone: indirizzi, nomi e impostazione', () => {
  it('accetta https, ssh, scp e file; rifiuta il resto', () => {
    for (const ok of [
      'https://github.com/moris88/dev-hub.git',
      'http://server.local/x/y',
      'ssh://git@host.it/team/repo.git',
      'git@github.com:moris88/dev-hub.git',
      'file:///tmp/repo.git',
    ])
      expect(validateCloneUrl(ok), ok).toBeNull()
    for (const bad of [
      '',
      '   ',
      'ext::sh -c touch /tmp/x',
      '--upload-pack=evil',
      'C:\\repo',
      'https://',
      'a b',
      '-oProxyCommand=x',
    ])
      expect(validateCloneUrl(bad), bad).not.toBeNull()
  })

  it('ricava il nome della cartella', () => {
    expect(repoNameFromUrl('https://github.com/moris88/dev-hub.git')).toBe('dev-hub')
    expect(repoNameFromUrl('https://github.com/moris88/dev-hub/')).toBe('dev-hub')
    expect(repoNameFromUrl('git@github.com:moris88/altro.git')).toBe('altro')
    expect(repoNameFromUrl('')).toBe('')
  })

  it('valida il nome della cartella', () => {
    expect(validateFolderName('dev-hub')).toBeNull()
    for (const bad of ['', '..', 'a/b', 'a\\b', 'x:y', 'fine.', ' x'])
      expect(validateFolderName(bad), bad).not.toBeNull()
  })

  it('la cartella predefinita è vuota di default e viene ripulita', () => {
    expect(DEFAULT_GIT_SETTINGS.cloneDir).toBe('')
    expect(normalizeGitSettings({ cloneDir: '  C:/Progetti  ' }).cloneDir).toBe('C:/Progetti')
    expect(normalizeGitSettings({ cloneDir: 5 as never }).cloneDir).toBe('')
  })

  it('traduce gli errori di clone più comuni', () => {
    expect(explainGitError("fatal: repository 'https://x/y.git/' not found")).toMatch(/Repo non trovata/)
    expect(explainGitError('fatal: Could not resolve host: x.it')).toMatch(/non raggiungibile/)
    expect(explainGitError('git@h: Permission denied (publickey).')).toMatch(/SSH/)
  })
})

let hasGit = true
try {
  execFileSync('git', ['--version'])
} catch {
  hasGit = false
}
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, stdio: 'pipe' }).toString()

// Git vero: sul runner Windows della CI processi lenti e file in parallelo superano i limiti predefiniti.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 })
describe.skipIf(!hasGit)('clone con una repo vera', () => {
  let tmp = ''
  let source = ''
  let dest = ''
  const url = () => `file://${source.replace(/\\/g, '/')}`.replace('file://C:', 'file:///C:')
  const req = (over: Partial<Parameters<typeof git.cloneRepo>[0]> = {}) => ({
    url: url(),
    parentDir: dest,
    name: 'copia',
    runId: 'run1',
    ...over,
  })

  beforeAll(async () => {
    tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-clone-')))
    source = path.join(tmp, 'origine')
    dest = path.join(tmp, 'progetti')
    await fs.mkdir(source)
    await fs.mkdir(dest)
    sh(source, 'init', '-q', '-b', 'main')
    sh(source, 'config', 'user.email', 't@t.it')
    sh(source, 'config', 'user.name', 'Test')
    await fs.writeFile(path.join(source, 'a.txt'), 'ciao\n')
    sh(source, 'add', '.')
    sh(source, 'commit', '-q', '-m', 'feat: primo')
  })
  afterAll(async () => {
    setOutputSink(null)
    await fs.rm(tmp, { recursive: true, force: true })
  })

  it('clona, salva la repo e manda l’avanzamento', async () => {
    const events: string[] = []
    setOutputSink((e) => events.push(`${e.runId}:${e.hookId}`))
    const repo = await git.cloneRepo(req())
    expect(repo.name).toBe('copia')
    // Con core.autocrlf=true (Windows) il checkout scrive CRLF: confronta il contenuto, non i fine riga.
    const cloned = await fs.readFile(path.join(dest, 'copia', 'a.txt'), 'utf-8')
    expect(cloned.replace(/\r\n/g, '\n')).toBe('ciao\n')
    expect([...store.repos.values()]).toHaveLength(1)
    expect(events.every((e) => e === 'run1:clone')).toBe(true)
    setOutputSink(null)
  })

  it('rifiuta cartelle già piene, indirizzi e nomi non validi', async () => {
    await expect(git.cloneRepo(req())).rejects.toThrow(/esiste già e non è vuota/)
    await expect(git.cloneRepo(req({ url: 'ext::evil' }))).rejects.toThrow(/Indirizzo non valido/)
    await expect(git.cloneRepo(req({ name: '../fuori' }))).rejects.toThrow(/non valido|non validi/)
    await expect(git.cloneRepo(req({ parentDir: 'relativo' }))).rejects.toThrow(/Scegli la cartella/)
    await expect(git.cloneRepo(req({ parentDir: path.join(tmp, 'manca') }))).rejects.toThrow(/non esiste/)
  })

  it('se il clone fallisce non lascia la cartella creata', async () => {
    const missing = `file://${path.join(tmp, 'non-esiste').replace(/\\/g, '/')}`.replace(
      'file://C:',
      'file:///C:',
    )
    await expect(git.cloneRepo(req({ url: missing, name: 'rotta' }))).rejects.toThrow()
    await expect(fs.stat(path.join(dest, 'rotta'))).rejects.toThrow()
  })

  it('clona in una cartella vuota già esistente', async () => {
    await fs.mkdir(path.join(dest, 'vuota'))
    const repo = await git.cloneRepo(req({ name: 'vuota' }))
    expect(repo.path.endsWith('vuota')).toBe(true)
  })
})
