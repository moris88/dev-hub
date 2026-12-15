// Riunioni: trascrizioni PDF raggruppate per progetto, riassunti e azioni (logica pura, senza moduli Node).

/** Chiave della cartella dati per le riunioni senza progetto. */
export const NO_PROJECT_KEY = 'none'

export const MEETING_LIMITS = {
  /** Nome e alias di un cliente oscurato. */
  aliasMax: 60,
  nameMax: 120,
  /** Titolo di una riunione aggiunta a mano. */
  titleMax: 200,
  /** Testo estratto da un PDF: oltre questa soglia il PDF viene rifiutato. */
  transcriptMaxChars: 800_000,
  /** Dimensione di ogni blocco inviato all'AI (il riassunto si fa a blocchi). */
  chunkChars: 40_000,
  maxPoints: 40,
  maxActions: 60,
  maxWarnings: 30,
  textMax: 400,
} as const

export interface ClientAlias {
  /** Etichetta che va all'AI e compare nell'app, es. «Cliente A». */
  alias: string
  /** Nome reale: resta solo in locale, non esce mai verso l'AI. */
  name: string
}

export type MeetingActionStatus = 'open' | 'task' | 'dismissed'

export interface MeetingAction {
  id: string
  text: string
  /** Chi se ne occupa (collega o cliente con alias), vuoto se non detto. */
  owner: string
  /** Scadenza detta in riunione, testo libero. */
  due: string
  status: MeetingActionStatus
  /** Task creato da questa azione. */
  taskId: string | null
}

export interface MeetingSummary {
  points: string[]
  actions: MeetingAction[]
  createdAt: string
}

export interface MeetingTranscript {
  id: string
  fileName: string
  pages: number | null
  addedAt: string
  /** Testo estratto dal PDF: resta in locale, all'AI va sempre oscurato. */
  text: string
  /** Se attiva, dal PDF si genera il riassunto (checkbox nella scheda). */
  summaryOn: boolean
  summary: MeetingSummary | null
  /** Id dell'allegato con l'audio della registrazione (proprietario `riunioni`), o null per i PDF. */
  audioId: string | null
}

export interface MeetingEntry {
  /** Id dell'evento del Planner, oppure id nuovo per le riunioni aggiunte a mano. */
  id: string
  source: 'planner' | 'manual'
  title: string
  /** Data YYYY-MM-DD. */
  date: string
  transcripts: MeetingTranscript[]
  /** Azioni create a mano (senza AI), non legate a una trascrizione. */
  actions: MeetingAction[]
}

export interface MeetingWarning {
  id: string
  text: string
  /** Trascrizione nuova che ha fatto emergere l'avviso. */
  sourceTranscriptId: string | null
  createdAt: string
  resolved: boolean
  comment: string
}

/** Tutte le riunioni di un progetto (o di quelle senza progetto): una cartella per progetto. */
export interface ProjectMeetings {
  /** Id del progetto, oppure NO_PROJECT_KEY. */
  id: string
  projectId: string | null
  aliases: ClientAlias[]
  meetings: MeetingEntry[]
  warnings: MeetingWarning[]
  updatedAt: string
}

/** Riunione a cui si collega una trascrizione: se non è ancora salvata, la crea con questi dati. */
export interface MeetingRef {
  id: string
  source: 'planner' | 'manual'
  title: string
  date: string
}

export const meetingKeyOf = (projectId: string | null): string => projectId ?? NO_PROJECT_KEY

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const bool = (v: unknown): boolean => v === true
const arr = <T>(v: unknown, read: (x: unknown) => T | null): T[] =>
  Array.isArray(v) ? v.flatMap((x) => read(x) ?? []) : []
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' ? (v as Record<string, unknown>) : {}

export function normalizeAction(raw: unknown): MeetingAction | null {
  const o = obj(raw)
  const text = str(o.text, MEETING_LIMITS.textMax)
  if (!text || typeof o.id !== 'string') return null
  const status: MeetingActionStatus = o.status === 'task' || o.status === 'dismissed' ? o.status : 'open'
  return {
    id: o.id,
    text,
    owner: str(o.owner, MEETING_LIMITS.textMax),
    due: str(o.due, MEETING_LIMITS.textMax),
    status,
    taskId: typeof o.taskId === 'string' ? o.taskId : null,
  }
}

function normalizeSummary(raw: unknown): MeetingSummary | null {
  const o = obj(raw)
  if (typeof o.createdAt !== 'string') return null
  return {
    points: arr(o.points, (x) =>
      typeof x === 'string' && x.trim() ? x.trim().slice(0, MEETING_LIMITS.textMax) : null,
    ),
    actions: arr(o.actions, normalizeAction),
    createdAt: o.createdAt,
  }
}

function normalizeTranscript(raw: unknown): MeetingTranscript | null {
  const o = obj(raw)
  if (typeof o.id !== 'string' || typeof o.addedAt !== 'string') return null
  return {
    id: o.id,
    fileName: str(o.fileName, 200) || 'trascrizione.pdf',
    pages: typeof o.pages === 'number' ? o.pages : null,
    addedAt: o.addedAt,
    text: typeof o.text === 'string' ? o.text : '',
    summaryOn: bool(o.summaryOn),
    summary: normalizeSummary(o.summary),
    audioId: typeof o.audioId === 'string' && o.audioId ? o.audioId : null,
  }
}

function normalizeMeeting(raw: unknown): MeetingEntry | null {
  const o = obj(raw)
  if (typeof o.id !== 'string') return null
  return {
    id: o.id,
    source: o.source === 'manual' ? 'manual' : 'planner',
    title: str(o.title, MEETING_LIMITS.titleMax) || 'Riunione',
    date: typeof o.date === 'string' ? o.date : '',
    transcripts: arr(o.transcripts, normalizeTranscript),
    actions: arr(o.actions, normalizeAction),
  }
}

function normalizeWarning(raw: unknown): MeetingWarning | null {
  const o = obj(raw)
  if (typeof o.id !== 'string' || typeof o.createdAt !== 'string') return null
  return {
    id: o.id,
    text: str(o.text, MEETING_LIMITS.textMax),
    sourceTranscriptId: typeof o.sourceTranscriptId === 'string' ? o.sourceTranscriptId : null,
    createdAt: o.createdAt,
    resolved: bool(o.resolved),
    comment: str(o.comment, 1000),
  }
}

/** Legge i dati salvati, tollerando campi mancanti. */
export function normalizeProjectMeetings(raw: Partial<ProjectMeetings>): ProjectMeetings {
  const o = obj(raw)
  return {
    id: typeof o.id === 'string' ? o.id : NO_PROJECT_KEY,
    projectId: typeof o.projectId === 'string' ? o.projectId : null,
    aliases: arr(o.aliases, (x) => {
      const a = obj(x)
      const alias = str(a.alias, MEETING_LIMITS.aliasMax)
      const name = str(a.name, MEETING_LIMITS.nameMax)
      return alias && name ? { alias, name } : null
    }),
    meetings: arr(o.meetings, normalizeMeeting),
    warnings: arr(o.warnings, normalizeWarning),
    updatedAt: typeof o.updatedAt === 'string' ? o.updatedAt : new Date(0).toISOString(),
  }
}

/** Controlla gli alias: ogni alias e ogni nome devono essere unici nel progetto. Restituisce il problema o null. */
export function validateAliases(aliases: ClientAlias[]): string | null {
  const seenAlias = new Set<string>()
  const seenName = new Set<string>()
  for (const { alias, name } of aliases) {
    if (!alias.trim() || !name.trim()) return 'Ogni cliente ha bisogno di un alias e di un nome.'
    const a = alias.trim().toLowerCase()
    const n = name.trim().toLowerCase()
    if (seenAlias.has(a)) return `L'alias «${alias}» è usato più di una volta.`
    if (seenName.has(n)) return `Il nome «${name}» è già associato a un alias.`
    seenAlias.add(a)
    seenName.add(n)
  }
  return null
}

const escapeRegex = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Sostituisce i nomi reali dei clienti con i loro alias, intere parole senza distinzione di maiuscole.
 * I nomi più lunghi vanno per primi («Rossi Srl» prima di «Rossi»).
 */
export function applyAliases(text: string, aliases: ClientAlias[]): string {
  const sorted = [...aliases].sort((a, b) => b.name.length - a.name.length)
  return sorted.reduce((current, { alias, name }) => {
    const regex = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegex(name.trim())}(?![\\p{L}\\p{N}])`, 'giu')
    return current.replace(regex, alias)
  }, text)
}

/** Divide il testo in blocchi di al più `size` caratteri, spezzando sui paragrafi quando possibile. */
export function chunkText(text: string, size: number = MEETING_LIMITS.chunkChars): string[] {
  const chunks: string[] = []
  let rest = text.trim()
  while (rest.length > size) {
    let cut = rest.lastIndexOf('\n\n', size)
    if (cut < size / 2) cut = rest.lastIndexOf('\n', size)
    if (cut < size / 2) cut = size
    chunks.push(rest.slice(0, cut).trim())
    rest = rest.slice(cut).trim()
  }
  if (rest) chunks.push(rest)
  return chunks
}

/** Azioni di tutte le riunioni di un progetto, con il contesto della riunione. Nasconde le scartate. */
export function projectActions(project: ProjectMeetings): {
  meeting: MeetingEntry
  transcript: MeetingTranscript
  action: MeetingAction
}[] {
  return project.meetings.flatMap((meeting) =>
    meeting.transcripts.flatMap((transcript) =>
      (transcript.summary?.actions ?? [])
        .filter((action) => action.status === 'open')
        .map((action) => ({ meeting, transcript, action })),
    ),
  )
}

/** Riassunti delle altre trascrizioni del progetto, in testo: è quello che rilegge l'AI per gli avvisi. */
export function summariesText(project: ProjectMeetings, exceptId: string): string {
  return project.meetings
    .flatMap((meeting) =>
      meeting.transcripts
        .filter((t) => t.id !== exceptId && t.summary)
        .map((t) => {
          const s = t.summary
          const points = (s?.points ?? []).map((p) => `- ${p}`).join('\n')
          const actions = (s?.actions ?? [])
            .map((a) => `- [${a.status}] ${a.text}${a.due ? ` (scadenza: ${a.due})` : ''}`)
            .join('\n')
          return `RIUNIONE «${meeting.title}» (${meeting.date || 'data non nota'}) — ${t.fileName}\nPunti:\n${points || '-'}\nAzioni:\n${actions || '-'}`
        }),
    )
    .join('\n\n')
}
