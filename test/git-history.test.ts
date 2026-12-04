import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { type GitRepo, normalizeGitRepo } from '@shared/git'
import { layoutGraph } from '@shared/git-graph'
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
    readSettings: async () => ({ git: { verifyConventional: true, commitLanguage: 'it', cloneDir: '' } }),
  }),
}))

import * as git from '../src/main/services/git'

let hasGit = true
try {
  execFileSync('git', ['--version'])
} catch {
  hasGit = false
}
const sh = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, stdio: 'pipe' }).toString().trim()

// Git vero: sul runner Windows della CI processi lenti e file in parallelo superano i limiti predefiniti.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 })
describe.skipIf(!hasGit)('cronologia a grafo e azioni sui commit', () => {
  let tmp = ''
  let root = ''
  const commit = async (file: string, text: string, msg: string) => {
    await fs.writeFile(path.join(root, file), text)
    sh(root, 'add', file)
    sh(root, 'commit', '-q', '-m', msg)
    return sh(root, 'rev-parse', 'HEAD')
  }

  beforeAll(async () => {
    tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-hist-')))
    root = path.join(tmp, 'repo')
    await fs.mkdir(root)
    sh(root, 'init', '-q', '-b', 'main')
    sh(root, 'config', 'user.email', 't@t.it')
    sh(root, 'config', 'user.name', 'Test')
    // Ignora core.autocrlf globale (attivo anche sul runner Windows): riscriverebbe i fine riga.
    sh(root, 'config', 'core.autocrlf', 'false')
    store.repos.set('R', normalizeGitRepo({ id: 'R', name: 'repo', path: root }))
  })
  afterAll(async () => fs.rm(tmp, { recursive: true, force: true }))

  it('il log in ordine topologico alimenta il grafo con rami e merge', async () => {
    await commit('a.txt', 'a\n', 'feat: a')
    sh(root, 'checkout', '-q', '-b', 'feature')
    await commit('f.txt', 'f\n', 'feat: f')
    sh(root, 'checkout', '-q', 'main')
    await commit('m.txt', 'm\n', 'feat: m')
    sh(root, 'merge', '-q', '--no-ff', '-m', 'Merge feature', 'feature')
    const page = await git.log('R', { limit: 50, skip: 0, ref: 'all', topo: true })
    expect(page.commits).toHaveLength(4)
    const graph = layoutGraph(page.commits)
    expect(graph.width).toBe(2)
    expect(graph.rows[0]?.merge).toBe(true)
    // ogni commit compare dopo i suoi figli
    const pos = new Map(page.commits.map((c, i) => [c.hash, i]))
    for (const c of page.commits)
      for (const p of c.parents) expect(pos.get(p) ?? 99).toBeGreaterThan(pos.get(c.hash) as number)
  })

  it('cherry-pick applica un commit di un altro ramo', async () => {
    sh(root, 'checkout', '-q', '-b', 'altro', 'HEAD~2')
    const h = await commit('c.txt', 'c\n', 'feat: c')
    sh(root, 'checkout', '-q', 'main')
    const out = await git.cherryPick('R', h)
    expect(out).toMatchObject({ conflicts: false })
    expect(await fs.readFile(path.join(root, 'c.txt'), 'utf-8')).toBe('c\n')
    expect(sh(root, 'log', '-1', '--format=%s')).toBe('feat: c')
  })

  it('revert crea un commit che annulla', async () => {
    const head = sh(root, 'rev-parse', 'HEAD')
    const out = await git.revertCommit('R', head)
    expect(out.conflicts).toBe(false)
    expect(sh(root, 'log', '-1', '--format=%s')).toMatch(/^Revert "feat: c"/)
    await expect(fs.stat(path.join(root, 'c.txt'))).rejects.toThrow()
  })

  it('rifiuta merge e hash non validi', async () => {
    const merge = sh(root, 'log', '--merges', '-1', '--format=%H')
    await expect(git.cherryPick('R', merge)).rejects.toThrow(/commit di merge/)
    await expect(git.revertCommit('R', merge)).rejects.toThrow(/commit di merge/)
    await expect(git.cherryPick('R', '--abort')).rejects.toThrow(/non valido/)
    await expect(git.revertCommit('R', 'zzz')).rejects.toThrow(/non valido/)
  })

  it('conflitto: lo dice e lascia l’operazione in corso', async () => {
    sh(root, 'checkout', '-q', '-b', 'x1', 'main')
    await commit('conf.txt', 'uno\n', 'feat: conf uno')
    sh(root, 'checkout', '-q', '-b', 'x2', 'main')
    const h2 = await commit('conf.txt', 'due\n', 'feat: conf due')
    sh(root, 'checkout', '-q', 'x1')
    const out = await git.cherryPick('R', h2)
    expect(out.conflicts).toBe(true)
    expect(out.message).toMatch(/--abort/)
    const status = await git.status('R')
    expect(status.operation).toBe('cherry-pick')
    sh(root, 'cherry-pick', '--abort')
  })
})
