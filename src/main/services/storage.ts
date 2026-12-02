import { promises as fs } from 'node:fs'
import path from 'node:path'
import { DEFAULT_MODEL } from '@shared/models'
import { DEFAULT_SETTINGS } from '@shared/planner/scheduler'
import {
  type AppSettings,
  COLLECTIONS,
  type CollectionMap,
  type CollectionName,
  type DataSnapshot,
  DEFAULT_REMINDERS,
  type Note,
  type Project,
  type PublicSettings,
  type SettingsPatch,
  type Task,
  type WeekPlannerData,
} from '@shared/types'

/** Solo caratteri sicuri nei nomi file: blocca il path traversal (es. "../"). */
export const ID_PATTERN = /^[a-zA-Z0-9-]{1,64}$/
export const WEEK_PATTERN = /^\d{4}-\d{2}-\d{2}$/

const SCHEMA_VERSION = 1
const BACKUP_KEEP_DAYS = 14

const todayKey = (): string => new Date().toISOString().slice(0, 10)

export const defaultSettings = (): AppSettings => ({
  schemaVersion: SCHEMA_VERSION,
  ai: { apiKey: '', model: DEFAULT_MODEL },
  planner: structuredClone(DEFAULT_SETTINGS),
  reminders: { ...DEFAULT_REMINDERS },
  autoUpdate: true,
  retrospectiveAlertWeek: '',
})

export const toPublicSettings = (s: AppSettings): PublicSettings => ({
  ai: { hasKey: s.ai.apiKey.length > 0, model: s.ai.model },
  planner: s.planner,
  reminders: s.reminders,
  autoUpdate: s.autoUpdate,
  retrospectiveAlertWeek: s.retrospectiveAlertWeek,
})

/**
 * Tutti i dati vivono in una cartella scelta dall'utente, come file JSON:
 *   settings.json · projects.json · sprints.json · tasks.json · estimates.json
 *   notes/<id>.json · calendar/<lunedì>.json · backups/<data>/…
 */
export class DataStorage {
  constructor(readonly dir: string) {}

  private file(...parts: string[]): string {
    return path.join(this.dir, ...parts)
  }

  /** Crea la struttura di cartelle e controlla che la cartella sia scrivibile. */
  async init(): Promise<void> {
    await fs.mkdir(this.file('notes'), { recursive: true })
    await fs.mkdir(this.file('calendar'), { recursive: true })
    await fs.mkdir(this.file('backups'), { recursive: true })
    const probe = this.file('.write-test')
    await fs.writeFile(probe, 'ok', 'utf-8')
    await fs.rm(probe, { force: true })
    await this.pruneBackups()
  }

  // ───────── Lettura/scrittura sicura ─────────

  /** Scrive su file temporaneo e poi rinomina: nessun file troncato se l'app si chiude a metà. */
  private async writeAtomic(target: string, content: string): Promise<void> {
    await fs.mkdir(path.dirname(target), { recursive: true })
    const tmp = `${target}.${process.pid}.tmp`
    await fs.writeFile(tmp, content, 'utf-8')
    await fs.rename(tmp, target)
  }

  /** Prima modifica del giorno: copia la versione precedente in backups/<data>/. */
  private async backupOnce(target: string): Promise<void> {
    try {
      await fs.access(target)
    } catch {
      return
    }
    const rel = path.relative(this.dir, target).split(path.sep).join('__')
    const backup = this.file('backups', todayKey(), rel)
    try {
      await fs.access(backup)
    } catch {
      await fs.mkdir(path.dirname(backup), { recursive: true })
      await fs.copyFile(target, backup)
    }
  }

  private async pruneBackups(): Promise<void> {
    const limit = new Date(Date.now() - BACKUP_KEEP_DAYS * 86_400_000).toISOString().slice(0, 10)
    try {
      for (const name of await fs.readdir(this.file('backups'))) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(name) && name < limit) {
          await fs.rm(this.file('backups', name), { recursive: true, force: true })
        }
      }
    } catch {
      /* nessun backup da potare */
    }
  }

  private async readJson<T>(target: string): Promise<T | undefined> {
    let raw: string
    try {
      raw = await fs.readFile(target, 'utf-8')
    } catch {
      return undefined
    }
    try {
      return JSON.parse(raw) as T
    } catch {
      // File corrotto (es. modificato a mano): lo si mette da parte invece di perderlo o sovrascriverlo.
      await fs.rename(target, `${target}.corrupt-${Date.now()}`).catch(() => undefined)
      return undefined
    }
  }

  private async writeJson(target: string, data: unknown): Promise<void> {
    await this.backupOnce(target)
    await this.writeAtomic(target, `${JSON.stringify(data, null, 2)}\n`)
  }

  // ───────── Collezioni ─────────

  async readCollection<K extends CollectionName>(name: K): Promise<CollectionMap[K][]> {
    const file = await this.readJson<{ items?: CollectionMap[K][] }>(this.file(`${name}.json`))
    const items = Array.isArray(file?.items) ? file.items : []
    // Dati salvati da versioni precedenti: aggiunge i campi nuovi mancanti.
    if (name === 'tasks') {
      return (items as Task[]).map((t) => ({
        ...t,
        attachments: Array.isArray(t.attachments) ? t.attachments : [],
        timeEntries: Array.isArray(t.timeEntries) ? t.timeEntries : [],
        recurrence: t.recurrence ?? null,
        subtasks: Array.isArray(t.subtasks) ? t.subtasks : [],
        tags: Array.isArray(t.tags) ? t.tags : [],
        comments: Array.isArray(t.comments) ? t.comments : [],
      })) as CollectionMap[K][]
    }
    if (name === 'projects') {
      return (items as Project[]).map((p) => ({
        ...p,
        tags: Array.isArray(p.tags) ? p.tags : [],
      })) as CollectionMap[K][]
    }
    return items
  }

  async writeCollection<K extends CollectionName>(name: K, items: CollectionMap[K][]): Promise<void> {
    if (!COLLECTIONS.includes(name)) throw new Error(`Collezione non valida: ${name}`)
    if (!Array.isArray(items)) throw new Error('items deve essere un array')
    await this.writeJson(this.file(`${name}.json`), { schemaVersion: SCHEMA_VERSION, items })
  }

  // ───────── Impostazioni ─────────

  async readSettings(): Promise<AppSettings> {
    const stored = await this.readJson<Partial<AppSettings>>(this.file('settings.json'))
    const base = defaultSettings()
    return {
      schemaVersion: SCHEMA_VERSION,
      ai: { ...base.ai, ...stored?.ai },
      planner: { ...base.planner, ...stored?.planner },
      reminders: { ...base.reminders, ...stored?.reminders },
      autoUpdate: stored?.autoUpdate ?? true,
      retrospectiveAlertWeek: stored?.retrospectiveAlertWeek ?? '',
    }
  }

  async patchSettings(patch: SettingsPatch): Promise<AppSettings> {
    const current = await this.readSettings()
    const next: AppSettings = {
      ...current,
      ai: {
        apiKey: patch.aiApiKey !== undefined ? patch.aiApiKey.trim() : current.ai.apiKey,
        model: patch.aiModel?.trim() || current.ai.model,
      },
      planner: patch.planner ?? current.planner,
      reminders: patch.reminders ?? current.reminders,
      autoUpdate: patch.autoUpdate ?? current.autoUpdate,
      retrospectiveAlertWeek: patch.retrospectiveAlertWeek ?? current.retrospectiveAlertWeek,
    }
    await this.writeJson(this.file('settings.json'), next)
    return next
  }

  // ───────── Settimane del calendario ─────────

  async listWeeks(): Promise<Record<string, WeekPlannerData>> {
    const result: Record<string, WeekPlannerData> = {}
    let files: string[] = []
    try {
      files = await fs.readdir(this.file('calendar'))
    } catch {
      return result
    }
    for (const name of files) {
      const key = name.replace(/\.json$/, '')
      if (!name.endsWith('.json') || !WEEK_PATTERN.test(key)) continue
      const week = await this.readJson<Partial<WeekPlannerData>>(this.file('calendar', name))
      if (week) result[key] = normalizeWeek(week)
    }
    return result
  }

  async saveWeek(key: string, week: WeekPlannerData): Promise<void> {
    if (!WEEK_PATTERN.test(key)) throw new Error(`Settimana non valida: ${key}`)
    await this.writeJson(this.file('calendar', `${key}.json`), { schemaVersion: SCHEMA_VERSION, ...week })
  }

  async deleteWeek(key: string): Promise<void> {
    if (!WEEK_PATTERN.test(key)) throw new Error(`Settimana non valida: ${key}`)
    await this.backupOnce(this.file('calendar', `${key}.json`))
    await fs.rm(this.file('calendar', `${key}.json`), { force: true })
  }

  // ───────── Note (un file per nota) ─────────

  private notePath(id: string): string {
    if (!ID_PATTERN.test(id)) throw new Error(`ID nota non valido: ${id}`)
    return this.file('notes', `${id}.json`)
  }

  async listNotes(): Promise<Note[]> {
    let files: string[] = []
    try {
      files = (await fs.readdir(this.file('notes'))).filter((f) => f.endsWith('.json'))
    } catch {
      return []
    }
    const notes = await Promise.all(files.map((f) => this.readJson<Note>(this.file('notes', f))))
    return notes
      .filter((n): n is Note => !!n && typeof n.id === 'string' && ID_PATTERN.test(n.id))
      .map((n) => ({
        ...n,
        taskId: n.taskId ?? null,
        attachments: Array.isArray(n.attachments) ? n.attachments : [],
        tags: n.tags ?? [],
        pinned: n.pinned === true,
        deletedAt: n.deletedAt ?? null,
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }

  async saveNote(note: Note): Promise<Note> {
    const saved = { ...note, updatedAt: new Date().toISOString() }
    await this.writeAtomic(this.notePath(note.id), `${JSON.stringify(saved, null, 2)}\n`)
    return saved
  }

  async removeNote(id: string): Promise<void> {
    await this.backupOnce(this.notePath(id))
    await fs.rm(this.notePath(id), { force: true })
  }

  // ───────── Tutto insieme ─────────

  async loadAll(): Promise<DataSnapshot> {
    const [settings, projects, sprints, tasks, estimates, notes, weeks] = await Promise.all([
      this.readSettings(),
      this.readCollection('projects'),
      this.readCollection('sprints'),
      this.readCollection('tasks'),
      this.readCollection('estimates'),
      this.listNotes(),
      this.listWeeks(),
    ])
    return { settings: toPublicSettings(settings), projects, sprints, tasks, estimates, notes, weeks }
  }
}

function normalizeWeek(value: Partial<WeekPlannerData>): WeekPlannerData {
  return {
    projects: Array.isArray(value.projects) ? value.projects : [],
    events: Array.isArray(value.events) ? value.events : [],
    declinedFixed: Array.isArray(value.declinedFixed) ? value.declinedFixed : [],
    planAlerts: Array.isArray(value.planAlerts) ? value.planAlerts : [],
    retrospective: { nextWeek: value.retrospective?.nextWeek ?? '' },
  }
}
