import { execFileSync } from 'node:child_process'
import { chmodSync, promises as fs, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { type GitRepo, hooksHash, normalizeGitRepo, normalizeHooks } from '@shared/git'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { setOutputSink } from '../src/main/services/git-hooks'

const store = vi.hoisted(() => ({ repos: new Map<string, unknown>() }))
vi.mock('../src/main/services/app-config', () => ({
  getStorage: () => ({
    listGitRepos: async () => [...store.repos.values()],
    saveGitRepo: async (r: GitRepo) => {
      store.repos.set(r.id, r)
      return r
    },
    removeGitRepo: async (id: string) => void store.repos.delete(id),
    readSettings: async () => ({
      git: { verifyConventional: true, commitLanguage: 'it', cloneDir: '' },
    }),
  }),
}))

import * as git from '../src/main/services/git'

let hasGit = true
try {
  execFileSync('git', ['--version'])
} catch {
  hasGit = false
}
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, stdio: 'pipe' }).toString()
const q = (p: string) => (process.platform === 'win32' ? `"${p}"` : `'${p}'`)
const run = { runId: 'r' }

// Git vero: sul runner Windows della CI processi lenti e file in parallelo superano i limiti predefiniti.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 })
describe.skipIf(!hasGit)('git: fetch, pull, push, rami e stash con un remoto vero', () => {
  let tmp = ''
  let remote = ''
  let a = ''
  let b = ''
  const setRepo = (id: string, over: Partial<GitRepo> = {}) => {
    const cur = store.repos.get(id) as GitRepo
    store.repos.set(id, normalizeGitRepo({ ...cur, ...over }))
  }
  const commitIn = async (cwd: string, file: string, text: string, msg: string) => {
    await fs.writeFile(path.join(cwd, file), text)
    sh(cwd, 'add', file)
    sh(cwd, 'commit', '-q', '-m', msg)
  }

  beforeAll(async () => {
    tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-sync-')))
    remote = path.join(tmp, 'remote.git')
    a = path.join(tmp, 'a')
    b = path.join(tmp, 'b')
    sh(tmp, 'init', '-q', '--bare', '-b', 'main', remote)
    sh(tmp, 'clone', '-q', remote, a)
    for (const d of [a]) {
      sh(d, 'config', 'user.email', 't@t.it')
      sh(d, 'config', 'user.name', 'Test')
      sh(d, 'checkout', '-q', '-b', 'main')
    }
    await commitIn(a, 'base.txt', 'base\n', 'feat: base')
    sh(a, 'push', '-q', '-u', 'origin', 'main')
    sh(tmp, 'clone', '-q', remote, b)
    sh(b, 'config', 'user.email', 'b@t.it')
    sh(b, 'config', 'user.name', 'Bi')
    store.repos.set('A', normalizeGitRepo({ id: 'A', name: 'a', path: a }))
    store.repos.set('B', normalizeGitRepo({ id: 'B', name: 'b', path: b }))
  })
  afterAll(async () => fs.rm(tmp, { recursive: true, force: true }))

  it('push: pubblica un ramo nuovo impostando l’upstream', async () => {
    sh(a, 'checkout', '-q', '-b', 'feature/x')
    expect((await git.status('A')).unpublished).toBe(0)
    await commitIn(a, 'x.txt', 'x\n', 'feat: x')
    // senza upstream si contano i commit che il remoto non ha
    expect((await git.status('A')).unpublished).toBe(1)
    const out = await git.pushRepo('A', {
      ...run,
      forceWithLease: false,
      skipHooks: false,
    })
    expect(out.ok).toBe(true)
    expect(sh(a, 'rev-parse', '--abbrev-ref', '@{u}').trim()).toBe('origin/feature/x')
    expect(sh(remote, 'branch', '--list', 'feature/x')).toContain('feature/x')
    expect((await git.status('A')).unpublished).toBeUndefined()
    const again = await git.pushRepo('A', {
      ...run,
      forceWithLease: false,
      skipHooks: false,
    })
    expect(again).toMatchObject({
      ok: true,
      message: expect.stringMatching(/già tutto/),
    })
  })

  it('push: sui rami scelti come bloccati non si invia, finché non si toglie il blocco', async () => {
    await commitIn(a, 'z.txt', 'z\n', 'feat: z')
    setRepo('A', { pushBlockedBranches: ['feature/x'] })
    const blocked = await git.pushRepo('A', {
      ...run,
      forceWithLease: false,
      skipHooks: false,
    })
    expect(blocked).toMatchObject({ ok: false, reason: 'protected' })
    expect(blocked.message).toContain('pull request')
    setRepo('A', { pushBlockedBranches: [] })
    expect(
      await git.pushRepo('A', {
        ...run,
        forceWithLease: false,
        skipHooks: false,
      }),
    ).toMatchObject({
      ok: true,
    })
  })

  it('push: un hook pre-push bloccante ferma l’invio, e si può saltare', async () => {
    await commitIn(a, 'y.txt', 'y\n', 'feat: y')
    const node = q(process.execPath)
    const hooks = normalizeHooks({
      prePush: [
        {
          label: 'Controllo',
          command: `${node} -e "console.log('no');process.exit(3)"`,
          blocking: true,
          timeoutSec: 30,
        },
      ],
    })
    setRepo('A', { hooks, hooksTrust: hooksHash(hooks) })
    const blocked = await git.pushRepo('A', {
      ...run,
      forceWithLease: false,
      skipHooks: false,
    })
    expect(blocked).toMatchObject({
      ok: false,
      reason: 'hook',
      stage: 'prePush',
    })
    expect(sh(remote, 'log', '--oneline', 'feature/x')).not.toContain('feat: y')
    setRepo('A', { hooksTrust: '' })
    const untrusted = await git.pushRepo('A', {
      ...run,
      forceWithLease: false,
      skipHooks: false,
    })
    expect(untrusted).toMatchObject({ ok: false, reason: 'untrusted' })
    const skipped = await git.pushRepo('A', {
      ...run,
      forceWithLease: false,
      skipHooks: true,
    })
    expect(skipped.ok).toBe(true)
    setRepo('A', { hooks: normalizeHooks({}), hooksTrust: '' })
  })

  it.skipIf(process.platform === 'win32')(
    'push: un hook pre-push di Git viene segnalato e mostrato',
    async () => {
      const hook = path.join(a, '.git', 'hooks', 'pre-push')
      const events: { hookId: string; text: string }[] = []
      try {
        writeFileSync(hook, '#!/bin/sh\necho controllo-nativo\nexit 1\n')
        chmodSync(hook, 0o755)
        setOutputSink((e) => events.push(e))
        // File con contenuto nuovo: con lo stesso testo di un commit precedente git non committerebbe nulla.
        await commitIn(a, 'nativo.txt', 'nativo\n', 'feat: nativo')
        const r = await git.pushRepo('A', {
          ...run,
          forceWithLease: false,
          skipHooks: false,
        })
        // Il commit di prova non resta per i test successivi.
        sh(a, 'reset', '-q', '--hard', 'HEAD~1')
        expect(r.ok).toBe(false)
        expect(r.hooks[0]?.output).toContain('controllo-nativo')
        expect(events.some((e) => e.hookId === 'native-pre-push')).toBe(true)
        expect(events.some((e) => e.hookId === 'sync' && e.text.includes('controllo-nativo'))).toBe(true)
      } finally {
        // Anche se il test fallisce, l'hook e il sink non devono restare per gli altri test.
        setOutputSink(null)
        rmSync(hook, { force: true })
      }
    },
  )

  it('push forzato: rifiutato su main, permesso con lease sugli altri rami', async () => {
    sh(a, 'checkout', '-q', 'main')
    const refused = await git.pushRepo('A', {
      ...run,
      forceWithLease: true,
      skipHooks: false,
    })
    expect(refused).toMatchObject({ ok: false, reason: 'protected' })
    sh(a, 'checkout', '-q', 'feature/x')
    sh(a, 'commit', '-q', '--amend', '-m', 'feat: y riscritto')
    const plain = await git.pushRepo('A', {
      ...run,
      forceWithLease: false,
      skipHooks: false,
    })
    expect(plain.ok).toBe(false)
    expect(plain).toMatchObject({ message: expect.stringMatching(/pull/) })
    const forced = await git.pushRepo('A', {
      ...run,
      forceWithLease: true,
      skipHooks: false,
    })
    expect(forced.ok).toBe(true)
    sh(a, 'checkout', '-q', 'main')
  })

  it('fetch e pull: avanzamento, divergenza e strategie', async () => {
    await commitIn(a, 'm1.txt', '1\n', 'feat: m1')
    sh(a, 'push', '-q')
    expect((await git.fetchRepo('B', 'r')).ok).toBe(true)
    const list = await git.branchList('B')
    expect(list.find((x) => x.name === 'main')).toMatchObject({
      behind: 1,
      ahead: 0,
      current: true,
    })
    expect(await git.pullRepo('B', { ...run, autostash: false })).toMatchObject({
      ok: true,
      message: 'Pull completato.',
    })
    expect(await git.pullRepo('B', { ...run, autostash: false })).toMatchObject({
      ok: true,
      message: 'Già aggiornato.',
    })

    await commitIn(a, 'm2.txt', '2\n', 'feat: m2')
    sh(a, 'push', '-q')
    await commitIn(b, 'b1.txt', 'b\n', 'feat: b1')
    const diverged = await git.pullRepo('B', { ...run, autostash: false })
    expect(diverged).toMatchObject({
      ok: false,
      reason: 'git',
      message: expect.stringMatching(/divergenti/),
    })
    setRepo('B', { pullStrategy: 'rebase' })
    expect((await git.pullRepo('B', { ...run, autostash: false })).ok).toBe(true)
    expect(sh(b, 'log', '--format=%s', '-3')).toMatch(/feat: b1\nfeat: m2/)
  })

  it('pull con modifiche locali: rifiuta, oppure accantona e riapplica', async () => {
    await commitIn(a, 'm3.txt', '3\n', 'feat: m3')
    sh(a, 'push', '-q')
    await fs.appendFile(path.join(b, 'base.txt'), 'locale\n')
    expect(await git.pullRepo('B', { ...run, autostash: false })).toMatchObject({
      ok: false,
      reason: 'dirty',
    })
    expect((await git.pullRepo('B', { ...run, autostash: true })).ok).toBe(true)
    expect(await fs.readFile(path.join(b, 'base.txt'), 'utf-8')).toContain('locale')
    sh(b, 'checkout', '-q', '--', 'base.txt')
  })

  it('pull senza upstream', async () => {
    sh(b, 'checkout', '-q', '-b', 'solo-locale')
    expect(await git.pullRepo('B', { ...run, autostash: false })).toMatchObject({
      ok: false,
      reason: 'no-upstream',
    })
    sh(b, 'checkout', '-q', 'main')
  })

  it('rami: crea, cambia, rinomina, elimina con le protezioni', async () => {
    await expect(git.branchCreate('B', { name: 'a b', from: '', switchTo: false })).rejects.toThrow(/spazi/)
    await git.branchCreate('B', {
      name: 'feat/uno',
      from: '',
      switchTo: false,
    })
    await expect(git.branchCreate('B', { name: 'feat/uno', from: '', switchTo: false })).rejects.toThrow(
      /già un ramo/,
    )
    const sw = await git.branchSwitch('B', {
      name: 'feat/uno',
      stash: false,
      reapply: false,
    })
    expect(sw.branch).toBe('feat/uno')
    await commitIn(b, 'u.txt', 'u\n', 'feat: u')
    await git.branchRename('B', 'feat/uno', 'feat/due')
    await git.branchSwitch('B', {
      name: 'main',
      stash: false,
      reapply: false,
    })
    const list = await git.branchList('B')
    expect(list.find((x) => x.name === 'feat/due')).toMatchObject({
      merged: false,
    })
    expect(list.find((x) => x.name === 'main')?.merged).toBe(true)
    await expect(git.branchDelete('B', 'feat/due', false)).rejects.toThrow(/non ancora integrati/)
    await git.branchDelete('B', 'feat/due', true)
    await expect(git.branchDelete('B', 'main', false)).rejects.toThrow(/ti trovi/)
    sh(b, 'checkout', '-q', '-b', 'altro')
    await expect(git.branchDelete('B', 'main', true)).rejects.toThrow(/non si eliminano/)
    sh(b, 'checkout', '-q', 'main')
    await git.branchDelete('B', 'altro', false)
  })

  it('rami remoti: cambio con tracciamento ed eliminazione sul remoto', async () => {
    await git.fetchRepo('B', 'r')
    const out = await git.branchSwitch('B', {
      name: 'origin/feature/x',
      stash: false,
      reapply: false,
    })
    expect(out.branch).toBe('feature/x')
    expect(sh(b, 'rev-parse', '--abbrev-ref', '@{u}').trim()).toBe('origin/feature/x')
    await git.branchSwitch('B', {
      name: 'main',
      stash: false,
      reapply: false,
    })
    await expect(git.branchDeleteRemote('B', 'origin', 'main', 'r')).rejects.toThrow(/non si eliminano/)
    await git.branchDeleteRemote('B', 'origin', 'feature/x', 'r')
    expect(sh(remote, 'branch', '--list', 'feature/x').trim()).toBe('')
  })

  it('cambio ramo con modifiche: accantona e riapplica, o lascia lo stash', async () => {
    sh(b, 'branch', 'prova')
    await fs.appendFile(path.join(b, 'base.txt'), 'wip\n')
    await fs.writeFile(path.join(b, 'nuovo.txt'), 'n\n')
    const kept = await git.branchSwitch('B', {
      name: 'prova',
      stash: true,
      reapply: false,
    })
    expect(kept).toMatchObject({ branch: 'prova', stashKept: true })
    expect(sh(b, 'status', '--porcelain').trim()).toBe('')
    expect((await git.stashListOf('B'))[0]?.message).toMatch(/cambio ramo/)
    await git.stashPopOf('B', 0)
    expect(sh(b, 'status', '--porcelain')).toContain('base.txt')
    const again = await git.branchSwitch('B', {
      name: 'main',
      stash: true,
      reapply: true,
    })
    expect(again).toMatchObject({ branch: 'main', stashKept: false })
    expect(sh(b, 'status', '--porcelain')).toContain('nuovo.txt')
    await git.stashSave('B', {
      message: 'ripulisco',
      includeUntracked: true,
      paths: [],
    })
    await git.stashDropOf('B', 0)
    expect(sh(b, 'status', '--porcelain').trim()).toBe('')
  })

  it('stash: salva, elenca, mostra, applica, rimuove e crea un ramo', async () => {
    await expect(git.stashSave('B', { message: '', includeUntracked: false, paths: [] })).rejects.toThrow(
      /Nessuna modifica/,
    )
    await fs.appendFile(path.join(b, 'base.txt'), 'uno\n')
    await fs.appendFile(path.join(b, 'm1.txt'), 'due\n')
    await expect(
      git.stashSave('B', {
        message: 'x',
        includeUntracked: false,
        paths: ['../fuori'],
      }),
    ).rejects.toThrow(/Percorso non valido/)
    await git.stashSave('B', {
      message: 'solo base',
      includeUntracked: false,
      paths: ['base.txt'],
    })
    expect(sh(b, 'status', '--porcelain')).not.toContain('base.txt')
    expect(sh(b, 'status', '--porcelain')).toContain('m1.txt')
    const list = await git.stashListOf('B')
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({
      index: 0,
      message: 'solo base',
      branch: 'main',
    })
    const shown = await git.stashShowOf('B', 0)
    expect(shown.patch).toContain('+uno')
    const applied = await git.stashApplyOf('B', 0)
    expect(applied.conflicts).toBe(false)
    expect(await git.stashListOf('B')).toHaveLength(1)
    sh(b, 'checkout', '-q', '--', 'base.txt')
    await git.stashBranchOf('B', 0, 'da-stash')
    expect(sh(b, 'rev-parse', '--abbrev-ref', 'HEAD').trim()).toBe('da-stash')
    expect(await git.stashListOf('B')).toHaveLength(0)
    await expect(git.stashDropOf('B', 7)).rejects.toThrow()
    await expect(git.stashDropOf('B', -1)).rejects.toThrow(/non valido/)
    sh(b, 'checkout', '-q', '-f', 'main')
  })

  it('pop con conflitto: lo stash resta salvo e lo dice', async () => {
    await fs.writeFile(path.join(b, 'base.txt'), 'versione stash\n')
    await git.stashSave('B', {
      message: 'conflitto',
      includeUntracked: false,
      paths: [],
    })
    await commitIn(b, 'base.txt', 'versione commit\n', 'feat: cambia base')
    const out = await git.stashPopOf('B', 0)
    expect(out.conflicts).toBe(true)
    expect(await git.stashListOf('B')).toHaveLength(1)
  })
  describe('merge locale', () => {
    const rev = (cwd: string, ref: string) => sh(cwd, 'rev-parse', ref).trim()
    let c = ''
    beforeAll(async () => {
      c = path.join(tmp, 'c')
      sh(tmp, 'clone', '-q', remote, c)
      sh(c, 'config', 'user.email', 'c@t.it')
      sh(c, 'config', 'user.name', 'Ci')
      store.repos.set('C', normalizeGitRepo({ id: 'C', name: 'c', path: c }))
    })

    it('anteprima e merge --ff-only: avanza il ramo corrente', async () => {
      sh(c, 'checkout', '-q', '-b', 'ff-base', 'main')
      sh(c, 'checkout', '-q', '-b', 'ff-src', 'ff-base')
      await commitIn(c, 'ff1.txt', '1\n', 'feat: ff uno')
      await commitIn(c, 'ff2.txt', '2\n', 'feat: ff due')
      sh(c, 'checkout', '-q', 'ff-base')
      const p = await git.branchMergePreview('C', 'ff-src')
      expect(p).toMatchObject({
        target: 'ff-base',
        source: 'ff-src',
        count: 2,
        fastForward: true,
        upToDate: false,
        blocked: null,
      })
      expect(p.commits.map((x) => x.subject)).toEqual(['feat: ff due', 'feat: ff uno'])
      const r = await git.branchMerge('C', {
        source: 'ff-src',
        mode: 'ff-only',
      })
      expect(r).toMatchObject({ ok: true, fastForward: true })
      expect(rev(c, 'ff-base')).toBe(rev(c, 'ff-src'))
      expect(sh(c, 'log', '-1', '--format=%P', 'ff-base').trim().split(' ')).toHaveLength(1)
      const again = await git.branchMerge('C', {
        source: 'ff-src',
        mode: 'ff-only',
      })
      expect(again).toMatchObject({ ok: false, reason: 'up-to-date' })
    })

    it('rami divergenti: --ff-only è rifiutato, --no-ff crea il commit di merge', async () => {
      sh(c, 'checkout', '-q', '-b', 'dv-base', 'main')
      sh(c, 'checkout', '-q', '-b', 'dv-src', 'dv-base')
      await commitIn(c, 'dv-src.txt', 's\n', 'feat: sorgente')
      sh(c, 'checkout', '-q', 'dv-base')
      await commitIn(c, 'dv-base.txt', 'b\n', 'feat: base')
      const before = rev(c, 'dv-base')
      expect((await git.branchMergePreview('C', 'dv-src')).fastForward).toBe(false)
      const refused = await git.branchMerge('C', {
        source: 'dv-src',
        mode: 'ff-only',
      })
      expect(refused).toMatchObject({ ok: false, reason: 'diverged' })
      expect(rev(c, 'dv-base')).toBe(before)
      const merged = await git.branchMerge('C', {
        source: 'dv-src',
        mode: 'no-ff',
      })
      expect(merged).toMatchObject({ ok: true, fastForward: false })
      expect(sh(c, 'log', '-1', '--format=%P', 'dv-base').trim().split(' ')).toHaveLength(2)
    })

    it('rifiuta con modifiche non committate, su se stesso e su un ramo inesistente', async () => {
      sh(c, 'checkout', '-q', '-b', 'chk-base', 'main')
      sh(c, 'checkout', '-q', '-b', 'chk-src', 'chk-base')
      await commitIn(c, 'chk.txt', 'x\n', 'feat: chk')
      sh(c, 'checkout', '-q', 'chk-base')
      await fs.writeFile(path.join(c, 'base.txt'), 'sporco\n')
      const dirty = await git.branchMerge('C', {
        source: 'chk-src',
        mode: 'ff-only',
      })
      expect(dirty).toMatchObject({ ok: false, reason: 'dirty' })
      sh(c, 'checkout', '-q', '--', 'base.txt')
      await expect(git.branchMergePreview('C', 'chk-base')).rejects.toThrow(/con se stesso/)
      await expect(git.branchMergePreview('C', 'non-esiste')).rejects.toThrow(/non esiste/)
      await expect(git.branchMergePreview('C', '--evil')).rejects.toThrow(/non valido/)
      await expect(git.branchMergeAbort('C')).rejects.toThrow(/nessun merge/)
    })

    it('non si unisce dentro main (né master o il predefinito)', async () => {
      sh(c, 'checkout', '-q', 'main')
      await expect(git.branchMergePreview('C', 'ff-src')).rejects.toThrow(/pull request/)
      await expect(git.branchMerge('C', { source: 'ff-src', mode: 'no-ff' })).rejects.toThrow(/pull request/)
      expect(rev(c, 'main')).not.toBe(rev(c, 'ff-src'))
    })

    it('su conflitto il merge resta in corso e si può annullare', async () => {
      sh(c, 'checkout', '-q', '-b', 'cf-base', 'main')
      sh(c, 'checkout', '-q', '-b', 'cf-src', 'cf-base')
      await commitIn(c, 'cf.txt', 'sorgente\n', 'feat: cf sorgente')
      sh(c, 'checkout', '-q', 'cf-base')
      await commitIn(c, 'cf.txt', 'base\n', 'feat: cf base')
      const r = await git.branchMerge('C', {
        source: 'cf-src',
        mode: 'no-ff',
      })
      expect(r).toMatchObject({ ok: false, reason: 'conflicts' })
      expect((await git.branchMergePreview('C', 'cf-src')).blocked).toMatch(/merge in corso/)
      await git.branchMergeAbort('C')
      expect(sh(c, 'status', '--porcelain').trim()).toBe('')
    })
  })
})
