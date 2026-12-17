import { execFileSync, spawnSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { GITHUB_TOKEN_ENV, githubCredentialArgs, gitSubcommand, isNetworkGitCommand } from '@shared/git-auth'
import { isIdentityError, parseIdentityInput, validateIdentity } from '@shared/git-identity'
import { explainGitError } from '@shared/git-parse'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => ({ repos: new Map<string, unknown>() }))
vi.mock('../src/main/services/app-config', () => ({
  getStorage: () => ({ listGitRepos: async () => [...store.repos.values()] }),
}))

import { repoIdentity, setRepoIdentity } from '../src/main/services/git-identity'
import { githubAuth, setGithubTokenSource } from '../src/main/services/git-run'

let hasGit = true
try {
  execFileSync('git', ['--version'])
} catch {
  hasGit = false
}

describe('identità di git (puro)', () => {
  it('legge l’input senza fidarsi della forma', () => {
    expect(
      parseIdentityInput({
        name: ' Ada ',
        email: ' ada@x.it ',
        scope: 'local',
      }),
    ).toEqual({
      name: 'Ada',
      email: 'ada@x.it',
      scope: 'local',
    })
    expect(parseIdentityInput(null)).toEqual({
      name: '',
      email: '',
      scope: 'global',
    })
    expect(parseIdentityInput({ scope: 'system' }).scope).toBe('global')
  })
  it('valida nome ed email', () => {
    expect(validateIdentity({ name: 'Ada', email: 'ada@x.it' })).toBeNull()
    expect(validateIdentity({ name: '', email: 'ada@x.it' })).toMatch(/nome/)
    expect(validateIdentity({ name: 'Ada', email: '' })).toMatch(/email/)
    expect(validateIdentity({ name: 'Ada', email: 'non-una-email' })).toMatch(/non è valida/)
    expect(validateIdentity({ name: 'Ada\n[core]', email: 'ada@x.it' })).toMatch(/nome non è valido/)
  })
  it('riconosce l’errore «identità sconosciuta», originale o tradotto', () => {
    expect(isIdentityError('*** Please tell me who you are.')).toBe(true)
    expect(isIdentityError(explainGitError('Author identity unknown'))).toBe(true)
    expect(isIdentityError('Niente in stage')).toBe(false)
  })
})

describe('credenziale GitHub (puro)', () => {
  it('trova il sottocomando saltando le opzioni globali', () => {
    expect(gitSubcommand(['-c', 'protocol.ext.allow=never', 'clone', '--progress'])).toBe('clone')
    expect(gitSubcommand(['--no-optional-locks', 'status'])).toBe('status')
    expect(gitSubcommand([])).toBeNull()
  })
  it('solo i comandi di rete ricevono la credenziale', () => {
    for (const cmd of ['fetch', 'pull', 'push', 'clone', 'ls-remote'])
      expect(isNetworkGitCommand([cmd])).toBe(true)
    for (const cmd of ['status', 'commit', 'config', 'log']) expect(isNetworkGitCommand([cmd])).toBe(false)
  })
  it('l’helper vale solo per https://github.com e il token non è negli argomenti', () => {
    const args = githubCredentialArgs()
    expect(
      args.filter((a) => a !== '-c').every((a) => a.startsWith('credential.https://github.com.helper=')),
    ).toBe(true)
    expect(args.join(' ')).not.toMatch(/ghp_|github_pat_/)
  })
  it('runGit aggiunge helper e token solo ai comandi di rete, e solo se c’è un token', async () => {
    setGithubTokenSource(async () => 'tok-123')
    const push = await githubAuth(['push', 'origin'])
    expect(push.args).toEqual(githubCredentialArgs())
    expect(push.env).toEqual({ [GITHUB_TOKEN_ENV]: 'tok-123' })
    expect(await githubAuth(['commit', '-F', 'x'])).toEqual({
      args: [],
      env: {},
    })
    setGithubTokenSource(async () => null)
    expect(await githubAuth(['push'])).toEqual({ args: [], env: {} })
  })
})

describe.skipIf(!hasGit)('credenziale GitHub con git vero', () => {
  // configurazione vuota: gli helper globali o di sistema del computer (sul runner possono bloccarsi) non entrano
  let emptyConfig = ''
  beforeAll(async () => {
    emptyConfig = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-cred-')), 'gitconfig')
    await fs.writeFile(emptyConfig, '')
  })
  afterAll(async () => {
    await fs.rm(path.dirname(emptyConfig), { recursive: true, force: true })
  })
  const fill = (host: string, before: string[] = []) =>
    spawnSync('git', [...before, ...githubCredentialArgs(), 'credential', 'fill'], {
      input: `protocol=https\nhost=${host}\n\n`,
      env: {
        ...process.env,
        [GITHUB_TOKEN_ENV]: 'tok-123',
        GIT_CONFIG_GLOBAL: emptyConfig,
        GIT_CONFIG_NOSYSTEM: '1',
        GIT_TERMINAL_PROMPT: '0',
        GIT_ASKPASS: '',
        SSH_ASKPASS: '',
      },
      encoding: 'utf-8',
      timeout: 20_000,
    })

  it('github.com riceve username e token dall’helper, al posto degli helper già configurati', () => {
    const other = ['-c', 'credential.helper=!f() { echo username=altro; echo password=vecchia; }; f']
    const r = fill('github.com', other)
    expect(r.stdout).toContain('username=x-access-token')
    expect(r.stdout).toContain('password=tok-123')
    expect(r.stdout).not.toContain('vecchia')
  })
  it('gli altri host non ricevono il token', () => {
    const r = fill('gitlab.com')
    expect(r.stdout).not.toContain('tok-123')
  })
})

describe.skipIf(!hasGit)('identità di git su una repo vera', () => {
  let tmp = ''
  let repo = ''
  const savedGlobal = process.env.GIT_CONFIG_GLOBAL
  beforeAll(async () => {
    tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-identity-'))
    repo = path.join(tmp, 'repo')
    await fs.mkdir(repo)
    execFileSync('git', ['init', '-q'], { cwd: repo })
    // la configurazione globale finisce in un file temporaneo: il ~/.gitconfig vero non si tocca
    process.env.GIT_CONFIG_GLOBAL = path.join(tmp, 'gitconfig')
    await fs.writeFile(process.env.GIT_CONFIG_GLOBAL, '')
    store.repos.set('r1', { id: 'r1', name: 'repo', path: repo })
  })
  afterAll(async () => {
    if (savedGlobal === undefined) delete process.env.GIT_CONFIG_GLOBAL
    else process.env.GIT_CONFIG_GLOBAL = savedGlobal
    await fs.rm(tmp, { recursive: true, force: true })
  })

  it('salva per la sola repo o per tutte, e la rilegge', async () => {
    expect(await repoIdentity('r1')).toEqual({
      global: { name: '', email: '' },
      local: { name: '', email: '' },
    })
    const local = await setRepoIdentity('r1', {
      name: 'Ada',
      email: 'ada@lavoro.it',
      scope: 'local',
    })
    expect(local.local).toEqual({ name: 'Ada', email: 'ada@lavoro.it' })
    expect(local.global).toEqual({ name: '', email: '' })
    const global = await setRepoIdentity('r1', {
      name: 'Ada L.',
      email: 'ada@casa.it',
      scope: 'global',
    })
    expect(global.global).toEqual({ name: 'Ada L.', email: 'ada@casa.it' })
    expect(await fs.readFile(process.env.GIT_CONFIG_GLOBAL as string, 'utf-8')).toContain('ada@casa.it')
  })
  it('rifiuta valori non validi senza scrivere nulla', async () => {
    await expect(setRepoIdentity('r1', { name: 'X', email: 'no', scope: 'local' })).rejects.toThrow(
      /non è valida/,
    )
    expect((await repoIdentity('r1')).local.email).toBe('ada@lavoro.it')
  })
})
