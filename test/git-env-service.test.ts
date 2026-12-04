import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { type GitRepo, normalizeGitRepo } from '@shared/git'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => ({ repos: new Map<string, unknown>() }))
vi.mock('../src/main/services/app-config', () => ({
  getStorage: () => ({ listGitRepos: async () => [...store.repos.values()] as GitRepo[] }),
}))

import * as env from '../src/main/services/git-env'

let hasGit = true
try {
  execFileSync('git', ['--version'])
} catch {
  hasGit = false
}
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, stdio: 'pipe' }).toString()

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 })
describe.skipIf(!hasGit)('git: file .env e .gitignore', () => {
  let dir = ''
  const read = (f: string) => fs.readFile(path.join(dir, f), 'utf-8')

  beforeAll(async () => {
    dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-env-')))
    sh(dir, 'init', '-q', '-b', 'main')
    sh(dir, 'config', 'user.email', 't@t.it')
    sh(dir, 'config', 'user.name', 'Test')
    await fs.writeFile(path.join(dir, '.env'), 'A=1\r\n')
    sh(dir, 'add', '.env')
    sh(dir, 'commit', '-q', '-m', 'chore: base')
    store.repos.set('A', normalizeGitRepo({ id: 'A', name: 'a', path: dir }))
  })
  afterAll(async () => fs.rm(dir, { recursive: true, force: true }))

  it('elenca i file con il loro stato', async () => {
    const list = await env.envList('A')
    expect(list.map((f) => f.name)).toEqual(['.env', '.env.local', '.env.deployment', '.env.production'])
    expect(list[0]).toMatchObject({ exists: true, tracked: true, ignored: false })
    expect(list[1]).toMatchObject({ exists: false, tracked: false })
  })

  it('crea e modifica, tenendo CRLF e rifiutando di sovrascrivere', async () => {
    expect(await env.envRead('A', '.env.local')).toBeNull()
    await env.envSave('A', '.env.local', 'K=v\n', null)
    await expect(env.envSave('A', '.env.local', 'K=w\n', null)).rejects.toThrow(/cambiato su disco/)
    expect(await env.envRead('A', '.env')).toBe('A=1\n')
    await env.envSave('A', '.env', 'A=2\n', 'A=1\n')
    expect(await read('.env')).toBe('A=2\r\n')
    await expect(env.envRead('A', '../.env')).rejects.toThrow()
    await expect(env.envSave('A', 'package.json', '{}', null)).rejects.toThrow()
    expect((await fs.readdir(dir)).filter((f) => f.endsWith('tmp'))).toEqual([])
  })

  it('ignora un file, trova quelli già tracciati e li toglie dall’indice', async () => {
    await env.envIgnore('A', '.env')
    await env.envIgnore('A', '.env')
    expect(await read('.gitignore')).toBe('/.env\n')
    const info = await env.ignoreInfo('A')
    expect(info.trackedIgnored).toEqual(['.env'])
    expect(info.untracked).toContain('.env.local')
    expect(await env.ignoreCheck('A', '.env')).toMatchObject({ ignored: true, source: '.gitignore', line: 1 })
    expect(await env.ignoreCheck('A', '.env.local')).toMatchObject({ ignored: false })
    await expect(env.ignoreUntrack('A', ['.gitignore'])).rejects.toThrow(/cambiato/)
    await env.ignoreUntrack('A', ['.env'])
    expect(sh(dir, 'ls-files')).not.toContain('.env')
    expect(await read('.env')).toBe('A=2\r\n')
  })

  it('salva .gitignore e controlla le eccezioni', async () => {
    const { content } = await env.ignoreInfo('A')
    await env.ignoreSave('A', `${content}.env.*\n!.env.example\n`, content)
    expect((await env.ignoreCheck('A', '.env.example')).ignored).toBe(false)
    expect((await env.ignoreCheck('A', '.env.production')).ignored).toBe(true)
    await expect(env.ignoreSave('A', 'x\n', 'vecchio')).rejects.toThrow(/cambiato su disco/)
  })

  it.skipIf(process.platform === 'win32')('non segue i link simbolici', async () => {
    await fs.symlink('/etc/hostname', path.join(dir, '.env.link'))
    await expect(env.envRead('A', '.env.link')).rejects.toThrow(/link/)
  })
})
