import type {
  Attachment,
  CollectionMap,
  CollectionName,
  DataSnapshot,
  Estimate,
  EstimateInput,
  EstimateResult,
  Note,
  Priority,
  Project,
  PublicSettings,
  SettingsPatch,
  Sprint,
  Task,
  WeekPlannerData,
} from './types'

/** Nomi dei canali IPC: unica fonte di verità per main, preload e renderer. */
export const IPC = {
  app: {
    getState: 'app:get-state',
    pickDirectory: 'app:pick-directory',
    setDataDir: 'app:set-data-dir',
    openDataDir: 'app:open-data-dir',
  },
  data: {
    loadAll: 'data:load-all',
    writeCollection: 'data:write-collection',
    saveSettings: 'data:save-settings',
    saveWeek: 'data:save-week',
    deleteWeek: 'data:delete-week',
  },
  notes: { list: 'notes:list', save: 'notes:save', remove: 'notes:remove' },
  ai: {
    status: 'ai:status',
    estimate: 'ai:estimate',
    refineEstimate: 'ai:refine-estimate',
    noteToTask: 'ai:note-to-task',
    planWeek: 'ai:plan-week',
    retrospective: 'ai:retrospective',
    testKey: 'ai:test-key',
  },
  backup: { exportZip: 'backup:export-zip', importZip: 'backup:import-zip' },
  attachments: {
    pick: 'attachments:pick',
    addData: 'attachments:add-data',
    read: 'attachments:read',
    open: 'attachments:open',
    remove: 'attachments:remove',
    removeTask: 'attachments:remove-task',
  },
  files: { saveText: 'files:save-text', openText: 'files:open-text' },
  docs: { list: 'docs:list' },
  colorPicker: { pick: 'colorpicker:pick', shot: 'colorpicker:shot', done: 'colorpicker:done' },
  sticky: {
    open: 'sticky:open',
    toggleCollapse: 'sticky:toggle-collapse',
    isCollapsed: 'sticky:is-collapsed',
    convertToTask: 'sticky:convert-to-task',
  },
  updates: {
    check: 'updates:check',
  },
  quick: {
    saveNote: 'quick:save-note',
    saveTask: 'quick:save-task',
    close: 'quick:close',
    open: 'quick:open',
  },
  events: {
    notesChanged: 'events:notes-changed',
    dataDirChanged: 'events:data-dir-changed',
    convertNote: 'events:convert-note',
  },
} as const

/** File Markdown della cartella docs. */
export interface DocFile {
  name: string
  content: string
}

export interface AppState {
  /** Cartella dati scelta dall'utente; null al primo avvio. */
  dataDir: string | null
  /** false se la cartella salvata non esiste più o non è scrivibile. */
  dataDirOk: boolean
  /** Cartella proposta al primo avvio (Documenti\DevHub). */
  suggestedDir: string
  version: string
}

export interface RefineEstimateInput {
  /** Stima attuale da modificare. */
  result: EstimateResult
  /** Cosa cambiare, in linguaggio naturale. */
  instruction: string
  /** Requisiti originali, per non perdere il contesto. */
  requirements: string
  techStack: string
}

export interface NoteToTaskInput {
  title: string
  content: string
  /** Progetti disponibili, per far scegliere all'AI quello più adatto (facoltativo). */
  projects: { id: string; name: string }[]
}

export interface NoteToTaskResult {
  title: string
  description: string
  priority: Priority
  tags: string[]
  estimateMinutes: number | null
  projectId: string | null
}

export interface RetrospectiveInput {
  weekLabel: string
  events: { title: string; type: string; start: string; end: string; declined: boolean }[]
  alerts: string[]
  notes: string
}

export interface PlanWeekInput {
  /** Oggi, come YYYY-MM-DD. */
  today: string
  slots: {
    id: string
    label: string
    start: string
    end: string
    minutes: number
    projectId: string
    projectName: string
    priority: string
  }[]
  tasks: {
    id: string
    title: string
    projectId: string
    priority: string
    status: string
    dueDate: string | null
    estimateMinutes: number | null
    tags: string[]
  }[]
}

export interface PlanWeekResult {
  assignments: { slotId: string; taskId: string; reason: string }[]
  summary: string
}

export interface UpdateCheckResult {
  ok: boolean
  message: string
}

export interface BackupResult {
  ok: boolean
  /** Vuoto se l'utente ha annullato. */
  message: string
}

/** Contratto dell'API esposta al renderer come `window.desktop`. */
export interface DesktopApi {
  app: {
    getState(): Promise<AppState>
    pickDirectory(): Promise<string | null>
    setDataDir(dir: string): Promise<AppState>
    openDataDir(): Promise<void>
  }
  data: {
    loadAll(): Promise<DataSnapshot>
    writeCollection<K extends CollectionName>(name: K, items: CollectionMap[K][]): Promise<void>
    saveSettings(patch: SettingsPatch): Promise<PublicSettings>
    saveWeek(key: string, week: WeekPlannerData): Promise<void>
    deleteWeek(key: string): Promise<void>
  }
  notes: {
    list(): Promise<Note[]>
    save(note: Note): Promise<Note>
    remove(id: string): Promise<void>
  }
  ai: {
    status(): Promise<{ hasKey: boolean; model: string }>
    testKey(): Promise<{ ok: boolean; message: string }>
    estimate(input: EstimateInput): Promise<{ result: EstimateResult; model: string }>
    /** Modifica una stima già generata seguendo un'istruzione; restituisce la stima intera aggiornata. */
    refineEstimate(input: RefineEstimateInput): Promise<{ result: EstimateResult; model: string }>
    noteToTask(input: NoteToTaskInput): Promise<NoteToTaskResult>
    retrospective(input: RetrospectiveInput): Promise<string>
    /** Propone quale task fissare su quali slot della settimana. */
    planWeek(input: PlanWeekInput): Promise<PlanWeekResult>
  }
  backup: {
    /** Chiede dove salvare e crea uno ZIP con tutti i JSON dell'app. */
    exportZip(): Promise<BackupResult>
    /** Chiede uno ZIP, sostituisce tutti i JSON dell'app (con copia di sicurezza) e ricarica i dati. */
    importZip(): Promise<BackupResult>
  }
  attachments: {
    /** Apre la scelta file e copia i file scelti tra gli allegati del task. */
    pick(taskId: string): Promise<Attachment[]>
    /** Salva un file già letto (trascinato o incollato). */
    addData(taskId: string, name: string, data: Uint8Array): Promise<Attachment>
    read(taskId: string, attachmentId: string): Promise<Uint8Array>
    /** Apre il file con l'app predefinita di Windows. */
    open(taskId: string, attachmentId: string): Promise<void>
    remove(taskId: string, attachmentId: string): Promise<void>
    removeTask(taskId: string): Promise<void>
  }
  files: {
    saveText(defaultName: string, content: string, filterName: string, ext: string): Promise<boolean>
    openText(filterName: string, exts: string[]): Promise<{ name: string; content: string } | null>
  }
  docs: {
    list(): Promise<DocFile[]>
  }
  colorPicker: {
    /** Contagocce a tutto schermo: colore `#rrggbb` scelto, o null se annullato. */
    pick(): Promise<string | null>
    /** Solo per la finestra overlay: istantanea del suo schermo. */
    shot(): Promise<string | null>
    /** Solo per la finestra overlay: comunica il colore scelto (null = annullato). */
    done(hex: string | null): Promise<void>
  }
  sticky: {
    open(id: string): Promise<void>
    toggleCollapse(): Promise<boolean>
    isCollapsed(): Promise<boolean>
    /** Dal post-it: porta in primo piano la finestra principale e apre «trasforma in task». */
    convertToTask(id: string): Promise<void>
  }
  updates: {
    /** Cerca una nuova versione tra le release GitHub; se c'è la scarica e chiede se riavviare. */
    check(): Promise<UpdateCheckResult>
  }
  quick: {
    saveNote(text: string): Promise<void>
    saveTask(title: string): Promise<void>
    close(): Promise<void>
    open(): Promise<void>
  }
  onNotesChanged(listener: () => void): () => void
  onDataDirChanged(listener: () => void): () => void
  onConvertNote(listener: (noteId: string) => void): () => void
}

export type { Estimate }
