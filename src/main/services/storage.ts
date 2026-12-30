import { promises as fs } from 'node:fs'
import path from 'node:path'
import { normalizeBudget, normalizeUsage, type UsageData } from '@shared/ai-usage'
import { type Alarm, normalizeAlarm } from '@shared/alarms'
import { normalizeApiRequest, normalizeSavedResponse } from '@shared/api'
import { normalizeCollection, normalizeEnvironment } from '@shared/api-collections'
import { normalizeMock } from '@shared/api-mock'
import { normalizeBar } from '@shared/bar'
import { type BrowserSite, normalizeBrowserSite } from '@shared/browser'
import { type HistoryEntry, normalizeHistory } from '@shared/browser-history'
import {
  type ChatFile,
  type ChatMessage,
  chatTitle,
  emptyChat,
  normalizePicks,
  normalizeSources,
} from '@shared/chat'
import { normalizeAttachments } from '@shared/chat-attachments'
import { type ClientAnalysisRecord, normalizeAnalysis } from '@shared/client-analysis'
import { normalizeContact } from '@shared/contacts'
import { type Diagram, normalizeDiagram } from '@shared/diagram'
import { cleanFolderName, folderNameError } from '@shared/doc-folders'
import { newEmail, newId } from '@shared/factories'
import { DEFAULT_GIT_SETTINGS, type GitRepo, normalizeGitRepo, normalizeGitSettings } from '@shared/git'
import { diagnosisId, type JobDiagnosisRecord, normalizeDiagnosisRecord } from '@shared/git-actions-ai'
import { safeModelFileName } from '@shared/llama-models'
import { LLAMA_CONTEXT_TOKENS, normalizeLlamaContext } from '@shared/llama-server'
import {
  LM_STUDIO_DEFAULT_CONTEXT,
  LM_STUDIO_DEFAULT_URL,
  LOCAL_TIMEOUT_DEFAULT_MINUTES,
  normalizeLmStudioContext,
  normalizeLmStudioModel,
  normalizeLmStudioUrl,
  normalizeLocalTimeout,
} from '@shared/lmstudio'
import { normalizeMailAccount, normalizeMailMessage } from '@shared/mail'
import { DEFAULT_MASCOT, normalizeMascot } from '@shared/mascot'
import { normalizeProjectMeetings, type ProjectMeetings } from '@shared/meetings'
import { DEFAULT_MODEL } from '@shared/models'
import { normalizeRetroReport, type RetroReport } from '@shared/planner/retro-stats'
import {
  DEFAULT_SETTINGS,
  normalizeFixedEdits,
  normalizeTaskIds,
  normalizeWeekItems,
} from '@shared/planner/scheduler'
import { normalizePrompt } from '@shared/prompts'
import {
  DEFAULT_QUICK_SHORTCUT,
  DEFAULT_SHORTCUTS,
  normalizeShortcut,
  SHORTCUT_ACTIONS,
  type ShortcutSettings,
} from '@shared/shortcuts'
import { normalizeSnippet } from '@shared/snippets'
import {
  normalizeConnection,
  normalizeCsvFile,
  normalizeSqlQuery,
  type SqlConnection,
  type SqlCsvFile,
  type SqlQuery,
} from '@shared/sql'
import { normalizeSystemPrompt } from '@shared/system-prompt'
import { cleanTags } from '@shared/tags'
import { type CountdownTimer, normalizeTimer } from '@shared/timers'
import { DEFAULT_TRANSCRIBE_SETTINGS, normalizeTranscribeSettings } from '@shared/transcribe'
import { normalizeTray } from '@shared/tray'
import {
  type ApiCollection,
  type ApiEnvironment,
  type ApiMock,
  type ApiRequest,
  type ApiSavedResponse,
  type AppSettings,
  COLLECTIONS,
  type CollectionMap,
  type CollectionName,
  type Contact,
  type DataSnapshot,
  DEFAULT_REMINDERS,
  type Doc,
  type DocFolder,
  type EmailDraft,
  type EmailReplyRef,
  type MailAccount,
  type MailMessage,
  type Note,
  type Project,
  type Prompt,
  type PublicSettings,
  type SettingsPatch,
  type Snippet,
  type Task,
  type WeekPlannerData,
} from '@shared/types'

/** Solo caratteri sicuri nei nomi file: blocca il path traversal (es. "../"). */
export const ID_PATTERN = /^[a-zA-Z0-9-]{1,64}$/
export const WEEK_PATTERN = /^\d{4}-\d{2}-\d{2}$/

const SCHEMA_VERSION = 1
const BACKUP_KEEP_DAYS = 14

const todayKey = (): string => new Date().toISOString().slice(0, 10)

/** Nome di file del modello: solo caratteri sicuri, niente percorsi. */
const normalizeModelFile = (value: unknown): string =>
  typeof value === 'string' ? safeModelFileName(value.trim()) : ''

export const defaultSettings = (): AppSettings => ({
  schemaVersion: SCHEMA_VERSION,
  ai: {
    apiKey: '',
    model: DEFAULT_MODEL,
    systemPrompt: '',
    monthlyTokenBudget: 0,
    lmStudioUrl: LM_STUDIO_DEFAULT_URL,
    lmStudioModel: '',
    lmStudioContextTokens: LM_STUDIO_DEFAULT_CONTEXT,
    llamaModelFile: '',
    llamaContextTokens: LLAMA_CONTEXT_TOKENS,
    localTimeoutMinutes: LOCAL_TIMEOUT_DEFAULT_MINUTES,
  },
  git: { ...DEFAULT_GIT_SETTINGS },
  planner: structuredClone(DEFAULT_SETTINGS),
  reminders: { ...DEFAULT_REMINDERS },
  shortcuts: { ...DEFAULT_SHORTCUTS },
  tray: normalizeTray(null),
  bar: normalizeBar(null),
  autoUpdate: true,
  mailImages: true,
  retrospectiveAlertWeek: '',
  transcribe: { ...DEFAULT_TRANSCRIBE_SETTINGS },
  mascot: { ...DEFAULT_MASCOT },
})

/** Scorciatoie dell'app: un valore non valido torna a quello precedente (o al predefinito). */
function normalizeShortcuts(
  raw: Partial<ShortcutSettings> | undefined,
  fallback: ShortcutSettings,
): ShortcutSettings {
  const out: ShortcutSettings = { ...fallback }
  for (const { id } of SHORTCUT_ACTIONS) out[id] = normalizeShortcut(raw?.[id]) ?? fallback[id]
  return out
}

export const toPublicSettings = (s: AppSettings): PublicSettings => ({
  ai: {
    hasKey: s.ai.apiKey.length > 0,
    model: s.ai.model,
    systemPrompt: s.ai.systemPrompt,
    monthlyTokenBudget: s.ai.monthlyTokenBudget,
    lmStudioUrl: s.ai.lmStudioUrl,
    lmStudioModel: s.ai.lmStudioModel,
    lmStudioContextTokens: s.ai.lmStudioContextTokens,
    llamaModelFile: s.ai.llamaModelFile,
    llamaContextTokens: s.ai.llamaContextTokens,
    localTimeoutMinutes: s.ai.localTimeoutMinutes,
  },
  git: s.git,
  planner: s.planner,
  reminders: s.reminders,
  shortcuts: s.shortcuts,
  tray: s.tray,
  bar: s.bar,
  autoUpdate: s.autoUpdate,
  mailImages: s.mailImages,
  retrospectiveAlertWeek: s.retrospectiveAlertWeek,
  transcribe: s.transcribe,
  mascot: s.mascot,
})

/**
 * Tutti i dati vivono in una cartella scelta dall'utente, come file JSON:
 *   settings.json · projects.json · sprints.json · tasks.json · estimates.json
 *   notes/<id>.json · calendar/<lunedì>.json · backups/<data>/…
 */
/** Destinatari di risposta salvati con la bozza email: solo testi, altrimenti null. */
function normalizeReplyRef(raw: unknown): EmailReplyRef | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Partial<EmailReplyRef>
  const str = (v: unknown) => (typeof v === 'string' ? v.slice(0, 2000) : '')
  return {
    accountId: typeof r.accountId === 'string' ? r.accountId : null,
    to: str(r.to),
    cc: str(r.cc),
    subject: str(r.subject),
    replyToMessageId: typeof r.replyToMessageId === 'string' ? r.replyToMessageId.slice(0, 998) : null,
  }
}

export class DataStorage {
  constructor(readonly dir: string) {}

  private file(...parts: string[]): string {
    return path.join(this.dir, ...parts)
  }

  /** Crea la struttura di cartelle e controlla che la cartella sia scrivibile. */
  async init(): Promise<void> {
    await fs.mkdir(this.file('notes'), { recursive: true })
    await fs.mkdir(this.file('documents'), { recursive: true })
    await fs.mkdir(this.file('docfolders'), { recursive: true })
    await fs.mkdir(this.file('chats'), { recursive: true })
    await fs.mkdir(this.file('emails'), { recursive: true })
    await fs.mkdir(this.file('snippets'), { recursive: true })
    await fs.mkdir(this.file('prompts'), { recursive: true })
    await fs.mkdir(this.file('mailaccounts'), { recursive: true })
    await fs.mkdir(this.file('mailmessages'), { recursive: true })
    await fs.mkdir(this.file('contacts'), { recursive: true })
    await fs.mkdir(this.file('meetingprojects'), { recursive: true })
    await fs.mkdir(this.file('diagrams'), { recursive: true })
    await fs.mkdir(this.file('analyses'), { recursive: true })
    await fs.mkdir(this.file('retroreports'), { recursive: true })
    await fs.mkdir(this.file('jobdiagnoses'), { recursive: true })
    await fs.mkdir(this.file('requests'), { recursive: true })
    await fs.mkdir(this.file('apicollections'), { recursive: true })
    await fs.mkdir(this.file('apienvs'), { recursive: true })
    await fs.mkdir(this.file('apiresponses'), { recursive: true })
    await fs.mkdir(this.file('apimocks'), { recursive: true })
    await fs.mkdir(this.file('sqlconn'), { recursive: true })
    await fs.mkdir(this.file('sqlcsv'), { recursive: true })
    await fs.mkdir(this.file('sqlqueries'), { recursive: true })
    await fs.mkdir(this.file('alarms'), { recursive: true })
    await fs.mkdir(this.file('browsersites'), { recursive: true })
    await fs.mkdir(this.file('browserbookmarks'), { recursive: true })
    await fs.mkdir(this.file('timers'), { recursive: true })
    await fs.mkdir(this.file('gitrepos'), { recursive: true })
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
          await fs.rm(this.file('backups', name), {
            recursive: true,
            force: true,
          })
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
        githubIssue: t.githubIssue ?? null,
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
    await this.writeJson(this.file(`${name}.json`), {
      schemaVersion: SCHEMA_VERSION,
      items,
    })
  }

  // ───────── Consumo di token ─────────

  /** Cronologia del browser interno: un solo file, già sfoltito da `normalizeHistory`. */
  async readBrowserHistory(): Promise<HistoryEntry[]> {
    return normalizeHistory(await this.readJson<unknown>(this.file('browser-history.json')))
  }

  /** Cambia a ogni pagina visitata: niente copia giornaliera in backups/. */
  async writeBrowserHistory(items: HistoryEntry[]): Promise<void> {
    await this.writeAtomic(this.file('browser-history.json'), `${JSON.stringify(items)}\n`)
  }

  async readUsage(): Promise<UsageData> {
    return normalizeUsage(await this.readJson<unknown>(this.file('ai-usage.json')))
  }

  /** Statistiche, non dati dell'utente: niente copia giornaliera in backups/. */
  async writeUsage(data: UsageData): Promise<void> {
    await this.writeAtomic(this.file('ai-usage.json'), `${JSON.stringify(data)}\n`)
  }

  // ───────── Impostazioni ─────────

  async readSettings(): Promise<AppSettings> {
    const stored = await this.readJson<Partial<AppSettings>>(this.file('settings.json'))
    const base = defaultSettings()
    return {
      schemaVersion: SCHEMA_VERSION,
      ai: {
        ...base.ai,
        ...stored?.ai,
        systemPrompt: normalizeSystemPrompt(stored?.ai?.systemPrompt),
        monthlyTokenBudget: normalizeBudget(stored?.ai?.monthlyTokenBudget),
        lmStudioUrl: normalizeLmStudioUrl(stored?.ai?.lmStudioUrl),
        lmStudioModel: normalizeLmStudioModel(stored?.ai?.lmStudioModel),
        lmStudioContextTokens: normalizeLmStudioContext(stored?.ai?.lmStudioContextTokens),
        llamaModelFile: normalizeModelFile(stored?.ai?.llamaModelFile),
        llamaContextTokens: normalizeLlamaContext(stored?.ai?.llamaContextTokens),
        localTimeoutMinutes: normalizeLocalTimeout(stored?.ai?.localTimeoutMinutes),
      },
      git: normalizeGitSettings(stored?.git),
      planner: { ...base.planner, ...stored?.planner },
      reminders: {
        ...base.reminders,
        ...stored?.reminders,
        quickShortcut: normalizeShortcut(stored?.reminders?.quickShortcut) ?? DEFAULT_QUICK_SHORTCUT,
      },
      shortcuts: normalizeShortcuts(stored?.shortcuts, base.shortcuts),
      tray: normalizeTray(stored?.tray),
      bar: normalizeBar(stored?.bar),
      autoUpdate: stored?.autoUpdate ?? true,
      mailImages: stored?.mailImages ?? true,
      retrospectiveAlertWeek: stored?.retrospectiveAlertWeek ?? '',
      transcribe: normalizeTranscribeSettings(stored?.transcribe),
      mascot: normalizeMascot(stored?.mascot),
    }
  }

  async patchSettings(patch: SettingsPatch): Promise<AppSettings> {
    const current = await this.readSettings()
    const next: AppSettings = {
      ...current,
      ai: {
        apiKey: patch.aiApiKey !== undefined ? patch.aiApiKey.trim() : current.ai.apiKey,
        model: patch.aiModel?.trim() || current.ai.model,
        systemPrompt:
          patch.aiSystemPrompt !== undefined
            ? normalizeSystemPrompt(patch.aiSystemPrompt)
            : current.ai.systemPrompt,
        monthlyTokenBudget:
          patch.aiMonthlyTokenBudget !== undefined
            ? normalizeBudget(patch.aiMonthlyTokenBudget)
            : current.ai.monthlyTokenBudget,
        lmStudioUrl:
          patch.aiLmStudioUrl !== undefined
            ? normalizeLmStudioUrl(patch.aiLmStudioUrl)
            : current.ai.lmStudioUrl,
        lmStudioModel:
          patch.aiLmStudioModel !== undefined
            ? normalizeLmStudioModel(patch.aiLmStudioModel)
            : current.ai.lmStudioModel,
        lmStudioContextTokens:
          patch.aiLmStudioContextTokens !== undefined
            ? normalizeLmStudioContext(patch.aiLmStudioContextTokens)
            : current.ai.lmStudioContextTokens,
        llamaModelFile:
          patch.aiLlamaModelFile !== undefined
            ? normalizeModelFile(patch.aiLlamaModelFile)
            : current.ai.llamaModelFile,
        llamaContextTokens:
          patch.aiLlamaContextTokens !== undefined
            ? normalizeLlamaContext(patch.aiLlamaContextTokens)
            : current.ai.llamaContextTokens,
        localTimeoutMinutes:
          patch.aiLocalTimeoutMinutes !== undefined
            ? normalizeLocalTimeout(patch.aiLocalTimeoutMinutes)
            : current.ai.localTimeoutMinutes,
      },
      git: patch.git ? normalizeGitSettings(patch.git) : current.git,
      planner: patch.planner ?? current.planner,
      reminders: patch.reminders ?? current.reminders,
      shortcuts: patch.shortcuts ? normalizeShortcuts(patch.shortcuts, current.shortcuts) : current.shortcuts,
      tray: patch.tray ? normalizeTray(patch.tray) : current.tray,
      bar: patch.bar ? normalizeBar(patch.bar) : current.bar,
      autoUpdate: patch.autoUpdate ?? current.autoUpdate,
      mailImages: patch.mailImages ?? current.mailImages,
      retrospectiveAlertWeek: patch.retrospectiveAlertWeek ?? current.retrospectiveAlertWeek,
      transcribe: patch.transcribe ? normalizeTranscribeSettings(patch.transcribe) : current.transcribe,
      mascot: patch.mascot ? normalizeMascot(patch.mascot) : current.mascot,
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
    await this.writeJson(this.file('calendar', `${key}.json`), {
      schemaVersion: SCHEMA_VERSION,
      ...week,
    })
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

  // ───────── Documenti Markdown dell'utente (un file per documento) ─────────

  private docPath(id: string): string {
    if (!ID_PATTERN.test(id)) throw new Error(`ID documento non valido: ${id}`)
    return this.file('documents', `${id}.json`)
  }

  async listDocuments(): Promise<Doc[]> {
    let files: string[] = []
    try {
      files = (await fs.readdir(this.file('documents'))).filter((f) => f.endsWith('.json'))
    } catch {
      return []
    }
    const docs = await Promise.all(files.map((f) => this.readJson<Doc>(this.file('documents', f))))
    return docs
      .filter((d): d is Doc => !!d && typeof d.id === 'string' && ID_PATTERN.test(d.id))
      .map((d) => ({
        id: d.id,
        title: typeof d.title === 'string' ? d.title : '',
        content: typeof d.content === 'string' ? d.content : '',
        tags: cleanTags(d.tags),
        attachments: Array.isArray(d.attachments) ? d.attachments : [],
        createdAt: d.createdAt ?? new Date(0).toISOString(),
        updatedAt: d.updatedAt ?? d.createdAt ?? new Date(0).toISOString(),
        deletedAt: d.deletedAt ?? null,
        folderId: typeof d.folderId === 'string' && ID_PATTERN.test(d.folderId) ? d.folderId : null,
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }

  async saveDocument(doc: Doc): Promise<Doc> {
    const saved = { ...doc, updatedAt: new Date().toISOString() }
    const target = this.docPath(doc.id)
    await this.backupOnce(target)
    await this.writeAtomic(target, `${JSON.stringify(saved, null, 2)}\n`)
    return saved
  }

  async removeDocument(id: string): Promise<void> {
    await this.backupOnce(this.docPath(id))
    await fs.rm(this.docPath(id), { force: true })
  }

  // ───────── Cartelle dei documenti (un file per cartella, solo organizzazione dell'app) ─────────

  private docFolderPath(id: string): string {
    if (!ID_PATTERN.test(id)) throw new Error(`ID cartella non valido: ${id}`)
    return this.file('docfolders', `${id}.json`)
  }

  async listDocFolders(): Promise<DocFolder[]> {
    let files: string[] = []
    try {
      files = (await fs.readdir(this.file('docfolders'))).filter((f) => f.endsWith('.json'))
    } catch {
      return []
    }
    const folders = await Promise.all(
      files.map((f) => this.readJson<Partial<DocFolder>>(this.file('docfolders', f))),
    )
    return folders
      .filter(
        (f): f is Partial<DocFolder> & { id: string } =>
          !!f && typeof f.id === 'string' && ID_PATTERN.test(f.id),
      )
      .map((f) => ({
        id: f.id,
        name: (typeof f.name === 'string' && cleanFolderName(f.name)) || 'Cartella',
        createdAt: f.createdAt ?? new Date(0).toISOString(),
        updatedAt: f.updatedAt ?? f.createdAt ?? new Date(0).toISOString(),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'it'))
  }

  async saveDocFolder(folder: DocFolder): Promise<DocFolder> {
    const existing = await this.listDocFolders()
    const error = folderNameError(folder.name, existing, folder.id)
    if (error) throw new Error(error)
    const saved = {
      ...folder,
      name: cleanFolderName(folder.name),
      updatedAt: new Date().toISOString(),
    }
    await this.writeJson(this.docFolderPath(folder.id), saved)
    return saved
  }

  /** Elimina la cartella: i suoi documenti (anche nel cestino) tornano senza cartella, senza cambiare data di modifica. */
  async removeDocFolder(id: string): Promise<void> {
    for (const doc of (await this.listDocuments()).filter((d) => d.folderId === id)) {
      await this.backupOnce(this.docPath(doc.id))
      await this.writeAtomic(this.docPath(doc.id), `${JSON.stringify({ ...doc, folderId: null }, null, 2)}\n`)
    }
    await this.backupOnce(this.docFolderPath(id))
    await fs.rm(this.docFolderPath(id), { force: true })
  }

  // ───────── Bozze di email (un file per bozza) ─────────

  private emailPath(id: string): string {
    if (!ID_PATTERN.test(id)) throw new Error(`ID email non valido: ${id}`)
    return this.file('emails', `${id}.json`)
  }

  /** Campi mancanti o di tipo sbagliato (file vecchi o modificati a mano) tornano ai valori predefiniti. */
  private normalizeEmail(raw: Partial<EmailDraft>): EmailDraft {
    const base = newEmail({ id: raw.id })
    const text = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback)
    const created = text(raw.createdAt, new Date(0).toISOString())
    return {
      id: base.id,
      title: text(raw.title, ''),
      tags: cleanTags(raw.tags),
      context: text(raw.context, ''),
      mode: raw.mode === 'write' ? 'write' : 'refine',
      draft: text(raw.draft, ''),
      instructions: text(raw.instructions, ''),
      persona: text(raw.persona, base.persona),
      tone: text(raw.tone, base.tone),
      detail: text(raw.detail, base.detail),
      language: text(raw.language, base.language),
      structure: text(raw.structure, base.structure),
      keywords: text(raw.keywords, ''),
      generateSubject: typeof raw.generateSubject === 'boolean' ? raw.generateSubject : true,
      subject: text(raw.subject, ''),
      result: text(raw.result, ''),
      resultSource: raw.resultSource === 'write' || raw.resultSource === 'refine' ? raw.resultSource : null,
      createdAt: created,
      updatedAt: text(raw.updatedAt, created),
      deletedAt: typeof raw.deletedAt === 'string' ? raw.deletedAt : null,
      reply: normalizeReplyRef(raw.reply),
    }
  }

  async listEmails(): Promise<EmailDraft[]> {
    let files: string[] = []
    try {
      files = (await fs.readdir(this.file('emails'))).filter((f) => f.endsWith('.json'))
    } catch {
      return []
    }
    const items = await Promise.all(
      files.map((f) => this.readJson<Partial<EmailDraft>>(this.file('emails', f))),
    )
    return items
      .filter((e): e is Partial<EmailDraft> => !!e && typeof e.id === 'string' && ID_PATTERN.test(e.id))
      .map((e) => this.normalizeEmail(e))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }

  async saveEmail(email: EmailDraft): Promise<EmailDraft> {
    const saved = {
      ...this.normalizeEmail(email),
      updatedAt: new Date().toISOString(),
    }
    const target = this.emailPath(email.id)
    await this.backupOnce(target)
    await this.writeAtomic(target, `${JSON.stringify(saved, null, 2)}\n`)
    return saved
  }

  async removeEmail(id: string): Promise<void> {
    await this.backupOnce(this.emailPath(id))
    await fs.rm(this.emailPath(id), { force: true })
  }

  // ───────── Snippet di codice e richieste API (un file per elemento) ─────────

  private async listDir<T extends { id: string; updatedAt: string }>(
    dir: string,
    normalize: (raw: Partial<T>) => T,
  ): Promise<T[]> {
    let files: string[] = []
    try {
      files = (await fs.readdir(this.file(dir))).filter((f) => f.endsWith('.json'))
    } catch {
      return []
    }
    const items: (Partial<T> | undefined)[] = await Promise.all(
      files.map((f) => this.readJson<Partial<T>>(this.file(dir, f))),
    )
    return items
      .filter((x): x is Partial<T> => !!x && typeof x.id === 'string' && ID_PATTERN.test(x.id))
      .map((x) => normalize(x))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }

  private async saveInDir<T extends { id: string }>(
    dir: string,
    item: T,
    normalize: (raw: Partial<T>) => T,
  ): Promise<T> {
    if (!ID_PATTERN.test(item.id)) throw new Error(`ID non valido: ${item.id}`)
    const saved = { ...normalize(item), updatedAt: new Date().toISOString() }
    const target = this.file(dir, `${item.id}.json`)
    await this.backupOnce(target)
    await this.writeAtomic(target, `${JSON.stringify(saved, null, 2)}\n`)
    return saved
  }

  private async removeFromDir(dir: string, id: string): Promise<void> {
    if (!ID_PATTERN.test(id)) throw new Error(`ID non valido: ${id}`)
    const target = this.file(dir, `${id}.json`)
    await this.backupOnce(target)
    await fs.rm(target, { force: true })
  }

  listAnalyses = (): Promise<ClientAnalysisRecord[]> => this.listDir('analyses', normalizeAnalysis)
  saveAnalysis = (a: ClientAnalysisRecord): Promise<ClientAnalysisRecord> =>
    this.saveInDir('analyses', a, normalizeAnalysis)
  removeAnalysis = (id: string): Promise<void> => this.removeFromDir('analyses', id)
  listRetroReports = (): Promise<RetroReport[]> => this.listDir('retroreports', normalizeRetroReport)
  saveRetroReport = (r: RetroReport): Promise<RetroReport> =>
    this.saveInDir('retroreports', r, normalizeRetroReport)
  removeRetroReport = (id: string): Promise<void> => this.removeFromDir('retroreports', id)
  /** Diagnosi AI di un job, salvata per poterla rivedere senza richiamare l'AI. */
  getJobDiagnosis = async (jobId: number): Promise<JobDiagnosisRecord | null> => {
    const raw = await this.readJson<Partial<JobDiagnosisRecord>>(
      this.file('jobdiagnoses', `${diagnosisId(jobId)}.json`),
    )
    return raw ? normalizeDiagnosisRecord(raw) : null
  }
  saveJobDiagnosis = (d: JobDiagnosisRecord): Promise<JobDiagnosisRecord> =>
    this.saveInDir('jobdiagnoses', d, normalizeDiagnosisRecord)
  listDiagrams = (): Promise<Diagram[]> => this.listDir('diagrams', normalizeDiagram)
  saveDiagram = (diagram: Diagram): Promise<Diagram> => this.saveInDir('diagrams', diagram, normalizeDiagram)
  removeDiagram = (id: string): Promise<void> => this.removeFromDir('diagrams', id)
  listAlarms = (): Promise<Alarm[]> => this.listDir('alarms', normalizeAlarm)
  saveAlarm = (alarm: Alarm): Promise<Alarm> => this.saveInDir('alarms', alarm, normalizeAlarm)
  removeAlarm = (id: string): Promise<void> => this.removeFromDir('alarms', id)

  listBrowserSites = (): Promise<BrowserSite[]> => this.listDir('browsersites', normalizeBrowserSite)
  saveBrowserSite = (s: BrowserSite): Promise<BrowserSite> =>
    this.saveInDir('browsersites', s, normalizeBrowserSite)
  removeBrowserSite = (id: string): Promise<void> => this.removeFromDir('browsersites', id)
  listBookmarks = (): Promise<BrowserSite[]> => this.listDir('browserbookmarks', normalizeBrowserSite)
  saveBookmark = (b: BrowserSite): Promise<BrowserSite> =>
    this.saveInDir('browserbookmarks', b, normalizeBrowserSite)
  removeBookmark = (id: string): Promise<void> => this.removeFromDir('browserbookmarks', id)

  listTimers = (): Promise<CountdownTimer[]> => this.listDir('timers', normalizeTimer)
  saveTimer = (t: CountdownTimer): Promise<CountdownTimer> => this.saveInDir('timers', t, normalizeTimer)
  removeTimer = (id: string): Promise<void> => this.removeFromDir('timers', id)

  listGitRepos = (): Promise<GitRepo[]> => this.listDir('gitrepos', normalizeGitRepo)
  saveGitRepo = (r: GitRepo): Promise<GitRepo> => this.saveInDir('gitrepos', r, normalizeGitRepo)
  removeGitRepo = (id: string): Promise<void> => this.removeFromDir('gitrepos', id)

  listSnippets = (): Promise<Snippet[]> => this.listDir('snippets', normalizeSnippet)
  saveSnippet = (snippet: Snippet): Promise<Snippet> => this.saveInDir('snippets', snippet, normalizeSnippet)
  removeSnippet = (id: string): Promise<void> => this.removeFromDir('snippets', id)

  listPrompts = (): Promise<Prompt[]> => this.listDir('prompts', normalizePrompt)
  savePrompt = (prompt: Prompt): Promise<Prompt> => this.saveInDir('prompts', prompt, normalizePrompt)
  removePrompt = (id: string): Promise<void> => this.removeFromDir('prompts', id)

  listMailAccounts = (): Promise<MailAccount[]> => this.listDir('mailaccounts', normalizeMailAccount)
  saveMailAccount = (account: MailAccount): Promise<MailAccount> =>
    this.saveInDir('mailaccounts', account, normalizeMailAccount)
  removeMailAccount = (id: string): Promise<void> => this.removeFromDir('mailaccounts', id)

  listMailMessages = (): Promise<MailMessage[]> => this.listDir('mailmessages', normalizeMailMessage)
  saveMailMessage = (message: MailMessage): Promise<MailMessage> =>
    this.saveInDir('mailmessages', message, normalizeMailMessage)
  removeMailMessage = (id: string): Promise<void> => this.removeFromDir('mailmessages', id)
  listContacts = (): Promise<Contact[]> => this.listDir('contacts', normalizeContact)
  saveContact = (contact: Contact): Promise<Contact> => this.saveInDir('contacts', contact, normalizeContact)
  removeContact = (id: string): Promise<void> => this.removeFromDir('contacts', id)

  listMeetingProjects = (): Promise<ProjectMeetings[]> =>
    this.listDir('meetingprojects', normalizeProjectMeetings)
  saveMeetingProject = (pm: ProjectMeetings): Promise<ProjectMeetings> =>
    this.saveInDir('meetingprojects', pm, normalizeProjectMeetings)

  listRequests = (): Promise<ApiRequest[]> => this.listDir('requests', normalizeApiRequest)
  saveRequest = (request: ApiRequest): Promise<ApiRequest> =>
    this.saveInDir('requests', request, normalizeApiRequest)
  removeRequest = (id: string): Promise<void> => this.removeFromDir('requests', id)

  listApiCollections = (): Promise<ApiCollection[]> => this.listDir('apicollections', normalizeCollection)
  saveApiCollection = (collection: ApiCollection): Promise<ApiCollection> =>
    this.saveInDir('apicollections', collection, normalizeCollection)
  removeApiCollection = (id: string): Promise<void> => this.removeFromDir('apicollections', id)

  listApiResponses = (): Promise<ApiSavedResponse[]> => this.listDir('apiresponses', normalizeSavedResponse)
  /** Salva (o sostituisce) l'ultima risposta di una richiesta. */
  saveApiResponse = (response: Omit<ApiSavedResponse, 'updatedAt'>): Promise<ApiSavedResponse> =>
    this.saveInDir('apiresponses', { ...response, updatedAt: '' }, normalizeSavedResponse)
  removeApiResponse = (id: string): Promise<void> => this.removeFromDir('apiresponses', id)

  listApiMocks = (): Promise<ApiMock[]> => this.listDir('apimocks', normalizeMock)
  saveApiMock = (mock: ApiMock): Promise<ApiMock> => this.saveInDir('apimocks', mock, normalizeMock)
  removeApiMock = (id: string): Promise<void> => this.removeFromDir('apimocks', id)

  listApiEnvironments = (): Promise<ApiEnvironment[]> => this.listDir('apienvs', normalizeEnvironment)
  saveApiEnvironment = (environment: ApiEnvironment): Promise<ApiEnvironment> =>
    this.saveInDir('apienvs', environment, normalizeEnvironment)
  removeApiEnvironment = (id: string): Promise<void> => this.removeFromDir('apienvs', id)

  listSqlConnections = (): Promise<SqlConnection[]> => this.listDir('sqlconn', normalizeConnection)
  saveSqlConnection = (c: SqlConnection): Promise<SqlConnection> =>
    this.saveInDir('sqlconn', c, normalizeConnection)
  removeSqlConnection = (id: string): Promise<void> => this.removeFromDir('sqlconn', id)

  listSqlCsv = (): Promise<SqlCsvFile[]> => this.listDir('sqlcsv', normalizeCsvFile)
  saveSqlCsv = (f: SqlCsvFile): Promise<SqlCsvFile> => this.saveInDir('sqlcsv', f, normalizeCsvFile)
  removeSqlCsv = (id: string): Promise<void> => this.removeFromDir('sqlcsv', id)

  listSqlQueries = (): Promise<SqlQuery[]> => this.listDir('sqlqueries', normalizeSqlQuery)
  saveSqlQuery = (q: SqlQuery): Promise<SqlQuery> => this.saveInDir('sqlqueries', q, normalizeSqlQuery)
  removeSqlQuery = (id: string): Promise<void> => this.removeFromDir('sqlqueries', id)

  // ───────── Chat con l'AI ─────────

  private chatPath(id: string): string {
    if (!ID_PATTERN.test(id)) throw new Error(`ID conversazione non valido: ${id}`)
    return this.file('chats', `${id}.json`)
  }

  /** File vecchio o malformato: si tiene quello che è leggibile, il resto diventa vuoto. */
  private normalizeChat(raw: Partial<ChatFile> | null | undefined, id: string): ChatFile {
    const base = emptyChat(id)
    if (!raw || typeof raw !== 'object') return base
    const messages = (Array.isArray(raw.messages) ? raw.messages : []).filter(
      (m): m is ChatMessage =>
        !!m &&
        typeof m.id === 'string' &&
        typeof m.content === 'string' &&
        (m.role === 'user' || m.role === 'assistant'),
    )
    const updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : base.updatedAt
    return {
      schemaVersion: 1,
      id,
      title: typeof raw.title === 'string' ? raw.title : '',
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : updatedAt,
      summary: typeof raw.summary === 'string' ? raw.summary : '',
      ...(raw.sources ? { sources: normalizeSources(raw.sources) } : {}),
      ...(raw.picks ? { picks: normalizePicks(raw.picks) } : {}),
      ...(Array.isArray(raw.attachments) && raw.attachments.length
        ? { attachments: normalizeAttachments(raw.attachments) }
        : {}),
      messages,
      updatedAt,
    }
  }

  /** La vecchia chat unica (chat.json) diventa la prima conversazione dell'elenco. */
  private async migrateLegacyChat(): Promise<void> {
    const legacy = this.file('chat.json')
    const raw = await this.readJson<Partial<ChatFile>>(legacy)
    if (!raw) return
    const old = this.normalizeChat(raw, newId())
    if (old.messages.length > 0 || old.summary) {
      const first = old.messages.find((m) => m.role === 'user')
      await this.writeChat({
        ...old,
        title: first ? chatTitle(first.content) : 'Conversazione precedente',
      })
    }
    await this.backupOnce(legacy)
    await fs.rm(legacy, { force: true })
  }

  /** Tutte le conversazioni, dalla più recente. */
  async listChats(): Promise<ChatFile[]> {
    await this.migrateLegacyChat()
    let files: string[] = []
    try {
      files = (await fs.readdir(this.file('chats'))).filter((f) => f.endsWith('.json'))
    } catch {
      return []
    }
    const chats = await Promise.all(
      files
        .filter((f) => ID_PATTERN.test(f.slice(0, -5)))
        .map(async (f) => {
          const id = f.slice(0, -5)
          return this.normalizeChat(await this.readJson<Partial<ChatFile>>(this.file('chats', f)), id)
        }),
    )
    return chats.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }

  /** Una conversazione; null se non esiste. Un file malformato dà una conversazione vuota. */
  async readChat(id: string): Promise<ChatFile | null> {
    const target = this.chatPath(id)
    try {
      await fs.access(target)
    } catch {
      return null
    }
    return this.normalizeChat(await this.readJson<Partial<ChatFile>>(target), id)
  }

  async writeChat(chat: ChatFile): Promise<void> {
    await this.writeJson(this.chatPath(chat.id), chat)
  }

  async removeChat(id: string): Promise<void> {
    await this.backupOnce(this.chatPath(id))
    await fs.rm(this.chatPath(id), { force: true })
  }

  // ───────── Tutto insieme ─────────

  async loadAll(): Promise<DataSnapshot> {
    const [
      settings,
      projects,
      sprints,
      tasks,
      estimates,
      notes,
      documents,
      docFolders,
      emails,
      snippets,
      prompts,
      mailAccounts,
      mailMessages,
      contacts,
      requests,
      weeks,
    ] = await Promise.all([
      this.readSettings(),
      this.readCollection('projects'),
      this.readCollection('sprints'),
      this.readCollection('tasks'),
      this.readCollection('estimates'),
      this.listNotes(),
      this.listDocuments(),
      this.listDocFolders(),
      this.listEmails(),
      this.listSnippets(),
      this.listPrompts(),
      this.listMailAccounts(),
      this.listMailMessages(),
      this.listContacts(),
      this.listRequests(),
      this.listWeeks(),
    ])
    return {
      settings: toPublicSettings(settings),
      projects,
      sprints,
      tasks,
      estimates,
      notes,
      documents,
      docFolders,
      emails,
      snippets,
      prompts,
      mailAccounts,
      mailMessages,
      contacts,
      requests,
      weeks,
    }
  }
}

function normalizeWeek(value: Partial<WeekPlannerData>): WeekPlannerData {
  return {
    projects: Array.isArray(value.projects)
      ? value.projects.map((project) => ({
          ...project,
          ...(project.taskIds === undefined ? {} : { taskIds: normalizeTaskIds(project.taskIds) }),
          ...(project.items === undefined ? {} : { items: normalizeWeekItems(project.items) }),
        }))
      : [],
    events: Array.isArray(value.events) ? value.events : [],
    declinedFixed: Array.isArray(value.declinedFixed) ? value.declinedFixed : [],
    fixedEdits: normalizeFixedEdits(value.fixedEdits),
    planAlerts: Array.isArray(value.planAlerts) ? value.planAlerts : [],
    retrospective: { nextWeek: value.retrospective?.nextWeek ?? '' },
  }
}
