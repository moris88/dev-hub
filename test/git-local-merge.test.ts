import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { type GitRepo, normalizeGitRepo } from '@shared/git'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import {
  finalBranch,
  isMergeRef,
  type LocalMergeInput,
  type LocalMergePreview,
  localMergeProblem,
  localMergeSteps,
  localNameOf,
  parseLocalMergeInput,
} from '../src/shared/git-local-merge'

const store = vi.hoisted(() => ({ repos: new Map<string, unknown>() }))
vi.mock('../src/main/services/app-config', () => ({
  getStorage: () => ({
    listGitRepos: async () => [...store.repos.values()],
    saveGitRepo: async (r: GitRepo) => {
      store.repos.set(r.id, r)
      return r
    },
    readSettings: async () => ({ git: { verifyConventional: true, commitLanguage: 'it', cloneDir: '' } }),
  }),
}))

import * as git from '../src/main/services/git'

const preview = (p: Partial<LocalMergePreview> = {}): LocalMergePreview => ({
  source: 'feat/login',
  target: 'develop',
  createTarget: false,
  upstream: 'origin/develop',
  pushRemote: 'origin',
  behindUpstream: 0,
  aheadUpstream: 0,
  count: 2,
  commits: [],
  fastForward: true,
  protectedTarget: false,
  sourcePublished: false,
  current: 'feat/login',
  blocked: null,
  ...p,
})

const input = (i: Partial<LocalMergeInput> = {}): LocalMergeInput => ({
  source: 'feat/login',
  target: 'develop',
  mode: 'no-ff',
  push: true,
  deleteSource: true,
  returnBack: true,
  allowProtected: false,
  runId: 'r',
  ...i,
})

describe('merge locale', () => {
  it('valida i rami e legge l’input in modo rigoroso', () => {
    expect(isMergeRef('origin/feat/x')).toBe(true)
    expect(isMergeRef('-x')).toBe(false)
    expect(isMergeRef('a..b')).toBe(false)
    expect(isMergeRef('a b')).toBe(false)
    const parsed = parseLocalMergeInput({ source: 'feat/a', target: 'origin/main', push: 'sì', mode: 'x' })
    expect(parsed).toMatchObject({ mode: 'no-ff', push: false, returnBack: true, allowProtected: false })
    expect(() => parseLocalMergeInput({ source: '--force', target: 'main' })).toThrow()
  })

  it('ricava il nome locale di una destinazione remota', () => {
    expect(localNameOf('origin/feat/x', ['origin', 'upstream'])).toBe('feat/x')
    expect(localNameOf('develop', ['origin'])).toBe('develop')
  })

  it('blocca i casi che non si possono fare', () => {
    expect(localMergeProblem(preview(), input())).toBeNull()
    expect(localMergeProblem(preview({ blocked: 'sporco' }), input())).toBe('sporco')
    expect(localMergeProblem(preview({ count: 0 }), input())).toMatch(/contiene già/)
    expect(localMergeProblem(preview({ behindUpstream: 1, aheadUpstream: 1 }), input())).toMatch(/divergenti/)
    expect(localMergeProblem(preview({ fastForward: false }), input({ mode: 'ff-only' }))).toMatch(/avanzare/)
    expect(localMergeProblem(preview({ protectedTarget: true }), input())).toMatch(/protetto/)
    expect(localMergeProblem(preview({ protectedTarget: true }), input({ allowProtected: true }))).toBeNull()
    expect(localMergeProblem(preview({ pushRemote: '' }), input())).toMatch(/remoto/)
  })

  it('elenca i passi e il ramo finale', () => {
    expect(localMergeSteps(preview({ createTarget: true, behindUpstream: 0 }), input())).toEqual([
      'Crea «develop» in locale da «origin/develop»',
      'Unisci «feat/login» (2 commit) con un commit di merge',
      'Pubblica «develop» su «origin»',
      'Elimina il ramo locale «feat/login»',
    ])
    const steps = localMergeSteps(
      preview({ current: 'main', behindUpstream: 3 }),
      input({ push: false, deleteSource: false }),
    )
    expect(steps[0]).toBe('Passa a «develop»')
    expect(steps[1]).toMatch(/3 commit di «origin\/develop»/)
    expect(steps.at(-1)).toBe('Torna a «main»')
    // eliminato il ramo di partenza si resta sulla destinazione
    expect(finalBranch(preview(), input())).toBe('develop')
    expect(finalBranch(preview(), input({ deleteSource: false }))).toBe('feat/login')
  })
})

let hasGit = true
try {
  execFileSync('git', ['--version'])
} catch {
  hasGit = false
}
const sh = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, stdio: 'pipe' }).toString().trim()

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 })
describe.skipIf(!hasGit)('merge locale con un remoto vero', () => {
  let tmp = ''
  let remote = ''
  let a = ''
  const commitIn = async (file: string, msg: string) => {
    await fs.writeFile(path.join(a, file), `${msg}\n`)
    sh(a, 'add', file)
    sh(a, 'commit', '-q', '-m', msg)
  }
  const opts = { mode: 'no-ff', push: true, deleteSource: true, returnBack: true, runId: 'r' }

  beforeAll(async () => {
    tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-lmerge-')))
    remote = path.join(tmp, 'remote.git')
    a = path.join(tmp, 'a')
    sh(tmp, 'init', '-q', '--bare', '-b', 'main', remote)
    sh(tmp, 'clone', '-q', remote, a)
    sh(a, 'config', 'user.email', 't@t.it')
    sh(a, 'config', 'user.name', 'Test')
    sh(a, 'checkout', '-q', '-b', 'main')
    await commitIn('base.txt', 'feat: base')
    sh(a, 'push', '-q', '-u', 'origin', 'main')
    sh(a, 'checkout', '-q', '-b', 'develop')
    sh(a, 'push', '-q', '-u', 'origin', 'develop')
    // develop esiste solo sul remoto, come dopo un clone
    sh(a, 'checkout', '-q', 'main')
    sh(a, 'branch', '-q', '-D', 'develop')
    store.repos.set('A', normalizeGitRepo({ id: 'A', name: 'a', path: a }))
  })
  afterAll(async () => fs.rm(tmp, { recursive: true, force: true }))

  it('unisce un ramo locale in un remoto, pubblica solo la destinazione e toglie il ramo', async () => {
    sh(a, 'checkout', '-q', '-b', 'feat/login')
    await commitIn('login.txt', 'feat: login')
    const p = await git.localMergePreviewRepo('A', 'feat/login', 'origin/develop')
    expect(p).toMatchObject({ target: 'develop', createTarget: true, count: 1, sourcePublished: false })
    const r = await git.localMergeRepo('A', { source: 'feat/login', target: 'origin/develop', ...opts })
    expect(r.ok).toBe(true)
    // il ramo di lavoro non è mai andato online e non esiste più in locale
    expect(sh(remote, 'branch', '--list', 'feat/login')).toBe('')
    expect(sh(a, 'branch', '--list', 'feat/login')).toBe('')
    expect(sh(remote, 'log', '-1', '--format=%s', 'develop')).toMatch(/Merge branch 'feat\/login'/)
    expect(sh(remote, 'show', 'develop:login.txt')).toBe('feat: login')
    expect(sh(a, 'branch', '--show-current')).toBe('develop')
  })

  it('torna al ramo di partenza, non pubblica se non richiesto e rifiuta il main senza conferma', async () => {
    sh(a, 'checkout', '-q', '-b', 'feat/menu')
    await commitIn('menu.txt', 'feat: menu')
    const before = sh(remote, 'rev-parse', 'develop')
    const r = await git.localMergeRepo('A', {
      source: 'feat/menu',
      target: 'develop',
      ...opts,
      mode: 'ff-only',
      push: false,
      deleteSource: false,
    })
    expect(r.ok).toBe(true)
    expect(sh(remote, 'rev-parse', 'develop')).toBe(before)
    expect(sh(a, 'rev-parse', 'develop')).toBe(sh(a, 'rev-parse', 'feat/menu'))
    expect(sh(a, 'branch', '--show-current')).toBe('feat/menu')

    const main = await git.localMergeRepo('A', { source: 'feat/menu', target: 'main', ...opts })
    expect(main).toMatchObject({ ok: false, reason: 'blocked' })
    expect(main.message).toMatch(/protetto/)
  })

  it('su conflitto si ferma sulla destinazione con il merge in corso', async () => {
    sh(a, 'checkout', '-q', 'develop')
    await fs.writeFile(path.join(a, 'base.txt'), 'develop\n')
    sh(a, 'commit', '-q', '-am', 'fix: develop')
    sh(a, 'checkout', '-q', '-b', 'feat/conflict', 'main')
    await fs.writeFile(path.join(a, 'base.txt'), 'conflict\n')
    sh(a, 'commit', '-q', '-am', 'fix: conflitto')
    const r = await git.localMergeRepo('A', { source: 'feat/conflict', target: 'develop', ...opts })
    expect(r).toMatchObject({ ok: false, reason: 'conflicts' })
    expect(sh(a, 'branch', '--show-current')).toBe('develop')
    await git.branchMergeAbort('A')
    const again = await git.localMergePreviewRepo('A', 'feat/conflict', 'develop')
    expect(again.blocked).toBeNull()
  })
})
