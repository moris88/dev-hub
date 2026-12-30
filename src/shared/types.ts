import type { BarSettings } from './bar'
import type { GitSettings } from './git'
import type { MascotSettings } from './mascot'
import type {
  CalendarEvent,
  FixedEdit,
  PlannerProject,
  Settings as PlannerSettings,
} from './planner/scheduler'
import type { ShortcutSettings } from './shortcuts'
import type { TranscribeSettings } from './transcribe'
import type { TraySettings } from './tray'

export type {
  EventType,
  ProjectPriority as PlannerPriority,
} from './planner/scheduler'
export type { CalendarEvent, PlannerProject, PlannerSettings }

// ───────────── Task, progetti, sprint ─────────────

export type Priority = 'low' | 'medium' | 'high' | 'urgent'
export type Status =
  'backlog' | 'todo' | 'progress' | 'review' | 'testing' | 'blocked' | 'paused' | 'done' | 'archived'
export type ProjectStatus = 'active' | 'paused' | 'completed' | 'archived'
export type SprintStatus = 'planning' | 'active' | 'completed' | 'cancelled'

export interface SubTask {
  id: string
  title: string
  completed: boolean
  completedAt: string | null
  priority?: Priority
  status?: Status
}

export interface Comment {
  id: string
  text: string
  createdAt: string
}

/** File allegato a un task; il contenuto sta in attachments/<idTask>/ nella cartella dati. */
export interface Attachment {
  id: string
  name: string
  mime: string
  size: number
  addedAt: string
}

/** Intervallo di lavoro registrato su un task; `end` null = cronometro in corso. */
export interface TimeEntry {
  id: string
  start: string
  end: string | null
}

export interface Recurrence {
  every: 'daily' | 'weekly' | 'monthly'
  /** Ogni quanti giorni/settimane/mesi (>= 1). */
  interval: number
  /** Solo per 'daily': salta sabato e domenica. */
  workdaysOnly?: boolean
}

export const MAX_ATTACHMENT_BYTES = 50 * 1024 * 1024

export const isImageAttachment = (a: Pick<Attachment, 'mime' | 'name'>): boolean =>
  /^image\/(png|jpe?g|gif|webp|bmp|avif|svg\+xml)$/.test(a.mime) ||
  /\.(png|jpe?g|gif|webp|bmp|avif|svg)$/i.test(a.name)

export interface Task {
  id: string
  title: string
  /** Markdown */
  description: string
  completed: boolean
  createdAt: string
  updatedAt: string | null
  completedAt: string | null
  dueDate: string | null
  notify: boolean
  priority: Priority
  status: Status
  subtasks: SubTask[]
  tags: string[]
  comments: Comment[]
  attachments: Attachment[]
  timeEntries: TimeEntry[]
  recurrence: Recurrence | null
  projectId: string | null
  sprintId: string | null
  /** Ore stimate (in minuti): alimentano il piano settimanale. */
  estimateMinutes: number | null
  /** Nota da cui il task è nato. */
  noteId: string | null
  /** Stima AI da cui il task è nato. */
  estimateId: string | null
  /** Issue GitHub da correggere (il ramo è `fix/issue-N-…`). */
  githubIssue: IssueLink | null
  deletedAt: string | null
}

/** Issue collegata a un task: `repoId` è la repo Git locale in cui sta il ramo. */
export interface IssueLink {
  repoId: string
  number: number
  title: string
  url: string
}

export interface Project {
  id: string
  name: string
  description: string
  color: string
  status: ProjectStatus
  tags: string[]
  /** Cartella della repo Git collegata: i task del progetto la aprono in Git. */
  repoPath?: string | null
  /** Stima da cui nasce il progetto (se è stato creato o collegato da «Stime e Analisi»). */
  estimateId?: string | null
  createdAt: string
  updatedAt: string | null
  deletedAt: string | null
}

export interface Sprint {
  id: string
  name: string
  color: string
  description: string
  startDate: string | null
  dueDate: string | null
  status: SprintStatus
  projectId: string
  estimateId: string | null
  createdAt: string
  updatedAt: string | null
  deletedAt: string | null
}

// ───────────── Note adesive ─────────────

export const NOTE_COLORS = ['sand', 'mint', 'sky', 'rose', 'lavender'] as const
export type NoteColor = (typeof NOTE_COLORS)[number]

/** Documento Markdown scritto dall'utente (sezione Documenti). */
export interface Doc {
  id: string
  title: string
  content: string
  tags: string[]
  /** Immagini e file del documento: il contenuto sta in attachments/<idDocumento>/, nel testo `devhub-att:<id>/<file>`. */
  attachments: Attachment[]
  createdAt: string
  updatedAt: string
  /** Se valorizzato il documento è nel cestino. */
  deletedAt: string | null
  /** Cartella (solo organizzazione visiva, non sul disco); null = senza cartella. */
  folderId: string | null
}

/** Cartella dei documenti: un file `docfolders/<id>.json`. Piatta, non cambia nulla sul disco. */
export interface DocFolder {
  id: string
  name: string
  createdAt: string
  updatedAt: string
}

/** Bozza di email: contesto, testo, parametri di scrittura e risultato dell'AI (sezione Email). */
/** Destinatari di una risposta a un'email ricevuta, conservati con la bozza per non perderli. */
export interface EmailReplyRef {
  accountId: string | null
  to: string
  cc: string
  subject: string
  replyToMessageId: string | null
}

export interface EmailDraft {
  id: string
  title: string
  tags: string[]
  /** Email ricevuta o conversazione a cui si risponde. */
  context: string
  /** `refine`: rifinisce la bozza scritta; `write`: scrive da zero seguendo le istruzioni. */
  mode: 'refine' | 'write'
  draft: string
  instructions: string
  persona: string
  tone: string
  detail: string
  language: string
  structure: string
  keywords: string
  generateSubject: boolean
  subject: string
  /** Email prodotta dall'AI, in Markdown. */
  result: string
  /** Modalità che ha prodotto `result` (per rigenerare nello stesso modo). */
  resultSource: 'refine' | 'write' | null
  createdAt: string
  updatedAt: string
  /** Se valorizzato la bozza è nel cestino. */
  deletedAt: string | null
  /** Risposta a un'email ricevuta: destinatari e filo della conversazione. */
  reply: EmailReplyRef | null
}

export interface Note {
  id: string
  title: string
  /** Markdown */
  content: string
  color: NoteColor
  tags: string[]
  /** 'YYYY-MM-DD' */
  dueDate: string | null
  pinned: boolean
  /** Task creato a partire dalla nota. */
  taskId: string | null
  /** File allegati: il contenuto sta in attachments/<idNota>/ nella cartella dati. */
  attachments: Attachment[]
  createdAt: string
  updatedAt: string
  /** Nel cestino finché non viene eliminata definitivamente. */
  deletedAt: string | null
}

// ───────────── Stime AI ─────────────

export type Scope = 'Frontend' | 'Backend' | 'Full-stack'
export type ProjectType = 'new' | 'existing'
export type ExperienceLevel = 'beginner' | 'intermediate' | 'experienced'

/** A cosa serve un file allegato alla stima. */
export type EstimateFileField = 'existingContext' | 'requirements' | 'notes' | 'similarEstimate'

/** File (.md, .txt o .pdf) dato all'AI come contesto di un campo, o come stima precedente molto simile. */
export interface EstimateFile extends Attachment {
  field: EstimateFileField
}

export interface EstimateInput {
  techStack: string
  scope: Scope
  projectType: ProjectType
  experienceLevel: ExperienceLevel
  /** Testing, buffer e richieste di modifica si includono con una casella: se mancano (stime vecchie) valgono come inclusi. */
  testingEnabled?: boolean
  testingPercentage: number
  bufferEnabled?: boolean
  bufferPercentage: number
  changeRequestEnabled?: boolean
  changeRequestPercentage: number
  /** Percentuale di lavoro svolta con l'AI: riduce le ore di sviluppo. */
  aiPercentage?: number
  requirements: string
  notes: string
  existingContext: string
  /** Testo di stime precedenti da tenere come riferimento. */
  previousEstimates: string
  /** Cartella degli allegati (attachments/<sourceId>/): l'id della stima. */
  sourceId?: string
  files?: EstimateFile[]
}

export interface EstimateTask {
  id: string
  title: string
  description: string
  hours: number
  area: string
}

export interface EstimateSprint {
  name: string
  goal: string
  outcome: string
  /** 1 = prima settimana */
  weekNumber: number
  durationWeeks: number
  taskIds: string[]
}

export interface EstimateResult {
  objective: string
  classification: string
  complexity: string
  features: string[]
  tasks: EstimateTask[]
  bufferHours: number
  changeRequestHours: number
  totalHours: number
  totalDays: number
  assumptions: string[]
  risks: string[]
  sprints: EstimateSprint[]
}

export interface Estimate {
  id: string
  name: string
  projectId: string | null
  input: EstimateInput
  result: EstimateResult
  model: string
  createdAt: string
  updatedAt: string
  /** Sprint creati da questa stima (vuoto se non ancora applicata). */
  appliedSprintIds: string[]
  /** Versione precedente all'ultima modifica con AI (per annullarla). */
  previousResult?: EstimateResult | null
  /** Richieste di modifica fatte all'AI, dalla più vecchia. */
  revisions?: { at: string; instruction: string }[]
  deletedAt: string | null
}

// ───────────── Calendario ─────────────

export interface WeekPlannerData {
  /** Progetti attivi in questa settimana con budget/durata (id = id del Project). */
  projects: PlannerProject[]
  events: CalendarEvent[]
  declinedFixed: string[]
  /** Modifiche alle singole occorrenze degli obbligatori (id occorrenza → modifica). */
  fixedEdits?: Record<string, FixedEdit>
  planAlerts: string[]
  retrospective: { nextWeek: string }
}

export interface PlannerData {
  settings: PlannerSettings
  /** Chiave: lunedì della settimana ('YYYY-MM-DD'). */
  weeks: Record<string, WeekPlannerData>
  retrospectiveAlertWeek: string
}

// ───────────── Impostazioni ─────────────

/** Promemoria nativi di Windows e cattura rapida con scorciatoia globale. */
export interface ReminderSettings {
  /** Notifiche per scadenze dei task (con «Avvisami»), delle note con scadenza e per le call. */
  enabled: boolean
  /** Quanti minuti prima di una call/meeting mandare l'avviso. */
  meetingLeadMinutes: number
  /** Ora (0-23) a cui avvisare le scadenze con solo la data. */
  dueHour: number
  quickCapture: boolean
  /** Accelerator di Electron, es. «CommandOrControl+Alt+N». */
  quickShortcut: string
}

export const DEFAULT_REMINDERS: ReminderSettings = {
  enabled: true,
  meetingLeadMinutes: 5,
  dueHour: 9,
  quickCapture: true,
  quickShortcut: 'CommandOrControl+Alt+N',
}

export interface AppSettings {
  schemaVersion: 1
  ai: {
    apiKey: string
    model: string
    systemPrompt: string
    monthlyTokenBudget: number
    /** Server LM Studio (motore «lmstudio»): indirizzo, modello caricato e finestra di contesto in token. */
    lmStudioUrl: string
    lmStudioModel: string
    lmStudioContextTokens: number
    /** Modello GGUF del motore «llama» (nome file nella cartella dei modelli; vuoto = predefinito). */
    llamaModelFile: string
    /** Finestra di contesto del motore integrato, in token (scelta dall'utente). */
    llamaContextTokens: number
    /** Tempo massimo per risposta dei motori locali, in minuti (scelto dall'utente). */
    localTimeoutMinutes: number
  }
  git: GitSettings
  planner: PlannerSettings
  reminders: ReminderSettings
  /** Scorciatoie da tastiera dell'app (Impostazioni → Scorciatoie). */
  shortcuts: ShortcutSettings
  /** Voci del menu dell'icona nell'area di notifica. */
  tray: TraySettings
  /** Controlla e scarica gli aggiornamenti dalle release GitHub. */
  autoUpdate: boolean
  /** Scarica con la posta le immagini incorporate nelle email (le remote non si caricano mai). */
  mailImages: boolean
  retrospectiveAlertWeek: string
  /** Modello e lingua della trascrizione delle riunioni (motore locale). */
  transcribe: TranscribeSettings
  /** Robottino della barra laterale: movimento e notifiche. */
  mascot: MascotSettings
  /** Barra di sistema sempre in primo piano (Impostazioni → Barra). */
  bar: BarSettings
}

/** Impostazioni viste dal renderer: la chiave API non esce mai dal main. */
export interface PublicSettings {
  ai: {
    hasKey: boolean
    model: string
    systemPrompt: string
    monthlyTokenBudget: number
    lmStudioUrl: string
    lmStudioModel: string
    lmStudioContextTokens: number
    /** Modello GGUF del motore «llama» (nome file nella cartella dei modelli; vuoto = predefinito). */
    llamaModelFile: string
    /** Finestra di contesto del motore integrato, in token (scelta dall'utente). */
    llamaContextTokens: number
    /** Tempo massimo per risposta dei motori locali, in minuti (scelto dall'utente). */
    localTimeoutMinutes: number
  }
  git: GitSettings
  planner: PlannerSettings
  reminders: ReminderSettings
  shortcuts: ShortcutSettings
  tray: TraySettings
  autoUpdate: boolean
  mailImages: boolean
  retrospectiveAlertWeek: string
  transcribe: TranscribeSettings
  /** Robottino della barra laterale: movimento e notifiche. */
  mascot: MascotSettings
  bar: BarSettings
}

export interface SettingsPatch {
  aiApiKey?: string
  aiModel?: string
  /** Istruzioni di sistema inviate a ogni richiesta AI (stringa vuota = nessuna). */
  aiSystemPrompt?: string
  /** Tetto mensile di token come avviso (0 = nessun tetto). */
  aiMonthlyTokenBudget?: number
  aiLmStudioUrl?: string
  aiLmStudioModel?: string
  aiLmStudioContextTokens?: number
  aiLlamaModelFile?: string
  aiLlamaContextTokens?: number
  aiLocalTimeoutMinutes?: number
  git?: GitSettings
  planner?: PlannerSettings
  reminders?: ReminderSettings
  shortcuts?: ShortcutSettings
  tray?: TraySettings
  autoUpdate?: boolean
  mailImages?: boolean
  transcribe?: TranscribeSettings
  mascot?: MascotSettings
  bar?: BarSettings
  retrospectiveAlertWeek?: string
}

/** Snippet di codice JavaScript eseguibile con Node (sezione Codice). */
export interface Snippet {
  id: string
  title: string
  tags: string[]
  code: string
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export type PromptKind = 'review' | 'estimate' | 'email' | 'document' | 'debug' | 'summary' | 'other'

/** Prompt della sezione Prompt: testo con variabili {{nome}}, salvato come un file per prompt. */
export interface Prompt {
  id: string
  title: string
  kind: PromptKind
  tags: string[]
  text: string
  /** Variabili dichiarate: devono coincidere con quelle usate nel testo (altrimenti c'è un avviso). */
  variables: string[]
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS'
export type BodyType = 'none' | 'json' | 'text' | 'form'
export type AuthType = 'none' | 'bearer' | 'basic'

/** Riga chiave/valore di parametri, header e campi form; `enabled` = inclusa nella richiesta. */
export interface KeyValue {
  id: string
  key: string
  value: string
  enabled: boolean
}

/** Richiesta HTTP salvata (sezione API). */
export interface ApiRequest {
  id: string
  title: string
  tags: string[]
  /** Collezione di appartenenza (`apicollections/<id>.json`); null = non assegnata. */
  collectionId: string | null
  method: HttpMethod
  url: string
  params: KeyValue[]
  /** Valori delle variabili di percorso (`:id` nell'URL): `key` è il nome senza i due punti. */
  pathVars: KeyValue[]
  headers: KeyValue[]
  bodyType: BodyType
  body: string
  /** Campi di un body `application/x-www-form-urlencoded`. */
  form: KeyValue[]
  auth: { type: AuthType; token: string; username: string; password: string }
  timeoutSec: number
  followRedirects: boolean
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

/** Coppia chiave/valore di una collezione o di un environment (variabili `{{nome}}`). */
export type ApiVariable = KeyValue

/** Collezione di richieste API (`apicollections/<id>.json`). `baseUrl` è disponibile come variabile `{{baseUrl}}`. */
export interface ApiCollection {
  id: string
  name: string
  description: string
  baseUrl: string
  variables: ApiVariable[]
  createdAt: string
  updatedAt: string
}

/** Ultima risposta ricevuta per una richiesta, salvata su disco (`apiresponses/<id>.json`, id = id della richiesta). */
export interface ApiSavedResponse {
  id: string
  status: number
  statusText: string
  contentType: string
  /** Corpo testuale, tagliato a `MAX_SAVED_BODY` caratteri (vuoto per i contenuti binari). */
  body: string
  truncated: boolean
  updatedAt: string
}

/** Risposta d'errore di una route, scelta con `?mock_error=<stato>` o con l'header `X-Mock-Error`. */
export interface MockError {
  id: string
  status: number
  contentType: string
  body: string
}

/** Endpoint simulato: metodo, percorso (`/users/:id`), risposta, ritardo e errori. */
export interface MockRoute {
  id: string
  enabled: boolean
  method: HttpMethod
  path: string
  status: number
  contentType: string
  headers: ApiVariable[]
  body: string
  delayMs: number
  errors: MockError[]
}

/** Mock di una collezione: raggiungibile su `http://127.0.0.1:<porta>/<slug>` (un indirizzo per collezione). */
export interface ApiMock {
  id: string
  name: string
  collectionId: string
  slug: string
  cors: boolean
  apiKey: { enabled: boolean; header: string; value: string }
  routes: MockRoute[]
  createdAt: string
  updatedAt: string
}

/** Environment (dev, staging, prod…) con i valori delle variabili `{{nome}}` (`apienvs/<id>.json`). */
export interface ApiEnvironment {
  id: string
  name: string
  variables: ApiVariable[]
  createdAt: string
  updatedAt: string
}

/** Tutto ciò che il renderer carica all'avvio. */
/** Task al volo: solo titolo e descrizione, solo in memoria (si perdono alla chiusura), fuori da calendario e Planner. */
export interface QuickTask {
  id: string
  title: string
  description: string
  createdAt: string
  updatedAt: string
}

export interface DataSnapshot {
  settings: PublicSettings
  projects: Project[]
  sprints: Sprint[]
  tasks: Task[]
  estimates: Estimate[]
  notes: Note[]
  documents: Doc[]
  docFolders: DocFolder[]
  emails: EmailDraft[]
  snippets: Snippet[]
  prompts: Prompt[]
  mailAccounts: MailAccount[]
  mailMessages: MailMessage[]
  contacts: Contact[]
  requests: ApiRequest[]
  weeks: Record<string, WeekPlannerData>
}

export interface CollectionMap {
  projects: Project
  sprints: Sprint
  tasks: Task
  estimates: Estimate
}
export type CollectionName = keyof CollectionMap
export const COLLECTIONS: CollectionName[] = ['projects', 'sprints', 'tasks', 'estimates']

/** Sicurezza della connessione a un server di posta. */
export type MailSecurity = 'ssl' | 'starttls' | 'none'

/** Casella configurata: solo i parametri di connessione. La password sta cifrata fuori dalla cartella dati. */
export interface MailAccount {
  id: string
  name: string
  imapHost: string
  imapPort: number
  imapSecurity: MailSecurity
  smtpHost: string
  smtpPort: number
  smtpSecurity: MailSecurity
  user: string
  lastFetchAt: string | null
  createdAt: string
  updatedAt: string
}

/** Da dove arriva l'email: dalla casella (sola lettura) o da un file .eml importato. */
export type MailSource = 'imap' | 'import'

/** Un'email segnalata: diventa task, nota o documento, e la voce ricorda da dove viene. */
export interface MailLink {
  kind: 'task' | 'note' | 'doc'
  id: string
}

/** Email completa, corpo compreso, salvata su disco. */
/** Ricevuta (INBOX) o inviata (cartella Posta inviata della casella). */
export type MailDirection = 'in' | 'out'

/** Allegato di un'email: il contenuto resta sul server finché non lo scarichi (savedId = copia nell'app). */
export interface MailAttachment {
  name: string
  size: number
  /** Posizione tra gli allegati del messaggio sul server. */
  index: number
  savedId: string | null
}

/** Cartella e UID dell'email sul server. */
export interface MailRemote {
  folder: string
  uid: number
}

export interface MailMessage {
  id: string
  accountId: string | null
  source: MailSource
  direction: MailDirection
  /** Radice della conversazione (primo Message-ID della catena); null per le email scaricate prima dei thread. */
  threadRoot: string | null
  /** Header Message-ID (o un identificativo generato se manca). */
  messageId: string
  from: string
  to: string
  cc: string
  subject: string
  /** ISO 8601, null se l'header Date manca o non è valido. */
  date: string | null
  /** Corpo in testo semplice. */
  text: string
  /** Corpo HTML convertito in Markdown (immagini incorporate come `devhub-att:`); vuoto se l'email non ha HTML o è vecchia. */
  markdown: string
  attachments: MailAttachment[]
  /** Dove sta l'email sul server, per scaricare gli allegati solo al clic (null per le email vecchie). */
  remote: MailRemote | null
  links: MailLink[]
  receivedAt: string
  createdAt: string
  updatedAt: string
  /** Se valorizzato l'email è nel cestino. */
  deletedAt: string | null
  /** true = email in arrivo non ancora aperta; assente nelle email vecchie (già viste). */
  unseen?: boolean
}

/** Contatto della rubrica; `callBack` lo segna come da richiamare. */
export interface Contact {
  id: string
  name: string
  email: string
  phone: string
  company: string
  notes: string
  tags: string[]
  callBack: boolean
  createdAt: string
  updatedAt: string
}
