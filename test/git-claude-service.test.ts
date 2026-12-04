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

import * as cl from '../src/main/services/git-claude'

let hasGit = true
try {
  execFileSync('git', ['--version'])
} catch {
  hasGit = false
}
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, stdio: 'pipe' }).toString()

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 })
describe.skipIf(!hasGit)('scheda Claude su repo vere', () => {
  let tmp = ''
  let n = 0
  beforeAll(async () => {
    tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-claude-')))
  })
  afterAll(async () => {
    await fs.rm(tmp, { recursive: true, force: true })
  })
  beforeEach(() => {
    store.prompts.length = 0
    store.answers.length = 0
  })

  async function makeRepo(extra: Partial<GitRepo> = {}, files: Record<string, string> = {}) {
    const root = path.join(tmp, `r${++n}`)
    await fs.mkdir(root)
    sh(root, 'init', '-q', '-b', 'main')
    // ignora l'excludesFile globale della macchina: il test non deve dipenderne
    sh(root, 'config', 'core.excludesFile', path.join(tmp, 'nessun-ignore'))
    const all = {
      'package.json': JSON.stringify({
        name: 'x',
        scripts: { test: 'vitest' },
        dependencies: { react: '^19' },
      }),
      'README.md': '# X\nUna app.\n',
      'src/a.ts': 'export {}\n',
      '.env': 'TOKEN=abc\n',
      ...files,
    }
    for (const [rel, content] of Object.entries(all)) {
      await fs.mkdir(path.dirname(path.join(root, rel)), { recursive: true })
      await fs.writeFile(path.join(root, rel), content)
    }
    const id = `r${n}`
    store.repos.set(id, normalizeGitRepo({ id, name: id, path: root, ...extra }))
    return { id, root }
  }

  it('salva, rilegge ed elenca i file; il modello compare finché il file non esiste', async () => {
    const { id, root } = await makeRepo()
    const before = await cl.claudeRead(id, 'skill', 'revisione')
    expect(before).toMatchObject({ exists: false, template: true, path: '.claude/skills/revisione/SKILL.md' })
    const content = '---\nname: revisione\ndescription: Rivede il codice.\n---\nPassi.\n'
    await cl.claudeSave(id, { kind: 'skill', name: 'revisione', content })
    expect(await fs.readFile(path.join(root, '.claude/skills/revisione/SKILL.md'), 'utf-8')).toBe(content)
    expect(await cl.claudeRead(id, 'skill', 'revisione')).toMatchObject({ exists: true, content })
    await cl.claudeSave(id, { kind: 'claude-md', name: '', content: '# P\n' })
    const list = await cl.claudeList(id)
    expect(list.find((f) => f.kind === 'skill')).toMatchObject({ name: 'revisione', exists: true })
    expect(list.find((f) => f.kind === 'claude-md')?.exists).toBe(true)
    expect(list.find((f) => f.kind === 'plan')?.exists).toBe(false)
  })

  it('rifiuta contenuti non validi e nomi pericolosi, senza scrivere nulla', async () => {
    const { id, root } = await makeRepo()
    await expect(cl.claudeSave(id, { kind: 'settings', name: '', content: '{ "a": 1, }' })).rejects.toThrow(
      /JSON non valido/,
    )
    await expect(
      cl.claudeSave(id, { kind: 'skill', name: '../fuori', content: '---\ndescription: d\n---\nx' }),
    ).rejects.toThrow()
    await expect(cl.claudeRead(id, 'nope', '')).rejects.toThrow(/Tipo/)
    await expect(fs.stat(path.join(root, '.claude'))).rejects.toThrow()
  })

  it('non scrive attraverso un link simbolico', async () => {
    if (process.platform === 'win32') return
    const { id, root } = await makeRepo()
    const outside = path.join(tmp, `esterno${n}`)
    await fs.mkdir(outside)
    await fs.symlink(outside, path.join(root, '.claude'))
    await expect(cl.claudeSave(id, { kind: 'claude-md', name: '', content: '# ok\n' })).resolves.toBeTruthy()
    await expect(cl.claudeSave(id, { kind: 'settings', name: '', content: '{}' })).rejects.toThrow(
      /cartella normale/,
    )
    expect(await fs.readdir(outside)).toEqual([])
    await fs.rm(path.join(root, 'CLAUDE.md'))
    await fs.symlink(path.join(outside, 'x.md'), path.join(root, 'CLAUDE.md'))
    await expect(cl.claudeSave(id, { kind: 'claude-md', name: '', content: '# no\n' })).rejects.toThrow(
      /link/,
    )
  })

  it('avvisa se settings.local.json non è ignorato da git', async () => {
    const { id } = await makeRepo()
    const r = await cl.claudeSave(id, { kind: 'settings-local', name: '', content: '{}' })
    expect(r.warning).toMatch(/gitignore/)
    const { id: id2 } = await makeRepo({}, { '.gitignore': '.claude/settings.local.json\n' })
    expect((await cl.claudeSave(id2, { kind: 'settings-local', name: '', content: '{}' })).warning).toBe('')
  })

  it('il contesto esclude .env e file con segreti, e riduce package.json', async () => {
    const { id } = await makeRepo(
      {},
      { 'CLAUDE.md': 'chiave: sk-abcdefghijklmnopqrstuvwxyz0123\n', 'src/b.ts': 'x' },
    )
    const p = await cl.claudeContextPreview(id)
    expect(p.files.map((f) => f.path).sort()).toEqual(['README.md', 'package.json'])
    expect(p.excluded.map((e) => e.path)).toEqual(expect.arrayContaining(['.env', 'CLAUDE.md']))
    store.answers.push({ content: '# Nuovo\n', notes: '' })
    await cl.claudeGenerate(id, { kind: 'todo', name: '', request: 'elenca' })
    const prompt = store.prompts[0] ?? ''
    expect(prompt).toContain('vitest')
    expect(prompt).not.toContain('abcdefghijklmnopqrstuvwxyz0123')
    expect(prompt).not.toContain('TOKEN=abc')
    expect(prompt).not.toContain('^19')
  })

  it('una repo «Non inviare all’AI» non manda nulla', async () => {
    const { id } = await makeRepo({ aiBlocked: true })
    await expect(cl.claudeContextPreview(id)).rejects.toThrow(/Non inviare/)
    await expect(cl.claudeGenerate(id, { kind: 'plan', name: '', request: '' })).rejects.toThrow(
      /Non inviare/,
    )
    await expect(
      cl.claudePlanStep(id, { kind: 'plan', requirements: 'x', qa: [], round: 1 }),
    ).rejects.toThrow(/Non inviare/)
    expect(store.prompts).toHaveLength(0)
  })

  it('generate: migliora il file esistente e segnala i problemi di forma', async () => {
    const { id } = await makeRepo()
    await cl.claudeSave(id, { kind: 'claude-md', name: '', content: '# Vecchio\n' })
    store.answers.push({ content: '```\n# Nuovo\n```', notes: 'verifica i comandi' })
    const out = await cl.claudeGenerate(id, { kind: 'claude-md', name: '', request: 'aggiorna' })
    expect(out).toEqual({ content: '# Nuovo\n', notes: 'verifica i comandi', problem: null })
    expect(store.prompts[0]).toContain('# Vecchio')
    store.answers.push({ content: '{ "a": 1, }', notes: '' })
    const bad = await cl.claudeGenerate(id, { kind: 'settings', name: '', request: '' })
    expect(bad.problem).toMatch(/JSON non valido/)
    store.answers.push({ content: '', notes: '' })
    await expect(cl.claudeGenerate(id, { kind: 'plan', name: '', request: '' })).rejects.toThrow(
      /non ha restituito/,
    )
  })

  it('pianificazione: domande, poi il documento; all’ultimo giro non chiede più', async () => {
    const { id } = await makeRepo()
    store.answers.push({ questions: ['Quale database?', 'Serve il login?'], document: '', notes: '' })
    const s1 = await cl.claudePlanStep(id, { kind: 'plan', requirements: 'Una app', qa: [], round: 1 })
    expect(s1).toEqual({ kind: 'questions', questions: ['Quale database?', 'Serve il login?'] })
    store.answers.push({ questions: [], document: '# Piano\n\n1. Fase', notes: 'ipotesi: SQLite' })
    const s2 = await cl.claudePlanStep(id, {
      kind: 'plan',
      requirements: 'Una app',
      qa: [{ question: 'Quale database?', answer: 'SQLite' }],
      round: 2,
    })
    expect(s2).toMatchObject({ kind: 'document', content: '# Piano\n\n1. Fase\n' })
    expect(store.prompts[1]).toContain('SQLite')
    store.answers.push({ questions: ['Ancora?'], document: '', notes: '' })
    await expect(
      cl.claudePlanStep(id, { kind: 'plan', requirements: 'x', qa: [], round: 99 }),
    ).rejects.toThrow()
    await expect(
      cl.claudePlanStep(id, { kind: 'skill', requirements: 'x', qa: [], round: 1 }),
    ).rejects.toThrow(/pianificazione/)
    await expect(
      cl.claudePlanStep(id, { kind: 'plan', requirements: ' ', qa: [], round: 1 }),
    ).rejects.toThrow(/Scrivi/)
  })
})
