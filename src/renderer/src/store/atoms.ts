import { DEFAULT_BAR } from '@shared/bar'
import { DEFAULT_GIT_SETTINGS } from '@shared/git'
import { DEFAULT_MASCOT } from '@shared/mascot'
import { DEFAULT_SETTINGS } from '@shared/planner/scheduler'
import { DEFAULT_SHORTCUTS } from '@shared/shortcuts'
import { DEFAULT_TRANSCRIBE_SETTINGS } from '@shared/transcribe'
import { DEFAULT_TRAY } from '@shared/tray'
import type {
  ApiRequest,
  Contact,
  Doc,
  DocFolder,
  EmailDraft,
  Estimate,
  MailAccount,
  MailMessage,
  Note,
  PlannerData,
  Project,
  Prompt,
  PublicSettings,
  QuickTask,
  Snippet,
  Sprint,
  Task,
} from '@shared/types'
import { DEFAULT_REMINDERS } from '@shared/types'
import { atom } from 'jotai'

export const loadedAtom = atom(false)

export const projectsAtom = atom<Project[]>([])
export const sprintsAtom = atom<Sprint[]>([])
export const tasksAtom = atom<Task[]>([])
export const estimatesAtom = atom<Estimate[]>([])
export const quickTasksAtom = atom<QuickTask[]>([])
export const notesAtom = atom<Note[]>([])
export const docsAtom = atom<Doc[]>([])
export const docFoldersAtom = atom<DocFolder[]>([])
export const emailsAtom = atom<EmailDraft[]>([])
export const snippetsAtom = atom<Snippet[]>([])
export const promptsAtom = atom<Prompt[]>([])
export const mailAccountsAtom = atom<MailAccount[]>([])
/** Ultimo controllo automatico della posta (ms dall'epoca, 0 = mai): serve al countdown nelle impostazioni. */
export const mailLastSyncAtom = atom<number>(0)
export const mailMessagesAtom = atom<MailMessage[]>([])
export const contactsAtom = atom<Contact[]>([])
export const requestsAtom = atom<ApiRequest[]>([])

export const settingsAtom = atom<PublicSettings>({
  ai: { hasKey: false, model: '', systemPrompt: '', monthlyTokenBudget: 0 },
  git: DEFAULT_GIT_SETTINGS,
  bar: DEFAULT_BAR,
  planner: DEFAULT_SETTINGS,
  reminders: DEFAULT_REMINDERS,
  shortcuts: DEFAULT_SHORTCUTS,
  tray: DEFAULT_TRAY,
  autoUpdate: true,
  mailImages: true,
  retrospectiveAlertWeek: '',
  transcribe: DEFAULT_TRANSCRIBE_SETTINGS,
  mascot: DEFAULT_MASCOT,
})

/** Calendario: impostazioni del planner + settimane. Persistito come settings.json + calendar/<lunedì>.json. */
export const plannerDataAtom = atom<PlannerData>({
  settings: DEFAULT_SETTINGS,
  weeks: {},
  retrospectiveAlertWeek: '',
})

export type View =
  | 'attachments'
  | 'clipboard'
  | 'music'
  | 'diagrams'
  | 'prompts'
  | 'dashboard'
  | 'board'
  | 'chat'
  | 'estimates'
  | 'work'
  | 'planner'
  | 'alarms'
  | 'meetings'
  | 'notes'
  | 'tools'
  | 'docs'
  | 'email'
  | 'code'
  | 'api'
  | 'sql'
  | 'git'
  | 'claude'
  | 'ide'
  | 'terminal'
  | 'browser'
  | 'planning'
  | 'backup'
  | 'settings'
  | 'trash'
export const viewAtom = atom<View>('dashboard')

/** Quando impostato, la vista "work" apre quel task. */
export const focusTaskAtom = atom<string | null>(null)

/** Bozza di task nuovo da aprire nel form (es. dalla scheda Issue): la consuma WorkView, non viene salvata da sola. */
export const newTaskDraftAtom = atom<Task | null>(null)

/** Nuovo elemento da aprire entrando in una sezione (dal «+» della sidebar): la consuma la vista che lo crea. */
export type PendingCreate = 'task' | 'project' | 'sprint' | 'event' | 'alarm'
export const pendingCreateAtom = atom<PendingCreate | null>(null)

/** Aperture richieste dalla ricerca globale (le consumano le rispettive viste). */
export const focusNoteAtom = atom<string | null>(null)
export const focusDocAtom = atom<string | null>(null)
/** La cattura appena salvata, da evidenziare negli Allegati. */
export const focusAttachmentAtom = atom<string | null>(null)
/** Categoria da aprire entrando in Impostazioni (Allegati e Cestino ci stanno dentro); poi torna null. */
export type SettingsCategory =
  | 'appearance'
  | 'general'
  | 'sidebar'
  | 'bar'
  | 'browser'
  | 'notifications'
  | 'shortcuts'
  | 'calendar'
  | 'ai'
  | 'email'
  | 'transcribe'
  | 'git'
  | 'data'
  | 'attachments'
  | 'trash'
export const settingsCategoryAtom = atom<SettingsCategory | null>(null)
/** Bozza email da aprire quando si entra nella sezione Email (da ricerca globale). */
export const focusEmailAtom = atom<string | null>(null)
export const emailTabAtom = atom<'posta' | 'bozze' | 'rubrica'>('posta')
/** Email selezionata in Posta: resta anche se la vista si ricarica. */
export const selectedMailIdAtom = atom<string | null>(null)
/** Prompt da aprire quando si entra nella sezione (da ricerca globale). */
export const focusPromptAtom = atom<string | null>(null)

/** Snippet e richieste da aprire quando si entra nella rispettiva sezione (da ricerca globale). */
export const focusSnippetAtom = atom<string | null>(null)
export const focusRequestAtom = atom<string | null>(null)
/** Domanda arrivata dalla cattura rapida: l'assistente la invia in una nuova conversazione. */
export const pendingAskAtom = atom<string | null>(null)

/** Un risultato di «Codice» in Ctrl+K: l'IDE apre il file in quella cartella e seleziona la corrispondenza. */
export const pendingIdeOpenAtom = atom<{
  root: string
  path: string
  start: number
  end: number
} | null>(null)

/** File aperti nell'IDE (una scheda ciascuno): restano, con le modifiche non salvate, anche cambiando sezione. */
export const ideFilesAtom = atom<{ root: string; path: string; content: string; original: string }[]>([])

/** Scheda attiva dell'IDE (percorso relativo del file). */
export const ideActiveAtom = atom<string | null>(null)
/** IDE a schermo intero: nasconde la barra delle sezioni e lascia tutto lo spazio all'editor. */
export const ideFullscreenAtom = atom(false)
/** Pannello Claude a destra dell'IDE aperto: resta aperto anche cambiando sezione (le istanze continuano a girare). */
export const ideClaudeOpenAtom = atom(false)
/** Claude a schermo intero: stessa logica dell'IDE, solo nella sezione Claude. */
export const claudeFullscreenAtom = atom(false)
/** Cartella del planning aperto: cambiando sezione si ritrova dov'era. */
export const openPlanningAtom = atom<string | null>(null)
/** Strumento da aprire entrando in Strumenti (dall'elenco dei terminali aperti). */
export const pendingToolAtom = atom<string | null>(null)
/** Repo di cui mostrare gli script entrando in Git (dall'elenco dei terminali aperti). */
export const pendingScriptsAtom = atom<string | null>(null)
export const focusEstimateAtom = atom<string | null>(null)
export const focusProjectAtom = atom<string | null>(null)
export const searchOpenAtom = atom(false)

export interface Toast {
  id: string
  kind: 'info' | 'success' | 'error'
  text: string
}
export const toastsAtom = atom<Toast[]>([])

/** Stato dell'ultima operazione di backup: resta anche se si cambia sezione (la password si vede una volta sola). */
export interface ArchiveJob {
  kind: 'compress' | 'extract'
  busy: boolean
  /** 0-100. */
  progress: number
  error: string | null
  compressed: import('@shared/archive').CompressResult | null
  extracted: import('@shared/archive').ExtractResult | null
}
export const archiveJobAtom = atom<ArchiveJob | null>(null)
