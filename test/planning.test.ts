import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { type GitRepo, normalizeGitRepo } from '@shared/git'
import {
  blockedReason,
  goToStep,
  newSession,
  nextStep,
  normalizeSession,
  SESSION_FILE,
  stepsFor,
} from '@shared/planning/machine'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => ({ repos: [] as unknown[] }))
vi.mock('../src/main/services/app-config', () => ({
  getStorage: () => ({ listGitRepos: async () => store.repos as GitRepo[] }),
}))

import * as planning from '../src/main/services/planning/session'

describe('Planning: macchina a stati', () => {
  it('ogni scenario ha i suoi passi', () => {
    expect(stepsFor('create')).not.toContain('survey')
    expect(stepsFor('modify')).toContain('survey')
    expect(stepsFor('bugfix')).not.toContain('plan')
  })

  it('va avanti solo con i requisiti e torna indietro solo prima dell’esecuzione', () => {
    const s = newSession('modify', 'a', new Date())
    expect(blockedReason(s)).toMatch(/Requisiti funzionali/)
    expect(() => nextStep(s)).toThrow()
    const filled = nextStep({ ...s, requirements: { ...s.requirements, functional: 'x' } })
    expect(filled.step).toBe('survey')
    expect(() => nextStep(filled)).toThrow(/Prima serve il sopralluogo/)
    expect(goToStep(filled, 'requirements').step).toBe('requirements')
    expect(() => goToStep(filled, 'todo')).toThrow()
    const started = {
      ...filled,
      tasks: [{ id: 't', title: 't', status: 'done' as const, files: [], note: '', result: '', checks: [] }],
    }
    expect(() => goToStep(started, 'requirements')).toThrow(/già iniziata/)
  })

  it('legge in modo difensivo una sessione modificata a mano', () => {
    expect(normalizeSession({ version: 2 })).toBeNull()
    expect(normalizeSession({ version: 1, id: '../x', scenario: 'create' })).toBeNull()
    const s = normalizeSession({
      version: 1,
      id: 'a',
      scenario: 'create',
      step: 'survey',
      tasks: [{ status: '?' }],
    })
    expect(s).toMatchObject({ step: 'requirements', tasks: [{ status: 'todo' }], survey: null })
  })
})

let hasGit = true
try {
  execFileSync('git', ['--version'])
} catch {
  hasGit = false
}

vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 })
describe.skipIf(!hasGit)('Planning: sessione salvata nella cartella', () => {
  let tmp = ''
  let dir = ''
  let n = 0
  beforeAll(async () => {
    tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-planning-')))
  })
  afterAll(async () => fs.rm(tmp, { recursive: true, force: true }))
  beforeEach(async () => {
    store.repos = []
    dir = path.join(tmp, `p${++n}`)
    await fs.mkdir(dir)
  })

  it('salva, riprende e tiene .devhub fuori da git', async () => {
    execFileSync('git', ['init', '-q'], { cwd: dir })
    await fs.writeFile(path.join(dir, 'README.md'), 'x')
    const s = await planning.startSession(dir, 'create', false)
    const requirements = { functional: 'esporta CSV', nonFunctional: '', extra: '' }
    await planning.saveRequirements(dir, s.id, requirements)
    await planning.setPaused(dir, s.id, true)
    const info = await planning.inspectFolder(dir)
    expect(info).toMatchObject({ isGit: true, files: ['README.md'], aiBlocked: false })
    expect(info.session).toMatchObject({ phase: 'paused', requirements })
    expect(execFileSync('git', ['status', '--porcelain'], { cwd: dir }).toString()).not.toContain('.devhub')
    expect((await planning.advance(dir, s.id)).step).toBe('plan')
    // la ripetizione del salvataggio automatico è innocua, un testo diverso no
    await planning.saveRequirements(dir, s.id, requirements)
    await expect(planning.saveRequirements(dir, s.id, { ...requirements, extra: 'y' })).rejects.toThrow()
    expect((await planning.backTo(dir, s.id, 'requirements')).step).toBe('requirements')
  })

  it('non sostituisce una sessione senza richiesta e archivia quella vecchia', async () => {
    const first = await planning.startSession(dir, 'create', false)
    await expect(planning.startSession(dir, 'bugfix', false)).rejects.toThrow(/già un planning/)
    const second = await planning.startSession(dir, 'bugfix', true)
    await expect(planning.setPaused(dir, first.id, true)).rejects.toThrow(/cambiata/)
    await planning.discardSession(dir)
    expect((await planning.inspectFolder(dir)).session).toBeNull()
    expect(await fs.readdir(path.join(dir, '.devhub/planning/archive'))).toHaveLength(2)
    expect(second.scenario).toBe('bugfix')
  })

  it('segnala una sessione rovinata invece di sovrascriverla', async () => {
    await planning.startSession(dir, 'create', false)
    await fs.writeFile(path.join(dir, SESSION_FILE), '{')
    const info = await planning.inspectFolder(dir)
    expect(info.sessionError).toMatch(/rovinata/)
    await expect(planning.startSession(dir, 'create', false)).rejects.toThrow(/già un planning/)
  })

  it('rifiuta cartelle non adatte e link simbolici', async () => {
    await expect(planning.inspectFolder('')).rejects.toThrow(/cartella/)
    await expect(planning.inspectFolder(path.parse(dir).root)).rejects.toThrow(/intero disco/)
    await expect(planning.inspectFolder(os.homedir())).rejects.toThrow(/cartella utente/)
    if (process.platform === 'win32') return
    const outside = path.join(tmp, 'fuori')
    await fs.mkdir(outside, { recursive: true })
    await fs.symlink(outside, path.join(dir, '.devhub'))
    await expect(planning.startSession(dir, 'create', false)).rejects.toThrow(/non la uso/)
    expect(await fs.readdir(outside)).toEqual([])
  })

  it('riconosce le repo escluse dall’AI, anche da una sottocartella', async () => {
    await fs.mkdir(path.join(dir, 'src'))
    store.repos = [normalizeGitRepo({ id: 'r', name: 'r', path: dir, aiBlocked: true })]
    expect((await planning.inspectFolder(path.join(dir, 'src'))).aiBlocked).toBe(true)
  })
})
