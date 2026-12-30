import { existsSync, readdirSync } from 'node:fs'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { DataStorage } from '../src/main/services/storage'
import { newNote, newProject, newTask } from '../src/shared/factories'

const setup = async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'devhub-'))
  const storage = new DataStorage(dir)
  await storage.init()
  return { dir, storage }
}

describe('DataStorage', () => {
  it('crea la struttura di cartelle', async () => {
    const { dir } = await setup()
    for (const sub of ['notes', 'calendar', 'backups']) expect(existsSync(path.join(dir, sub))).toBe(true)
  })

  it('salva e rilegge le collezioni', async () => {
    const { storage } = await setup()
    const project = newProject({ name: 'Alfa' })
    await storage.writeCollection('projects', [project])
    await storage.writeCollection('tasks', [newTask({ title: 'T1', projectId: project.id })])
    const snapshot = await storage.loadAll()
    expect(snapshot.projects.map((p) => p.name)).toEqual(['Alfa'])
    expect(snapshot.tasks[0]?.title).toBe('T1')
  })

  it('i progetti vecchi senza tag vengono letti con tag vuoti', async () => {
    const { dir, storage } = await setup()
    const old = { ...newProject({ name: 'Vecchio' }), plannerPriority: 'P1' } as Record<string, unknown>
    old.tags = undefined
    await writeFile(path.join(dir, 'projects.json'), JSON.stringify({ items: [old] }), 'utf-8')
    const [project] = await storage.readCollection('projects')
    expect(project?.tags).toEqual([])
  })

  it('mette da parte un file corrotto invece di perderlo', async () => {
    const { dir, storage } = await setup()
    await writeFile(path.join(dir, 'tasks.json'), '{ rotto', 'utf-8')
    expect(await storage.readCollection('tasks')).toEqual([])
    expect(readdirSync(dir).some((f) => f.startsWith('tasks.json.corrupt-'))).toBe(true)
  })

  it('fa un backup della versione precedente alla prima modifica del giorno', async () => {
    const { dir, storage } = await setup()
    await storage.writeCollection('projects', [newProject({ name: 'v1' })])
    await storage.writeCollection('projects', [newProject({ name: 'v2' })])
    const days = readdirSync(path.join(dir, 'backups'))
    expect(days).toHaveLength(1)
    const backup = await readFile(path.join(dir, 'backups', days[0] ?? '', 'projects.json'), 'utf-8')
    expect(backup).toContain('v1')
  })

  it('non espone la chiave API tra i dati pubblici', async () => {
    const { storage } = await setup()
    await storage.patchSettings({ aiApiKey: 'sk-ant-segreta', aiModel: 'claude-haiku-5-5' })
    const snapshot = await storage.loadAll()
    expect(snapshot.settings.ai).toEqual({
      hasKey: true,
      model: 'claude-haiku-5-5',
      systemPrompt: '',
      monthlyTokenBudget: 0,
      lmStudioUrl: 'http://localhost:1234/v1',
      lmStudioModel: '',
      lmStudioContextTokens: 32_000,
      llamaModelFile: '',
      llamaContextTokens: 16_384,
      localTimeoutMinutes: 10,
    })
    expect(JSON.stringify(snapshot)).not.toContain('sk-ant-segreta')
  })

  it('una nota = un file e rifiuta id pericolosi', async () => {
    const { dir, storage } = await setup()
    const note = newNote({ title: 'Idea' })
    await storage.saveNote(note)
    expect(existsSync(path.join(dir, 'notes', `${note.id}.json`))).toBe(true)
    await expect(storage.saveNote({ ...note, id: '../evil' })).rejects.toThrow()
    await storage.removeNote(note.id)
    expect(await storage.listNotes()).toHaveLength(0)
  })

  it('le note vecchie senza allegati vengono lette con elenco vuoto', async () => {
    const { dir, storage } = await setup()
    const note = newNote({ title: 'Vecchia' }) as unknown as Record<string, unknown>
    note.attachments = undefined
    await writeFile(path.join(dir, 'notes', `${note.id}.json`), JSON.stringify(note), 'utf-8')
    const [loaded] = await storage.listNotes()
    expect(loaded?.attachments).toEqual([])
  })

  it('salva e cancella le settimane del calendario', async () => {
    const { storage } = await setup()
    const week = {
      projects: [],
      events: [],
      declinedFixed: [],
      planAlerts: [],
      retrospective: { nextWeek: 'x' },
    }
    await storage.saveWeek('2026-11-30', week)
    expect(Object.keys(await storage.listWeeks())).toEqual(['2026-11-30'])
    await expect(storage.saveWeek('oggi', week)).rejects.toThrow()
    await storage.deleteWeek('2026-11-30')
    expect(await storage.listWeeks()).toEqual({})
  })
})
