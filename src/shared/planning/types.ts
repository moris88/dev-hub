/** Sezione Planning: tipi condivisi tra main e interfaccia. */

export type Scenario = 'create' | 'modify' | 'bugfix'
export type StepId = 'context' | 'requirements' | 'survey' | 'plan' | 'todo' | 'execution' | 'closing'
export type Phase = 'idle' | 'generating' | 'awaitingUser' | 'paused' | 'error' | 'completed'
export type DocName = 'PLAN' | 'TODO' | 'ENDING' | 'TESTING' | 'BUGS' | 'CLAUDE' | 'README'
/** In TODO.md: `[ ]`, `[~]`, `[X]`, `[#]`. */
export type TaskStatus = 'todo' | 'running' | 'done' | 'manual'

export interface Requirements {
  functional: string
  nonFunctional: string
  extra: string
}

export interface Survey {
  feasibility: string
  strengths: string[]
  risks: string[]
  impacts: string[]
  approved: boolean
}

export interface PlanningTask {
  id: string
  title: string
  status: TaskStatus
  /** I file modificati dall'ultima esecuzione. */
  files: string[]
  note: string
  /** Riassunto, istruzioni manuali o motivo del blocco. */
  result: string
  /** Esito dei controlli eseguiti dopo il task. */
  checks: CheckResult[]
}

export interface CheckResult {
  name: string
  ok: boolean
  output: string
}

/** Uno script approvato vale solo finché il suo comando resta quello visto dall'utente. */
export interface ApprovedScript {
  name: string
  signature: string
}

export interface InstallRequest {
  id: string
  name: string
  version: string
  dev: boolean
  status: 'pending' | 'installed' | 'rejected'
}

export interface Question {
  id: string
  text: string
  answer: string
}

export interface PlanningSession {
  version: 1
  id: string
  scenario: Scenario
  step: StepId
  phase: Phase
  requirements: Requirements
  survey: Survey | null
  /** Testi in revisione, non ancora scritti nella cartella. */
  drafts: Partial<Record<DocName, string>>
  /** I file letti per l'ultima chiamata e quelli lasciati fuori. */
  context: { read: string[]; omitted: { path: string; reason: string }[] }
  /** I dubbi presenti nell'ultima versione di PLAN.md. */
  questions: Question[]
  /** La memoria dei chiarimenti: le risposte date restano anche quando PLAN.md viene riscritto. */
  clarifications: Question[]
  docs: Partial<Record<DocName, { hash: string; approvedAt: string | null }>>
  tasks: PlanningTask[]
  execution: { startedAt: string | null }
  installs: InstallRequest[]
  closing: ClosingState
  messages: { step: StepId; role: 'user' | 'assistant'; text: string; at: string }[]
  /** Cartella del planning nel progetto (`planning/<nome>`); vuota per i planning creati prima. */
  dir: string
  /** I PDF allegati ai requisiti (nomi in `<dir>/allegati`). */
  attachments: string[]
  /** Il contenuto di RECAP.md: le informazioni estratte dagli allegati, usate al posto dei PDF. */
  recap: string
  /** Gli allegati da cui è stato scritto RECAP.md (per avvisare se sono cambiati). */
  recapOf: string[]
  /** Quando l'app ha scritto CONTEXT.md (il passo Contesto è fatto). Null finché non c'è. */
  contextAt: string | null
  /** Il contenuto di CONTEXT.md: architettura, comandi e regole del progetto, letto dalle fasi AI. */
  contextDoc: string
  settings: { checks: ApprovedScript[]; pauseEachTask: boolean }
  usage: { input: number; output: number }
  git: { branch: string | null; baseCommit: string | null }
  createdAt: string
  updatedAt: string
}

/** Cosa c'è nella cartella scelta, prima di aprire o iniziare un planning. */
export interface PlanningFolderInfo {
  folder: string
  name: string
  isGit: boolean
  /** La cartella tocca una repo segnata come «Non inviare all'AI». */
  aiBlocked: boolean
  /** File di contesto e di lavoro già presenti. */
  files: string[]
  /** I planning attivi della cartella (ognuno in un suo file). */
  sessions: PlanningSession[]
  /** Perché una sessione salvata non si può leggere. */
  sessionError: string
}

/** Stato mostrato nell'elenco dei planning. */
export type PlanningStatus = 'planning' | 'running' | 'waiting' | 'done' | 'paused' | 'archived'

/** Riepilogo di un planning per l'elenco (attivo o in archivio). */
export interface PlanningSummary {
  id: string
  status: PlanningStatus
  /** Nome del file in archivio; vuoto per quello attivo. */
  file: string
  scenario: Scenario
  step: StepId
  title: string
  tasksDone: number
  tasksTotal: number
  /** I documenti scritti durante il planning (bozze salvate nella sessione). */
  docs: DocName[]
  /** C'è RECAP.md (informazioni dagli allegati). */
  recap: boolean
  updatedAt: string
}

/** I planning di una cartella: l'attivo da riprendere e quelli archiviati, solo da consultare. */
export interface PlanningFolderOverview {
  folder: string
  name: string
  /** Perché la cartella non si legge (spostata, cancellata…). */
  error: string
  /** I planning attivi della cartella, dal più recente. */
  active: PlanningSummary[]
  archived: PlanningSummary[]
}

/** Cosa far scrivere all'AI. */
export type GenerateKind = 'survey' | 'PLAN' | 'TODO' | 'ENDING' | 'TESTING' | 'CLAUDE' | 'README'

export type ContextDoc = 'CLAUDE' | 'README'

export interface ClosingState {
  /** Quando l'utente ha confermato che i test sono andati bene. */
  validatedAt: string | null
  docs: Partial<Record<ContextDoc, 'updated' | 'unchanged' | 'skipped'>>
  /** Impronta del file su cui è basata la proposta di aggiornamento. */
  base: Partial<Record<ContextDoc, string>>
}

export interface ChangedFile {
  path: string
  action: TaskDiff['action']
}

export interface ClosingInfo {
  changes: ChangedFile[]
  /** Per CLAUDE.md e README.md: se esiste e cosa cambierebbe la bozza. */
  docs: Record<ContextDoc, { exists: boolean; patch: string }>
}

export interface GenerateRequest {
  runId: string
  kind: GenerateKind
  /** Modifica richiesta sulla bozza o sul sopralluogo precedente. */
  instruction: string
}

export interface GenerateResult {
  session: PlanningSession
  warnings: string[]
}

export interface PlanningProgress {
  runId: string
  /** `code`: la coda del file che l'AI sta scrivendo (sostituisce il testo precedente). */
  type: 'status' | 'text' | 'code'
  text: string
  file?: string
}

export interface ApproveResult {
  session: PlanningSession
  /** Il file esiste già con un altro contenuto: serve conferma per sostituirlo. */
  exists: boolean
}

export interface TaskOutcome {
  session: PlanningSession
  /** `checks`: un controllo è fallito; `installs`: ci sono pacchetti da confermare. */
  status: 'done' | 'manual' | 'blocked' | 'checks' | 'installs'
  message: string
}

export interface TaskDiff {
  path: string
  action: 'created' | 'modified' | 'deleted'
  patch: string
}

export interface ExecutionInfo {
  isGit: boolean
  branch: string
  suggestedBranch: string
  /** File con modifiche non committate (esclusi i documenti del planning). */
  dirty: string[]
  /** Claude Code installato (come eseguibile nativo): serve per l'esecutore 'claude-code'. */
  claude: { installed: boolean; version: string }
}

export interface RestoreResult {
  session: PlanningSession
  /** File cambiati dopo il task: non si ripristinano senza conferma. */
  conflicts: string[]
}

export interface ScriptsInfo {
  /** Vuoto se non c'è un package.json. */
  pm: string
  scripts: { name: string; signature: string; approved: boolean; changed: boolean }[]
  /** Il comando che verrebbe lanciato per ogni installazione in attesa. */
  installCommands: Record<string, string>
}

export interface CheckRun {
  session: PlanningSession
  checks: CheckResult[]
}

export interface InstallResult {
  session: PlanningSession
  ok: boolean
  message: string
}
