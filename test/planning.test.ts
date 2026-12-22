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
  sessionFileOf,
  stepsFor,
} from '@shared/planning/machine'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../src/main/services/app-notify', () => ({ notifyApp: () => {} }))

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

  it('ogni planning nuovo parte dal Contesto, prima dei requisiti', () => {
    expect(stepsFor('modify').slice(0, 2)).toEqual(['context', 'requirements'])
    expect(stepsFor('bugfix').slice(0, 2)).toEqual(['context', 'requirements'])
    const fresh = newSession('modify', 'c', new Date())
    expect(fresh.step).toBe('context')
    expect(blockedReason(fresh)).toMatch(/contesto/)
    expect(() => nextStep(fresh)).toThrow()
    const ready = nextStep({ ...fresh, contextAt: '2026-12-22T10:00:00.000Z', contextDoc: '# Progetto' })
    expect(ready.step).toBe('requirements')
  })

  it('tornando al Contesto il file si riscrive', () => {
    const s = { ...newSession('create', 'd', new Date()), step: 'requirements' as const }
    const back = goToStep({ ...s, contextAt: 'x', contextDoc: 'vecchio' }, 'context')
    expect(back).toMatchObject({ step: 'context', contextAt: null, contextDoc: '' })
  })

  it('va avanti solo con i requisiti e torna indietro solo prima dell’esecuzione', () => {
    const s = { ...newSession('modify', 'a', new Date()), step: 'requirements' as const }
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
    const s = await planning.startSession(dir, 'create')
    await planning.change(dir, s.id, (x) => ({
      ...x,
      contextAt: '2026-12-22T10:00:00.000Z',
      contextDoc: '# Progetto',
    }))
    await planning.advance(dir, s.id)
    const requirements = { functional: 'esporta CSV', nonFunctional: '', extra: '' }
    await planning.saveRequirements(dir, s.id, requirements)
    await planning.setPaused(dir, s.id, true)
    const info = await planning.inspectFolder(dir)
    expect(info).toMatchObject({ isGit: true, files: ['README.md'], aiBlocked: false })
    expect(info.sessions[0]).toMatchObject({ id: s.id, phase: 'paused', requirements })
    expect(execFileSync('git', ['status', '--porcelain'], { cwd: dir }).toString()).not.toContain('.devhub')
    expect((await planning.advance(dir, s.id)).step).toBe('plan')
    // la ripetizione del salvataggio automatico è innocua, un testo diverso no
    await planning.saveRequirements(dir, s.id, requirements)
    await expect(planning.saveRequirements(dir, s.id, { ...requirements, extra: 'y' })).rejects.toThrow()
    expect((await planning.backTo(dir, s.id, 'requirements')).step).toBe('requirements')
  })

  it('più planning nella stessa cartella restano attivi insieme; l’archiviazione è a mano', async () => {
    const first = await planning.startSession(dir, 'create')
    const second = await planning.startSession(dir, 'bugfix')
    expect(first.id).not.toBe(second.id)
    expect((await planning.inspectFolder(dir)).sessions.map((s) => s.id).sort()).toEqual(
      [first.id, second.id].sort(),
    )
    await planning.archiveSession(dir, first.id)
    const left = await planning.inspectFolder(dir)
    expect(left.sessions.map((s) => s.id)).toEqual([second.id])
    expect(await fs.readdir(path.join(dir, '.devhub/planning/archive'))).toHaveLength(1)
    expect(second.scenario).toBe('bugfix')
    expect(await planning.revealPlanningDir(dir)).toMatch(/[\\/]\.devhub[\\/]planning$/)
  })

  it('segnala una sessione rovinata senza fermare le altre', async () => {
    const good = await planning.startSession(dir, 'create')
    const bad = await planning.startSession(dir, 'create')
    await fs.writeFile(path.join(dir, sessionFileOf(bad.id)), '{')
    const info = await planning.inspectFolder(dir)
    expect(info.sessionError).toMatch(/rovinata/)
    expect(info.sessions.map((s) => s.id)).toEqual([good.id])
  })

  it('rifiuta cartelle non adatte e link simbolici', async () => {
    await expect(planning.inspectFolder('')).rejects.toThrow(/cartella/)
    await expect(planning.inspectFolder(path.parse(dir).root)).rejects.toThrow(/intero disco/)
    await expect(planning.inspectFolder(os.homedir())).rejects.toThrow(/cartella utente/)
    if (process.platform === 'win32') return
    const outside = path.join(tmp, 'fuori')
    await fs.mkdir(outside, { recursive: true })
    await fs.symlink(outside, path.join(dir, '.devhub'))
    await expect(planning.startSession(dir, 'create')).rejects.toThrow(/non la uso/)
    expect(await fs.readdir(outside)).toEqual([])
  })

  it('riconosce le repo escluse dall’AI, anche da una sottocartella', async () => {
    await fs.mkdir(path.join(dir, 'src'))
    store.repos = [normalizeGitRepo({ id: 'r', name: 'r', path: dir, aiBlocked: true })]
    expect((await planning.inspectFolder(path.join(dir, 'src'))).aiBlocked).toBe(true)
  })
})
