import type { Alarm } from './alarms'
import { attachmentsContext, type ChatAttachment } from './chat-attachments'
import type { Diagram } from './diagram'
import { docTitle } from './documents'
import { createPrivacySession } from './email/redact'
import { emailTitle } from './email/titles'
import type { GitRepo } from './git'
import type { SqlConnection, SqlCsvFile, SqlQuery } from './sql'
import { trackedMinutes } from './time'
import type { CountdownTimer } from './timers'
import type {
  ApiCollection,
  ApiRequest,
  Contact,
  Doc,
  EmailDraft,
  Estimate,
  Note,
  Project,
  Prompt,
  Snippet,
  Sprint,
  Task,
} from './types'

/** Finestra di contesto assunta per i modelli Claude (token). */
export const CONTEXT_WINDOW = 200_000
/** Oltre questa quota il contesto è "grande": si suggerisce /compact. */
export const CONTEXT_WARN_RATIO = 0.6
/** Oltre questa quota il contesto è quasi pieno. */
export const CONTEXT_DANGER_RATIO = 0.85
/** Tetto di caratteri per i dati inviati all'AI (circa 70k token). */
export const DATA_CONTEXT_MAX_CHARS = 240_000

/** Gruppi di dati che l'utente può includere o escludere dal contesto dell'assistente. */
export const CHAT_SOURCES = [
  { id: 'projects', label: 'Progetti' },
  { id: 'sprints', label: 'Sprint' },
  { id: 'tasks', label: 'Task' },
  { id: 'notes', label: 'Note' },
  { id: 'documents', label: 'Documenti' },
  { id: 'emails', label: 'Email' },
  { id: 'estimates', label: 'Stime' },
  { id: 'snippets', label: 'Snippets' },
  { id: 'requests', label: 'API' },
  { id: 'sql', label: 'SQL' },
  { id: 'diagrams', label: 'Diagrammi' },
  { id: 'prompts', label: 'Prompt' },
  { id: 'contacts', label: 'Contatti' },
  { id: 'alarms', label: 'Sveglie e timer' },
  { id: 'repos', label: 'Repo Git' },
] as const

export type ChatSourceId = (typeof CHAT_SOURCES)[number]['id']
export type ChatSources = Record<ChatSourceId, boolean>

export const ALL_SOURCES: ChatSources = {
  projects: true,
  sprints: true,
  tasks: true,
  notes: true,
  documents: true,
  emails: true,
  estimates: true,
  snippets: true,
  requests: true,
  sql: true,
  diagrams: true,
  prompts: true,
  contacts: true,
  alarms: true,
  repos: true,
}

/** Completa con "incluso" i gruppi mancanti (file vecchi o malformati). */
export function normalizeSources(raw: unknown): ChatSources {
  const out = { ...ALL_SOURCES }
  if (raw && typeof raw === 'object')
    for (const { id } of CHAT_SOURCES) {
      const v = (raw as Record<string, unknown>)[id]
      if (typeof v === 'boolean') out[id] = v
    }
  return out
}

/** Selezione di singoli elementi per gruppo: se c'è, di quel gruppo entrano solo questi id. */
export type ChatPicks = Partial<Record<ChatSourceId, string[]>>

const MAX_PICKS = 5_000

/** Tiene solo gruppi noti e liste di id testuali senza doppioni. */
export function normalizePicks(raw: unknown): ChatPicks {
  const out: ChatPicks = {}
  if (raw && typeof raw === 'object')
    for (const { id } of CHAT_SOURCES) {
      const v = (raw as Record<string, unknown>)[id]
      if (Array.isArray(v))
        out[id] = [...new Set(v.filter((x): x is string => typeof x === 'string'))].slice(0, MAX_PICKS)
    }
  return out
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  createdAt: string
  /** `summary` = riassunto creato da /compact; `notice` = avviso locale (non inviato all'AI). */
  kind?: 'summary' | 'notice'
}

/** Una conversazione: un file `chats/<id>.json`. */
export interface ChatFile {
  schemaVersion: 1
  id: string
  /** Titolo ricavato dalla prima domanda (vuoto finché non si scrive nulla). */
  title: string
  createdAt: string
  /** Riassunto delle conversazioni compattate: viene incluso nel contesto a ogni domanda. */
  summary: string
  /** Dati dell'app inclusi nel contesto di questa conversazione (assenti = tutti). */
  sources?: ChatSources
  /** Elementi scelti uno per uno, per gruppo (assenti = tutti quelli del gruppo). */
  picks?: ChatPicks
  /** PDF e Markdown allegati: il loro testo entra nel contesto a ogni domanda. */
  attachments?: ChatAttachment[]
  messages: ChatMessage[]
  updatedAt: string
}

export interface ChatUsage {
  /** Token stimati dei dati (task, progetti, sprint, note) inviati a ogni domanda. */
  dataTokens: number
  /** Token stimati di riassunto + messaggi. */
  conversationTokens: number
  totalTokens: number
  contextWindow: number
  ratio: number
  level: 'ok' | 'large' | 'full'
}

export interface ChatState extends ChatFile {
  usage: ChatUsage
}

/** Voce dell'elenco delle conversazioni. */
export interface ChatSummary {
  id: string
  title: string
  updatedAt: string
  messageCount: number
}

export const emptyChat = (id = ''): ChatFile => ({
  schemaVersion: 1,
  id,
  title: '',
  createdAt: new Date(0).toISOString(),
  summary: '',
  messages: [],
  updatedAt: new Date(0).toISOString(),
})

/** Stima grossolana (≈3,5 caratteri per token in italiano): serve solo per l'indicatore. */
export const estimateTokens = (text: string): number => Math.ceil(text.length / 3.5)

/** Messaggi che fanno parte della conversazione inviata all'AI (gli avvisi locali no). */
export const conversationOf = (file: ChatFile): ChatMessage[] =>
  file.messages.filter((m) => m.kind !== 'notice')

export function chatUsage(file: ChatFile, dataTokens: number): ChatUsage {
  const conversationTokens =
    estimateTokens(file.summary) + conversationOf(file).reduce((sum, m) => sum + estimateTokens(m.content), 0)
  const totalTokens = dataTokens + conversationTokens
  const ratio = totalTokens / CONTEXT_WINDOW
  return {
    dataTokens,
    conversationTokens,
    totalTokens,
    contextWindow: CONTEXT_WINDOW,
    ratio,
    level: ratio >= CONTEXT_DANGER_RATIO ? 'full' : ratio >= CONTEXT_WARN_RATIO ? 'large' : 'ok',
  }
}

const KNOWN_COMMANDS = [
  'clear',
  'compact',
  'fork',
  'help',
  'rename',
  'usage',
  'retry',
  'undo',
  'export',
  'task',
  'note',
  'email',
] as const

export type CommandName = (typeof KNOWN_COMMANDS)[number]

export type SlashCommand = { name: CommandName; args: string } | { name: 'unknown'; args: string }

/** Riconosce `/clear`, `/compact [istruzioni]`, `/rename titolo`, `/task titolo`… Null se il testo non è un comando. */
export function parseSlashCommand(text: string): SlashCommand | null {
  const match = /^\/([a-zA-Z]+)(?:\s+([\s\S]*))?$/.exec(text.trim())
  if (!match) return null
  const name = (match[1] ?? '').toLowerCase()
  const args = (match[2] ?? '').trim()
  const known = KNOWN_COMMANDS.find((c) => c === name)
  return known ? { name: known, args } : { name: 'unknown', args }
}

export const SLASH_COMMANDS: { name: string; description: string }[] = [
  { name: '/clear', description: 'Cancella la conversazione e la cronologia salvata' },
  {
    name: '/compact',
    description: 'Riassume la conversazione per liberare contesto (opz.: /compact cosa tenere)',
  },
  {
    name: '/fork',
    description:
      'Clona la conversazione in una nuova, separata, con lo stesso contesto e gli stessi messaggi',
  },
  { name: '/rename', description: 'Rinomina la conversazione (es.: /rename Piano sprint 12)' },
  { name: '/usage', description: 'Mostra quanti token pesano i dati e la conversazione, gruppo per gruppo' },
  { name: '/retry', description: "Rigenera l'ultima risposta" },
  { name: '/undo', description: "Toglie l'ultima domanda con la sua risposta" },
  { name: '/export', description: 'Salva la conversazione come documento Markdown in Documenti' },
  { name: '/task', description: 'Crea un task da fare (es.: /task Rispondere al cliente)' },
  { name: '/note', description: 'Crea una nota adesiva (es.: /note Chiamare Mario)' },
  {
    name: '/email',
    description:
      "Rifinisce una bozza di email con l'AI e la salva nella sezione Email (es.: /email ciao mario ti mando il report)",
  },
  { name: '/help', description: 'Mostra i comandi disponibili' },
]

export const HELP_TEXT = `Comandi disponibili:\n\n${SLASH_COMMANDS.map((c) => `- \`${c.name}\`: ${c.description}`).join('\n')}`

/** /clear: tutto azzerato. */
export const applyClear = (file: ChatFile, at: string): ChatFile => ({
  ...emptyChat(file.id),
  ...(file.sources ? { sources: file.sources } : {}),
  ...(file.picks ? { picks: file.picks } : {}),
  ...(file.attachments?.length ? { attachments: file.attachments } : {}),
  createdAt: file.createdAt,
  updatedAt: at,
})

/** /fork: copia della conversazione (messaggi, riassunto, fonti) con un nuovo id; l'originale non cambia. */
export function applyFork(file: ChatFile, newId: string, at: string): ChatFile {
  return {
    ...file,
    id: newId,
    title: file.title ? `${file.title} (copia)` : '',
    createdAt: at,
    updatedAt: at,
    messages: [
      ...file.messages.map((m) => ({ ...m })),
      {
        id: `fork-${newId}`,
        role: 'assistant',
        content: `Conversazione clonata${file.title ? ` da «${file.title}»` : ''}: da qui in poi le due strade sono separate.`,
        createdAt: at,
        kind: 'notice',
      },
    ],
  }
}

/** Aggiunge un avviso locale (mai inviato all'AI). */
export function withNotice(file: ChatFile, content: string, id: string, at: string): ChatFile {
  return {
    ...file,
    messages: [...file.messages, { id, role: 'assistant', content, createdAt: at, kind: 'notice' }],
    updatedAt: at,
  }
}

/** /rename: nuovo titolo (massimo 80 caratteri). */
export const applyRename = (file: ChatFile, title: string, at: string): ChatFile => ({
  ...file,
  title: title.replace(/\s+/g, ' ').trim().slice(0, 80),
  updatedAt: at,
})

/** Indice dell'ultima domanda dell'utente, o -1 se non ce ne sono. */
const lastUserIndex = (file: ChatFile): number => file.messages.findLastIndex((m) => m.role === 'user')

/** /undo: toglie l'ultima domanda e tutto ciò che la segue. Null se non c'è niente da togliere. */
export function applyUndo(file: ChatFile, at: string): ChatFile | null {
  const at0 = lastUserIndex(file)
  if (at0 < 0) return null
  return { ...file, messages: file.messages.slice(0, at0), updatedAt: at }
}

/** /retry: conversazione senza l'ultimo scambio e la domanda da rifare. Null se non c'è una domanda. */
export function applyRetry(file: ChatFile): { file: ChatFile; question: string } | null {
  const at0 = lastUserIndex(file)
  const last = file.messages[at0]
  if (!last) return null
  return { file: { ...file, messages: file.messages.slice(0, at0) }, question: last.content }
}

/** /export: la conversazione come Markdown (avvisi locali esclusi). */
export function conversationMarkdown(file: ChatFile, heading: string): string {
  const parts = conversationOf(file).map(
    (m) => `### ${m.role === 'user' ? 'Tu' : 'Assistente'}\n\n${m.content}`,
  )
  return [
    `# ${heading}`,
    file.summary ? `## Riassunto delle conversazioni precedenti\n\n${file.summary}` : '',
    ...parts,
  ]
    .filter(Boolean)
    .join('\n\n')
}

export interface SourceWeight {
  id: ChatSourceId
  label: string
  included: boolean
  tokens: number
  /** Elementi inclusi / totali del gruppo. */
  shown: number
  total: number
}

/** Token (stimati) che ogni gruppo di dati aggiunge al contesto. Serve a /usage. */
export function sourceBreakdown(
  data: ChatData,
  now: Date,
  sources: ChatSources,
  picks: ChatPicks = {},
): SourceWeight[] {
  const counts = groupCounts(data, picks)
  const none = Object.fromEntries(CHAT_SOURCES.map((s) => [s.id, false])) as ChatSources
  const base = buildDataContext(data, now, Number.POSITIVE_INFINITY, none, picks).length
  return CHAT_SOURCES.map((s) => {
    const only = buildDataContext(
      data,
      now,
      Number.POSITIVE_INFINITY,
      { ...none, [s.id]: true },
      picks,
    ).length
    return {
      id: s.id,
      label: s.label,
      included: sources[s.id],
      tokens: estimateTokens('x'.repeat(Math.max(0, only - base))),
      shown: counts[s.id].shown,
      total: counts[s.id].total,
    }
  })
}

const k = (n: number): string => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}k` : String(n))

/** /usage: testo Markdown con il peso del contesto. */
export function formatUsage(usage: ChatUsage, weights: SourceWeight[]): string {
  const rows = weights.map(
    (w) =>
      `  - ${w.label}: ${w.included ? `~${k(w.tokens)}` : '_escluso_'}${w.included && w.shown < w.total ? ` (${w.shown} su ${w.total} elementi)` : ''}`,
  )
  return [
    `**Contesto: ~${k(usage.totalTokens)} / ${k(usage.contextWindow)} token (${Math.round(usage.ratio * 100)}%)**`,
    `- Dati dell'app: ~${k(usage.dataTokens)}`,
    ...rows,
    `- Conversazione (messaggi e riassunto): ~${k(usage.conversationTokens)}`,
    '',
    'Stime a ≈3,5 caratteri per token. Per ridurre il peso deseleziona i gruppi in «Dati nel contesto»; /compact riassume la conversazione.',
  ].join('\n')
}

/** Titolo di una conversazione: la prima domanda, accorciata. */
export function chatTitle(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > 50 ? `${flat.slice(0, 49)}…` : flat
}

export const summaryOf = (file: ChatFile): ChatSummary => ({
  id: file.id,
  title: file.title,
  updatedAt: file.updatedAt,
  messageCount: conversationOf(file).length,
})

/** /compact: i messaggi diventano un unico riassunto (unito a quello precedente, se c'è già). */
export function applyCompact(file: ChatFile, summary: string, at: string): ChatFile {
  return { ...file, summary: summary.trim(), messages: [], updatedAt: at }
}

/** Testo della conversazione da riassumere. */
export function transcript(file: ChatFile): string {
  const parts = conversationOf(file).map(
    (m) => `${m.role === 'user' ? 'Utente' : 'Assistente'}: ${m.content}`,
  )
  return [file.summary ? `Riassunto precedente:\n${file.summary}` : '', ...parts].filter(Boolean).join('\n\n')
}

const clip = (text: string, max: number): string => {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, Math.max(0, max - 1))}…` : flat
}

/** Nome leggibile della sorgente di una query salvata (`csv` o id di una connessione). */
function sqlSourceName(source: string, connections: SqlConnection[] | undefined): string {
  if (source === 'csv') return 'CSV'
  return connections?.find((c) => c.id === source)?.name ?? ''
}

const SENSITIVE_NAME = /token|secret|passw|pwd|key|auth|sig|credential|session|cookie/i
/** Abbreviazioni dei giorni, nell'ordine di `Date.getDay()`. */
const WEEK_SHORT = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab']

/** URL senza credenziali: user:password@ tolto, valori sensibili della query string nascosti. */
export function safeUrl(url: string): string {
  const noUserInfo = url.replace(/^([a-z][a-z0-9+.-]*:\/\/)[^/?#@]*@/i, '$1')
  return noUserInfo.replace(/([?&])([^=&#]+)=([^&#]*)/g, (m, sep: string, name: string) =>
    SENSITIVE_NAME.test(decodeURIComponent(name)) ? `${sep}${name}=[omesso]` : m,
  )
}

const fenced = (lang: string, text: string, max: number): string => {
  const body = text.length > max ? `${text.slice(0, max)}\n…` : text
  return `\n\`\`\`${lang}\n${body.replace(/```/g, "'''")}\n\`\`\``
}

const ymd = (iso: string | null | undefined): string => (iso ? iso.slice(0, 10) : '')

/** Un elemento che l'utente può includere o escludere singolarmente dal contesto. */
export interface PickItem {
  id: string
  label: string
  /** Riga secondaria (stato, data…). */
  hint: string
  /** Etichette per selezionare più elementi insieme (es. «tag: ops», «progetto: Alfa»). */
  facets: string[]
}

const firstLine = (text: string, max = 60): string => clip(text.split('\n').find((l) => l.trim()) ?? '', max)

/** Gli elementi di ogni gruppo (cestino escluso), con le etichette per la selezione multipla. */
export function pickableItems(data: ChatData): Record<ChatSourceId, PickItem[]> {
  const projects = data.projects.filter((p) => !p.deletedAt)
  const sprints = data.sprints.filter((s) => !s.deletedAt)
  const projectName = new Map(projects.map((p) => [p.id, p.name]))
  const sprintName = new Map(sprints.map((s) => [s.id, s.name]))
  const tagFacets = (tags: string[] | undefined) => (tags ?? []).map((t) => `tag: ${t}`)
  return {
    projects: projects.map((p) => ({
      id: p.id,
      label: p.name || '(senza nome)',
      hint: p.status,
      facets: tagFacets(p.tags),
    })),
    sprints: sprints.map((s) => ({
      id: s.id,
      label: s.name || '(senza nome)',
      hint: s.status,
      facets:
        s.projectId && projectName.has(s.projectId) ? [`progetto: ${projectName.get(s.projectId)}`] : [],
    })),
    tasks: data.tasks
      .filter((t) => !t.deletedAt)
      .map((t) => ({
        id: t.id,
        label: t.title || '(senza titolo)',
        hint: t.status,
        facets: [
          ...tagFacets(t.tags),
          ...(t.projectId && projectName.has(t.projectId)
            ? [`progetto: ${projectName.get(t.projectId)}`]
            : []),
          ...(t.sprintId && sprintName.has(t.sprintId) ? [`sprint: ${sprintName.get(t.sprintId)}`] : []),
        ],
      })),
    notes: data.notes
      .filter((n) => !n.deletedAt)
      .map((n) => ({
        id: n.id,
        label: n.title.trim() || firstLine(n.content) || '(senza titolo)',
        hint: ymd(n.updatedAt),
        facets: tagFacets(n.tags),
      })),
    documents: (data.documents ?? [])
      .filter((d) => !d.deletedAt)
      .map((d) => ({ id: d.id, label: docTitle(d), hint: ymd(d.updatedAt), facets: tagFacets(d.tags) })),
    emails: (data.emails ?? [])
      .filter((e) => !e.deletedAt)
      .map((e) => ({ id: e.id, label: emailTitle(e), hint: ymd(e.updatedAt), facets: tagFacets(e.tags) })),
    estimates: data.estimates
      .filter((e) => !e.deletedAt)
      .map((e) => ({
        id: e.id,
        label: e.name || '(senza nome)',
        hint: '',
        facets:
          e.projectId && projectName.has(e.projectId) ? [`progetto: ${projectName.get(e.projectId)}`] : [],
      })),
    snippets: (data.snippets ?? [])
      .filter((x) => !x.deletedAt)
      .map((x) => ({
        id: x.id,
        label: x.title.trim() || '(senza titolo)',
        hint: ymd(x.updatedAt),
        facets: tagFacets(x.tags),
      })),
    requests: (data.requests ?? [])
      .filter((r) => !r.deletedAt)
      .map((r) => ({
        id: r.id,
        label: r.title.trim() || r.url || '(senza titolo)',
        hint: r.method,
        facets: [`metodo: ${r.method}`, ...tagFacets(r.tags)],
      })),
    diagrams: (data.diagrams ?? [])
      .filter((d) => !d.deletedAt)
      .map((d) => ({
        id: d.id,
        label: d.title.trim() || '(senza titolo)',
        hint: ymd(d.updatedAt),
        facets: [`blocchi: ${d.nodes.length}`],
      })),
    prompts: (data.prompts ?? [])
      .filter((p) => !p.deletedAt)
      .map((p) => ({
        id: p.id,
        label: p.title.trim() || '(senza titolo)',
        hint: p.kind,
        facets: tagFacets(p.tags),
      })),
    contacts: (data.contacts ?? []).map((c) => ({
      id: c.id,
      label: c.name.trim() || '(senza nome)',
      hint: c.company,
      facets: tagFacets(c.tags),
    })),
    alarms: [
      ...(data.alarms ?? []).map((a) => ({
        id: a.id,
        label: a.label.trim() || `Sveglia ${a.time}`,
        hint: a.time,
        facets: ['tipo: sveglie'],
      })),
      ...(data.timers ?? []).map((t) => ({
        id: t.id,
        label: t.label.trim() || '(senza nome)',
        hint: t.state,
        facets: ['tipo: timer'],
      })),
    ],
    repos: (data.gitRepos ?? [])
      .filter((r) => !r.aiBlocked)
      .map((r) => ({ id: r.id, label: r.name, hint: '', facets: tagFacets(r.tags) })),
    sql: [
      ...(data.sqlQueries ?? [])
        .filter((q) => !q.deletedAt)
        .map((q) => ({
          id: q.id,
          label: q.title.trim() || firstLine(q.sql) || '(senza titolo)',
          hint: 'query',
          facets: [
            'tipo: query salvate',
            ...(sqlSourceName(q.source, data.sqlConnections)
              ? [`sorgente: ${sqlSourceName(q.source, data.sqlConnections)}`]
              : []),
          ],
        })),
      ...(data.sqlConnections ?? []).map((c) => ({
        id: c.id,
        label: c.name || '(senza nome)',
        hint: c.engine,
        facets: ['tipo: connessioni'],
      })),
      ...(data.sqlCsv ?? []).map((f) => ({
        id: f.id,
        label: f.table,
        hint: 'CSV',
        facets: ['tipo: file CSV'],
      })),
    ],
  }
}

/** Quanti elementi di ogni gruppo entrano nel contesto rispetto al totale. */
export function groupCounts(
  data: ChatData,
  picks: ChatPicks,
): Record<ChatSourceId, { shown: number; total: number }> {
  const items = pickableItems(data)
  const out = {} as Record<ChatSourceId, { shown: number; total: number }>
  for (const { id } of CHAT_SOURCES) {
    const list = items[id]
    const chosen = picks[id]
    const set = chosen ? new Set(chosen) : null
    out[id] = { total: list.length, shown: set ? list.filter((i) => set.has(i.id)).length : list.length }
  }
  return out
}

export interface ChatData {
  projects: Project[]
  sprints: Sprint[]
  tasks: Task[]
  notes: Note[]
  /** Documenti Markdown scritti dall'utente (sezione Documenti). */
  documents: Doc[]
  /** Bozze di email (sezione Email). I dati personali nel testo vengono oscurati. */
  emails?: EmailDraft[]
  estimates: Estimate[]
  /** Snippet JavaScript (sezione Codice). */
  snippets?: Snippet[]
  /** Richieste HTTP salvate (sezione API): credenziali e header sensibili non vengono mai inclusi. */
  requests?: ApiRequest[]
  /** Query salvate, connessioni (senza password) e file CSV della sezione SQL. */
  sqlQueries?: SqlQuery[]
  sqlConnections?: SqlConnection[]
  sqlCsv?: SqlCsvFile[]
  /** Diagrammi (sezione Diagrammi): si includono titolo, numero di blocchi e testo dei blocchi. */
  diagrams?: Diagram[]
  prompts?: Prompt[]
  /** Rubrica: email e telefono passano dall'oscuramento come nelle email. */
  contacts?: Contact[]
  alarms?: Alarm[]
  timers?: CountdownTimer[]
  /** Repo Git: quelle con «Blocca AI» non entrano mai nel contesto. */
  gitRepos?: GitRepo[]
  /** Collezioni API: solo nome, descrizione, URL base e nomi delle variabili (mai i valori). */
  apiCollections?: ApiCollection[]
}

interface Detail {
  description: number
  note: number
  doc: number
  email: number
  code: number
  api: number
}

function render(
  data: ChatData,
  now: Date,
  detail: Detail,
  completedLimit: number,
  sources: ChatSources,
  picks: ChatPicks,
): string {
  const allProjects = data.projects.filter((p) => !p.deletedAt)
  const allSprints = data.sprints.filter((s) => !s.deletedAt)
  // I nomi di progetti e sprint servono anche ai task scelti, anche se progetti e sprint non sono inclusi.
  const projectName = new Map(allProjects.map((p) => [p.id, p.name]))
  const sprintName = new Map(allSprints.map((s) => [s.id, s.name]))
  const keep = <T extends { id: string }>(group: ChatSourceId, items: T[]): T[] => {
    const chosen = picks[group]
    if (!chosen) return items
    const set = new Set(chosen)
    return items.filter((i) => set.has(i.id))
  }
  const projects = keep('projects', allProjects)
  const sprints = keep('sprints', allSprints)
  const tasks = keep(
    'tasks',
    data.tasks.filter((t) => !t.deletedAt),
  )
  const notes = keep(
    'notes',
    data.notes.filter((n) => !n.deletedAt),
  )
  const estimates = keep(
    'estimates',
    data.estimates.filter((e) => !e.deletedAt),
  )
  const documents = keep(
    'documents',
    (data.documents ?? []).filter((d) => !d.deletedAt),
  )
  const emails = keep(
    'emails',
    (data.emails ?? []).filter((e) => !e.deletedAt),
  )
  const snippets = keep(
    'snippets',
    (data.snippets ?? []).filter((x) => !x.deletedAt),
  )
  const requests = keep(
    'requests',
    (data.requests ?? []).filter((r) => !r.deletedAt),
  )
  const sqlQueries = keep(
    'sql',
    (data.sqlQueries ?? []).filter((q) => !q.deletedAt),
  )
  const sqlConnections = keep('sql', data.sqlConnections ?? [])
  const sqlCsv = keep('sql', data.sqlCsv ?? [])
  const diagrams = keep(
    'diagrams',
    (data.diagrams ?? []).filter((d) => !d.deletedAt),
  )
  const prompts = keep(
    'prompts',
    (data.prompts ?? []).filter((p) => !p.deletedAt),
  )
  const contacts = keep('contacts', data.contacts ?? [])
  const alarms = keep('alarms', data.alarms ?? [])
  const timers = keep('alarms', data.timers ?? [])
  const repos = keep(
    'repos',
    (data.gitRepos ?? []).filter((r) => !r.aiBlocked),
  )
  const apiCollections = data.apiCollections ?? []

  const open = tasks.filter((t) => !t.completed && t.status !== 'done' && t.status !== 'archived')
  const closed = tasks
    .filter((t) => t.completed || t.status === 'done' || t.status === 'archived')
    .sort((a, b) =>
      (b.completedAt ?? b.updatedAt ?? b.createdAt).localeCompare(
        a.completedAt ?? a.updatedAt ?? a.createdAt,
      ),
    )
  const shownClosed = closed.slice(0, completedLimit)

  const taskLine = (t: Task): string => {
    const subs = t.subtasks ?? []
    const tracked = trackedMinutes({ timeEntries: t.timeEntries ?? [] }, now)
    const fields = [
      `stato ${t.status}`,
      `priorità ${t.priority}`,
      t.dueDate ? `scadenza ${t.dueDate}` : '',
      t.projectId ? `progetto "${projectName.get(t.projectId) ?? '?'}"` : 'senza progetto',
      t.sprintId ? `sprint "${sprintName.get(t.sprintId) ?? '?'}"` : '',
      (t.tags ?? []).length ? `tag ${(t.tags ?? []).join(',')}` : '',
      t.estimateMinutes ? `stima ${Math.round(t.estimateMinutes)}min` : '',
      tracked >= 1 ? `tracciato ${Math.round(tracked)}min` : '',
      subs.length ? `sottotask ${subs.filter((s) => s.completed).length}/${subs.length}` : '',
      t.completedAt ? `completato ${ymd(t.completedAt)}` : '',
      t.recurrence ? 'ricorrente' : '',
    ].filter(Boolean)
    const desc =
      detail.description > 0 && t.description.trim() ? ` — ${clip(t.description, detail.description)}` : ''
    return `- ${t.title} (${fields.join('; ')})${desc}`
  }

  const excluded = CHAT_SOURCES.filter((s) => !sources[s.id]).map((s) => s.label.toLowerCase())
  const counts = groupCounts(data, picks)
  const partial = CHAT_SOURCES.filter((s) => sources[s.id] && picks[s.id]).map(
    (s) => `${s.label.toLowerCase()} (${counts[s.id].shown} su ${counts[s.id].total})`,
  )
  const lines: string[] = [
    `Data odierna: ${now.toISOString().slice(0, 10)}`,
    ...(partial.length
      ? [
          `Per scelta dell'utente di questi gruppi vedi solo una selezione di elementi: ${partial.join(', ')}. Gli altri esistono ma non sono inclusi: se la domanda li riguarda, dillo.`,
        ]
      : []),
    ...(excluded.length
      ? [
          `Gruppi di dati NON inclusi per scelta dell'utente: ${excluded.join(', ')}. Se la domanda li riguarda, dillo e suggerisci di includerli.`,
        ]
      : []),
    'Legenda stati task: backlog, todo (da fare), progress (in corso), review, testing, blocked, paused, done. Priorità: low, medium, high, urgent.',
    ...(sources.projects ? ['', `## Progetti (${projects.length})`] : []),
    ...(sources.projects ? projects : []).map(
      (p) =>
        `- ${p.name} (stato ${p.status}${(p.tags ?? []).length ? `; tag ${(p.tags ?? []).join(',')}` : ''})${
          detail.description > 0 && p.description.trim()
            ? ` — ${clip(p.description, detail.description)}`
            : ''
        }`,
    ),
    ...(sources.sprints ? ['', `## Sprint (${sprints.length})`] : []),
    ...(sources.sprints ? sprints : []).map(
      (s) =>
        `- ${s.name} (stato ${s.status}; progetto "${projectName.get(s.projectId) ?? '?'}"${
          s.startDate || s.dueDate ? `; ${ymd(s.startDate) || '?'} → ${ymd(s.dueDate) || '?'}` : ''
        })`,
    ),
    ...(sources.tasks
      ? [
          '',
          `## Task aperti (${open.length})`,
          ...open.map(taskLine),
          '',
          `## Task completati o archiviati (${closed.length}${shownClosed.length < closed.length ? `, mostrati i ${shownClosed.length} più recenti` : ''})`,
          ...shownClosed.map(taskLine),
        ]
      : []),
    ...(sources.notes ? ['', `## Note adesive (${notes.length})`] : []),
    ...(sources.notes ? notes : []).map((n) => {
      const body = detail.note > 0 && n.content.trim() ? ` — ${clip(n.content, detail.note)}` : ''
      const meta = [
        n.dueDate ? `scadenza ${ymd(n.dueDate)}` : '',
        (n.tags ?? []).length ? `tag ${(n.tags ?? []).join(',')}` : '',
        n.pinned ? 'fissata' : '',
      ]
        .filter(Boolean)
        .join('; ')
      return `- ${n.title.trim() || '(senza titolo)'}${meta ? ` (${meta})` : ''}${body}`
    }),
  ]
  if (sources.documents)
    lines.push(
      '',
      `## Documenti Markdown (${documents.length})`,
      ...documents.map((d) => {
        const meta = [
          (d.tags ?? []).length ? `tag ${d.tags.join(',')}` : '',
          `aggiornato ${ymd(d.updatedAt)}`,
        ]
          .filter(Boolean)
          .join('; ')
        const body = detail.doc > 0 && d.content.trim() ? ` — ${clip(d.content, detail.doc)}` : ''
        return `- ${docTitle(d)} (${meta})${body}`
      }),
    )
  // Le email possono contenere dati personali: email, telefoni, IBAN… diventano segnaposto anche qui.
  const privacy = createPrivacySession()
  if (sources.emails)
    lines.push(
      '',
      `## Email (${emails.length})`,
      ...emails.map((e) => {
        const meta = [
          e.subject ? `oggetto "${privacy.redact(e.subject)}"` : '',
          (e.tags ?? []).length ? `tag ${privacy.redact(e.tags.join(','))}` : '',
          e.result ? 'risposta pronta' : 'bozza',
          `aggiornata ${ymd(e.updatedAt)}`,
        ]
          .filter(Boolean)
          .join('; ')
        const text = e.result || e.draft
        const body = detail.email > 0 && text.trim() ? ` — ${clip(privacy.redact(text), detail.email)}` : ''
        return `- ${privacy.redact(emailTitle(e))} (${meta})${body}`
      }),
    )
  if (sources.snippets)
    lines.push(
      '',
      `## Snippets: snippet JavaScript (${snippets.length})`,
      ...snippets.map((x) => {
        const code = x.code.trim()
        return `- ${x.title.trim() || '(senza titolo)'} (${(x.tags ?? []).length ? `tag ${x.tags.join(',')}; ` : ''}aggiornato ${ymd(x.updatedAt)}; ${code.split('\n').length} righe)${
          detail.code > 0 && code ? fenced('js', code, detail.code) : ''
        }`
      }),
    )
  if (sources.requests)
    lines.push(
      '',
      `## API: richieste HTTP salvate (${requests.length}; credenziali e header sensibili omessi)`,
      ...requests.map((r) => {
        const headers = r.headers
          .filter((h) => h.enabled && h.key.trim())
          .map((h) => (SENSITIVE_NAME.test(h.key) ? `${h.key}: ***` : `${h.key}: ${clip(h.value, 60)}`))
        const params = r.params
          .filter((p) => p.enabled && p.key.trim())
          .map((p) => `${p.key}=${SENSITIVE_NAME.test(p.key) ? '***' : clip(p.value, 60)}`)
        const meta = [
          (r.tags ?? []).length ? `tag ${r.tags.join(',')}` : '',
          r.auth.type !== 'none' ? `autenticazione ${r.auth.type} (non inclusa)` : '',
          params.length ? `parametri ${params.join(', ')}` : '',
          headers.length ? `header ${headers.join(', ')}` : '',
        ].filter(Boolean)
        const rawBody =
          r.bodyType === 'form'
            ? r.form
                .filter((f) => f.enabled && f.key)
                .map((f) => `${f.key}=${SENSITIVE_NAME.test(f.key) ? '***' : f.value}`)
                .join('&')
            : r.body
        const body =
          detail.api > 0 && r.bodyType !== 'none' && rawBody.trim()
            ? ` Body ${r.bodyType}: ${clip(privacy.redact(rawBody), detail.api)}`
            : ''
        return `- ${r.title.trim() || '(senza titolo)'}: ${r.method} ${privacy.redact(safeUrl(r.url))}${meta.length ? ` (${meta.join('; ')})` : ''}${body}`
      }),
    )
  if (sources.sql)
    lines.push(
      '',
      `## SQL (${sqlQueries.length} query salvate, ${sqlConnections.length} connessioni, ${sqlCsv.length} file CSV; password omesse)`,
      ...sqlConnections.map(
        (c) =>
          `- Connessione "${c.name}": ${c.engine}${
            c.engine === 'sqlite'
              ? ` file ${c.file.split(/[\\/]/).pop()}`
              : ` ${c.host}:${c.port}, database ${c.database}`
          }`,
      ),
      ...sqlCsv.map(
        (f) =>
          `- File CSV "${f.table}" (${f.path.split(/[\\/]/).pop()}) caricato come tabella \`${f.table}\``,
      ),
      ...sqlQueries.map((q) => {
        const src = sqlSourceName(q.source, data.sqlConnections)
        return `- Query "${q.title.trim() || '(senza titolo)'}"${src ? ` (sorgente ${src})` : ''}${
          detail.code > 0 && q.sql.trim() ? fenced('sql', q.sql.trim(), detail.code) : ''
        }`
      }),
    )
  if (sources.diagrams)
    lines.push(
      '',
      `## Diagrammi (${diagrams.length})`,
      ...diagrams.map((d) => {
        const labels = d.nodes.map((n) => n.label.trim()).filter(Boolean)
        const meta = `${d.nodes.length} blocchi; ${d.edges.length} collegamenti; aggiornato ${ymd(d.updatedAt)}`
        const body =
          detail.code > 0 && labels.length ? ` — blocchi: ${clip(labels.join(' · '), detail.code)}` : ''
        return `- ${d.title.trim() || '(senza titolo)'} (${meta})${body}`
      }),
    )
  if (sources.prompts)
    lines.push(
      '',
      `## Prompt salvati (${prompts.length})`,
      ...prompts.map((p) => {
        const meta = [
          `tipo ${p.kind}`,
          (p.tags ?? []).length ? `tag ${p.tags.join(',')}` : '',
          (p.variables ?? []).length ? `variabili ${p.variables.join(', ')}` : '',
        ]
          .filter(Boolean)
          .join('; ')
        const text = p.text.trim()
        const body = detail.code > 0 && text ? fenced('text', privacy.redact(text), detail.code) : ''
        return `- ${p.title.trim() || '(senza titolo)'} (${meta})${body}`
      }),
    )
  if (sources.contacts)
    lines.push(
      '',
      `## Contatti (${contacts.length})`,
      ...contacts.map((c) => {
        const meta = [
          c.company ? `azienda ${c.company}` : '',
          c.email ? `email ${privacy.redact(c.email)}` : '',
          c.phone ? `telefono ${privacy.redact(c.phone)}` : '',
          c.callBack ? 'da richiamare' : '',
          (c.tags ?? []).length ? `tag ${c.tags.join(',')}` : '',
        ]
          .filter(Boolean)
          .join('; ')
        const note =
          detail.note > 0 && c.notes.trim() ? ` — ${clip(privacy.redact(c.notes), detail.note)}` : ''
        return `- ${c.name.trim() || '(senza nome)'}${meta ? ` (${meta})` : ''}${note}`
      }),
    )
  if (sources.alarms)
    lines.push(
      '',
      `## Sveglie (${alarms.length}) e timer (${timers.length})`,
      ...alarms.map((a) => {
        const when = a.days.length
          ? `giorni ${a.days.map((d) => WEEK_SHORT[d]).join(',')}`
          : a.date
            ? `data ${a.date}`
            : 'una volta'
        return `- Sveglia ${a.time}${a.label.trim() ? ` "${a.label.trim()}"` : ''} (${when}; ${a.enabled ? 'attiva' : 'disattivata'})`
      }),
      ...timers.map(
        (t) =>
          `- Timer "${t.label.trim() || '(senza nome)'}": durata ${Math.round(t.durationSec / 60)} min, stato ${t.state}`,
      ),
    )
  if (sources.repos)
    lines.push(
      '',
      `## Repo Git (${repos.length}; quelle con «Blocca AI» escluse)`,
      ...repos.map((r) => {
        const desc = detail.note > 0 && r.description.trim() ? ` — ${clip(r.description, detail.note)}` : ''
        return `- ${r.name}${(r.tags ?? []).length ? ` (tag ${r.tags.join(',')})` : ''}${desc}`
      }),
    )
  if (sources.requests && apiCollections.length)
    lines.push(
      '',
      `## API: collezioni (${apiCollections.length}; valori delle variabili omessi)`,
      ...apiCollections.map((c) => {
        const vars = c.variables.map((v) => v.key).filter(Boolean)
        const desc = c.description.trim() ? ` — ${clip(c.description, 200)}` : ''
        return `- ${c.name}: base ${privacy.redact(safeUrl(c.baseUrl))}${vars.length ? `; variabili ${vars.join(', ')}` : ''}${desc}`
      }),
    )
  if (sources.estimates && estimates.length) {
    lines.push('', `## Stime AI (${estimates.length})`)
    for (const e of estimates)
      lines.push(
        `- ${e.name}${e.projectId ? ` (progetto "${projectName.get(e.projectId) ?? '?'}")` : ''}: ${e.result.totalHours}h totali`,
      )
  }
  return lines.join('\n')
}

/**
 * Testo con tutti i dati (progetti, sprint, task, note, stime) da dare all'AI come contesto.
 * Se supera `maxChars` riduce prima i dettagli (descrizioni, contenuto delle note), poi i task
 * completati più vecchi; come ultima risorsa tronca.
 */
export function buildDataContext(
  data: ChatData,
  now: Date,
  maxChars = DATA_CONTEXT_MAX_CHARS,
  sources: ChatSources = ALL_SOURCES,
  picks: ChatPicks = {},
): string {
  const levels: [Detail, number][] = [
    [{ description: 240, note: 600, doc: 1500, email: 600, code: 1500, api: 400 }, Number.POSITIVE_INFINITY],
    [{ description: 80, note: 200, doc: 400, email: 200, code: 400, api: 120 }, Number.POSITIVE_INFINITY],
    [{ description: 0, note: 80, doc: 100, email: 80, code: 0, api: 0 }, 300],
    [{ description: 0, note: 0, doc: 0, email: 0, code: 0, api: 0 }, 100],
    [{ description: 0, note: 0, doc: 0, email: 0, code: 0, api: 0 }, 0],
  ]
  let text = ''
  for (const [detail, completedLimit] of levels) {
    text = render(data, now, detail, completedLimit, sources, picks)
    if (text.length <= maxChars) return text
  }
  return `${text.slice(0, maxChars)}\n[…dati troncati per dimensione]`
}

export const CHAT_SYSTEM = `Sei l'assistente integrato in Dev Hub, l'app personale di uno sviluppatore per gestire stime, progetti, sprint, task, calendario e note.
Rispondi in italiano, in modo chiaro e conciso, basandoti SOLO sui dati forniti qui sotto (progetti, sprint, task, note, documenti Markdown, email, stime, snippet di codice, richieste API e collezioni, query e connessioni SQL, diagrammi, prompt, contatti, sveglie e timer, repo Git, eventuali allegati PDF/Markdown). Se un'informazione non è nei dati, dillo invece di inventarla.
Sei in sola lettura: non puoi creare, modificare o eliminare nulla; se l'utente lo chiede, spiega cosa farebbe lui nell'app (può anche usare i comandi /task e /note per creare un task o una nota al volo).
Quando elenchi task o scadenze, cita i titoli e le date esatte. Usa Markdown semplice (elenchi, grassetto) senza esagerare.`

/** Testo degli allegati della conversazione per il contesto (vuoto se non ce ne sono). */
export const attachmentsText = (file: ChatFile): string => attachmentsContext(file.attachments ?? [])
