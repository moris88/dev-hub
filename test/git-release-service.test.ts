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
}))
vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir() }, shell: { openPath: async () => '' } }))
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

import * as rel from '../src/main/services/git-release'

let hasGit = true
try {
  execFileSync('git', ['--version'])
} catch {
  hasGit = false
}
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, stdio: 'pipe' }).toString()

vi.setConfig({ testTimeout: 40_000, hookTimeout: 60_000 })
describe.skipIf(!hasGit)('tag e release su repo vere', () => {
  let tmp = ''
  let n = 0
  beforeAll(async () => {
    tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-release-')))
  })
  afterAll(async () => {
    await fs.rm(tmp, { recursive: true, force: true })
  })
  beforeEach(() => {
    store.prompts.length = 0
    store.answers.length = 0
  })

  /** main pubblicato su un remoto bare, con il tag v1.0.0 e tre commit successivi. */
  async function makeRepo(
    extra: Partial<GitRepo> = {},
    subjects = ['feat: aggiunge il form', 'fix: corregge il login (#7)', 'chore: aggiorna le dipendenze'],
  ) {
    const bare = path.join(tmp, `o${++n}.git`)
    const root = path.join(tmp, `r${n}`)
    sh(tmp, 'init', '-q', '--bare', '-b', 'main', bare)
    await fs.mkdir(root)
    sh(root, 'init', '-q', '-b', 'main')
    sh(root, 'config', 'user.email', 't@t.it')
    sh(root, 'config', 'user.name', 'Test')
    sh(root, 'remote', 'add', 'origin', bare)
    await fs.writeFile(path.join(root, 'package.json'), '{\n  "name": "x",\n  "version": "1.0.0"\n}\n')
    sh(root, 'add', '.')
    sh(root, 'commit', '-q', '-m', 'chore: base')
    sh(root, 'tag', '-a', 'v1.0.0', '-m', 'Prima versione')
    const hashes: string[] = []
    for (const [i, s] of subjects.entries()) {
      await fs.writeFile(path.join(root, `f${i}.txt`), `${i}\n`)
      sh(root, 'add', '.')
      sh(root, 'commit', '-q', '-m', s)
      hashes.push(sh(root, 'rev-parse', 'HEAD').trim())
    }
    sh(root, 'push', '-q', '-u', 'origin', 'main', 'v1.0.0')
    const id = `r${n}`
    store.repos.set(id, normalizeGitRepo({ id, name: id, path: root, ...extra }))
    return { id, root, bare, hashes }
  }

  it('elenca i tag con tipo, commit e, su richiesta, se sono pubblicati', async () => {
    const { id, root } = await makeRepo()
    sh(root, 'tag', 'leggero')
    const local = await rel.tagList(id, false)
    expect(local.map((t) => [t.name, t.kind, t.pushed])).toEqual(
      expect.arrayContaining([
        ['v1.0.0', 'annotated', null],
        ['leggero', 'lightweight', null],
      ]),
    )
    expect(local.find((t) => t.name === 'v1.0.0')).toMatchObject({
      subject: 'Prima versione',
      shortCommit: expect.stringMatching(/^[0-9a-f]{7}$/),
    })
    const remote = await rel.tagList(id, true)
    expect(remote.find((t) => t.name === 'v1.0.0')?.pushed).toBe(true)
    expect(remote.find((t) => t.name === 'leggero')?.pushed).toBe(false)
  })

  it('crea un tag annotato su HEAD o su un commit, avvisa e non sovrascrive mai', async () => {
    const { id, root, hashes } = await makeRepo()
    const r = await rel.tagCreate(id, {
      name: 'v1.1.0',
      commit: 'HEAD',
      message: 'v1.1.0 — Novità\n\nCo-Authored-By: Claude <noreply@anthropic.com>',
    })
    expect(r.tag).toMatchObject({ name: 'v1.1.0', kind: 'annotated', commit: hashes[2] })
    expect(sh(root, 'tag', '-l', '--format=%(contents)', 'v1.1.0').trim()).toBe('v1.1.0 — Novità')
    const old = await rel.tagCreate(id, { name: 'v1.0.5', commit: hashes[0], message: 'Intermedia' })
    expect(old.tag.commit).toBe(hashes[0])
    await expect(rel.tagCreate(id, { name: 'v1.1.0', commit: 'HEAD', message: 'x' })).rejects.toThrow(
      /esiste già/,
    )
    for (const bad of ['', 'a b', '-x', 'a..b'])
      await expect(rel.tagCreate(id, { name: bad, commit: 'HEAD', message: 'x' })).rejects.toThrow()
    await expect(rel.tagCreate(id, { name: 'v2', commit: 'HEAD', message: '  ' })).rejects.toThrow(
      /messaggio/,
    )
    await expect(rel.tagCreate(id, { name: 'v2', commit: 'ramo', message: 'x' })).rejects.toThrow(
      /Commit non valido/,
    )
    await expect(rel.tagCreate(id, { name: 'v2', commit: 'f'.repeat(40), message: 'x' })).rejects.toThrow(
      /non esiste/,
    )
    // avvisi: albero sporco e commit non pubblicato
    await fs.writeFile(path.join(root, 'base.txt'), 'x\n')
    sh(root, 'add', '.')
    sh(root, 'commit', '-q', '-m', 'feat: locale')
    await fs.writeFile(path.join(root, 'package.json'), '{}\n')
    const warned = await rel.tagCreate(id, { name: 'v1.2.0', commit: 'HEAD', message: 'm' })
    expect(warned.warnings.join(' ')).toMatch(/non committate/)
    expect(warned.warnings.join(' ')).toMatch(/non è ancora su nessun ramo remoto/)
  })

  it('pubblica ed elimina i tag, in locale e sul remoto', async () => {
    const { id, root, bare } = await makeRepo()
    await rel.tagCreate(id, { name: 'v1.1.0', commit: 'HEAD', message: 'm' })
    expect(await rel.tagPush(id, 'v1.1.0')).toMatch(/pubblicato/)
    expect(sh(bare, 'tag', '-l')).toContain('v1.1.0')
    await rel.tagDelete(id, 'v1.1.0', false)
    expect(sh(root, 'tag', '-l')).not.toContain('v1.1.0')
    expect(sh(bare, 'tag', '-l')).toContain('v1.1.0')
    await rel.tagDelete(id, 'v1.1.0', true)
    expect(sh(bare, 'tag', '-l')).not.toContain('v1.1.0')
    await expect(rel.tagDelete(id, 'non-esiste', false)).rejects.toThrow(/non esiste/)
    await expect(rel.tagPush(id, 'non-esiste')).rejects.toThrow(/non esiste/)
    sh(root, 'tag', 'a1')
    sh(root, 'tag', 'a2')
    await rel.tagPush(id, null)
    expect(sh(bare, 'tag', '-l')).toMatch(/a1[\s\S]*a2/)
  })

  it('il contesto dà ultimo tag, commit nuovi, versione suggerita e controlli', async () => {
    const { id, root, hashes } = await makeRepo()
    const ctx = await rel.releaseContext(id)
    expect(ctx).toMatchObject({ branch: 'main', lastTag: 'v1.0.0', prefix: 'v', truncated: false })
    expect(ctx.commits.map((c) => c.hash)).toEqual(hashes)
    expect(ctx.suggestion).toMatchObject({ version: 'v1.1.0', bump: 'minor', conventional: true })
    expect(ctx.checks.every((c) => c.ok)).toBe(true)
    await fs.writeFile(path.join(root, 'package.json'), '{}\n')
    sh(root, 'checkout', '-q', '-b', 'feature/x')
    const off = await rel.releaseContext(id)
    expect(off.checks.find((c) => c.id === 'clean')?.ok).toBe(false)
    expect(off.checks.find((c) => c.id === 'branch')?.ok).toBe(false)
    expect(off.checks.find((c) => c.id === 'upstream')?.ok).toBe(false)
  })

  it('senza tag di versione si parte da 0.1.0', async () => {
    const { id, root } = await makeRepo()
    sh(root, 'tag', '-d', 'v1.0.0')
    expect((await rel.releaseContext(id)).suggestion).toMatchObject({ version: 'v0.1.0', bump: null })
  })

  it('le note usano commit e diff solo dove il messaggio non basta, e scartano le voci inventate', async () => {
    const { id, hashes } = await makeRepo({}, ['feat: aggiunge il form', 'sistemato il login (#7)'])
    const preview = await rel.releaseAiPreview(id, [])
    expect(preview).toMatchObject({ commits: 2, withDiff: 1 })
    expect(preview.included.map((f) => f.path)).toEqual(['f1.txt'])
    expect(store.prompts).toHaveLength(0)
    store.answers.push({
      title: 'Più semplice',
      summary: 'Il form è nuovo e il login funziona.',
      sections: [
        { key: 'feature', items: [{ text: 'Nuovo form', commits: [hashes[0]?.slice(0, 10)] }] },
        {
          key: 'fix',
          items: [
            { text: 'Il login non si blocca più', commits: [hashes[1]?.slice(0, 10)], pr: 7 },
            { text: 'Inventata', commits: ['abcdef1234'] },
          ],
        },
      ],
      breaking: [],
    })
    const notes = await rel.releaseNotes(id, { version: 'v1.1.0', excludePaths: [] })
    expect(store.prompts[0]).toContain('sistemato il login')
    expect(store.prompts[0]).toContain('```diff')
    expect(store.prompts[0].match(/```diff/g)).toHaveLength(1)
    expect(notes.sections.map((s) => [s.key, s.items.length])).toEqual([
      ['feature', 1],
      ['fix', 1],
    ])
    expect(notes.warnings.join()).toMatch(/1 voce scartata/)
    expect(notes.message).toBe('v1.1.0 — Più semplice\n\nIl form è nuovo e il login funziona.')
  })

  it('l’AI non parte con segreti non esclusi, repo bloccate o senza commit nuovi', async () => {
    const { id, root } = await makeRepo({}, ['aggiornato'])
    await fs.writeFile(path.join(root, 'k.ts'), "export const key = 'AKIAABCDEFGHIJKLMNOP'\n")
    sh(root, 'add', '.')
    sh(root, 'commit', '-q', '-m', 'senza tipo')
    expect((await rel.releaseAiPreview(id, [])).secrets).toHaveLength(1)
    await expect(rel.releaseNotes(id, { version: 'v1.1.0', excludePaths: [] })).rejects.toThrow(
      /segreti in: k\.ts/,
    )
    await expect(rel.releaseNotes(id, { version: '--x', excludePaths: [] })).rejects.toThrow()
    store.repos.set(id, normalizeGitRepo({ ...(store.repos.get(id) as GitRepo), aiBlocked: true }))
    await expect(rel.releaseAiPreview(id, [])).rejects.toThrow(/Non inviare all’AI/)
    expect(store.prompts).toHaveLength(0)
    const empty = await makeRepo({}, [])
    await expect(rel.releaseNotes(empty.id, { version: 'v1.0.1', excludePaths: [] })).rejects.toThrow(
      /Non ci sono commit nuovi/,
    )
  })

  it('rilascio a passi: changelog e package.json → tag → push', async () => {
    const { id, root, bare } = await makeRepo()
    const entry = '## [1.1.0] - 2026-12-04\n\n### Nuove funzioni\n\n- Nuovo form\n'
    const info = await rel.releaseChangelogInfo(id, 'v1.1.0')
    expect(info).toMatchObject({ exists: false, duplicate: false })
    const step = (s: string, extra: Record<string, unknown> = {}) =>
      rel.releaseStep(id, {
        step: s,
        version: 'v1.1.0',
        message: 'v1.1.0 — Novità',
        changelogEntry: entry,
        updatePackageJson: true,
        ...extra,
      })
    await expect(step('push')).rejects.toThrow(/non esiste ancora/)
    const c = await step('changelog')
    expect(c.commit).toBe(sh(root, 'rev-parse', 'HEAD').trim())
    expect(sh(root, 'log', '-1', '--format=%s')).toContain('chore(release): v1.1.0')
    expect(await fs.readFile(path.join(root, 'CHANGELOG.md'), 'utf-8')).toContain('## [1.1.0] - 2026-12-04')
    expect(await fs.readFile(path.join(root, 'package.json'), 'utf-8')).toContain('"version": "1.1.0"')
    expect((await rel.releaseChangelogInfo(id, 'v1.1.0')).duplicate).toBe(true)
    await expect(step('changelog')).rejects.toThrow(/già una voce/)
    const t = await step('tag')
    expect(t.message).toMatch(/Tag «v1\.1\.0» creato/)
    await expect(step('tag')).rejects.toThrow(/esiste già/)
    const p = await step('push')
    expect(p.message).toMatch(/pubblicati/)
    expect(sh(bare, 'tag', '-l')).toContain('v1.1.0')
    expect(sh(bare, 'log', '-1', '--format=%s', 'main')).toContain('chore(release)')
    expect(sh(root, 'status', '--porcelain').trim()).toBe('')
  })

  it('il passo del changelog rifiuta alberi sporchi e package.json senza version; i passi non validi falliscono', async () => {
    const { id, root } = await makeRepo()
    const base = {
      version: 'v1.1.0',
      message: 'm',
      changelogEntry: '## [1.1.0] - x\n',
      updatePackageJson: false,
    }
    await fs.writeFile(path.join(root, 'package.json'), '{\n  "name": "x"\n}\n')
    await expect(rel.releaseStep(id, { ...base, step: 'changelog' })).rejects.toThrow(/non committate/)
    sh(root, 'checkout', '--', 'package.json')
    await fs.writeFile(path.join(root, 'package.json'), '{}\n')
    sh(root, 'add', '.')
    sh(root, 'commit', '-q', '-m', 'chore: senza version')
    await expect(
      rel.releaseStep(id, { ...base, step: 'changelog', updatePackageJson: true }),
    ).rejects.toThrow(/campo «version»/)
    await expect(
      rel.releaseStep(id, { ...base, step: 'changelog', changelogEntry: '', updatePackageJson: false }),
    ).rejects.toThrow(/niente da scrivere/)
    await expect(rel.releaseStep(id, { ...base, step: 'boh' })).rejects.toThrow(/Passo non valido/)
    await expect(rel.releaseStep(id, { ...base, step: 'tag', version: '--evil x' })).rejects.toThrow()
  })
})
