// Accesso remoto: logica pura (validazione degli input REST, nomi file, URL).
// Niente moduli di Node: lo importa anche la SPA remota.
import type { CalendarEvent, EventType } from './planner/scheduler'
import type { Priority, Status } from './types'

export const REMOTE_DEFAULT_PORT = 4780
export const REMOTE_MAX_UPLOAD = 50 * 1024 * 1024
export const REMOTE_MAX_JSON = 2 * 1024 * 1024
/** Dopo tanti tentativi con token errato da uno stesso indirizzo il server lo ignora per un po'. */
export const REMOTE_MAX_FAILS = 10
export const REMOTE_BLOCK_MS = 5 * 60_000

/** Indirizzo IPv4 di un adattatore di rete del PC (es. «Wi-Fi» → 192.168.1.17). */
export interface RemoteAddress {
  address: string
  name: string
}

export interface RemoteState {
  running: boolean
  /** Indirizzo IPv4 su cui il server ascolta (null se non è in esecuzione). */
  address: string | null
  url: string | null
  /** Indirizzi IPv4 della rete locale disponibili, prima quelli reali e poi quelli virtuali. */
  addresses: RemoteAddress[]
  port: number
  /** Dispositivi che hanno usato il token (indirizzo + ultimo accesso). */
  clients: { ip: string; lastSeen: string }[]
  /** Se il server richiede il codice di accesso (token nel QR). */
  requireToken: boolean
}

export interface RemoteStartInput {
  address: string
  port: number
  /** Assente = true: il codice di accesso è richiesto. */
  requireToken?: boolean
}

export interface RemoteFile {
  name: string
  size: number
  modifiedAt: string
}

export const validPort = (p: unknown): p is number =>
  typeof p === 'number' && Number.isInteger(p) && p >= 1024 && p <= 65535

export const isIpv4 = (s: unknown): s is string =>
  typeof s === 'string' && /^(\d{1,3})(\.\d{1,3}){3}$/.test(s) && s.split('.').every((n) => Number(n) <= 255)

/**
 * Adattatori virtuali o di tunnel (Hyper-V, WSL, Docker, VPN…): il telefono non li raggiunge,
 * quindi non sono mai l'indirizzo predefinito. Nomi Windows (es. «vEthernet (WSL)») e Linux (docker0, br-…).
 */
const VIRTUAL_ADAPTER =
  /\b(vethernet|wsl|hyper-v|virtualbox|vmware|docker\d*|veth\w*|br-\w*|virbr\d*|tailscale|zerotier|wireguard|openvpn|vpn|tun\d*|tap\d*|loopback)\b/i

export const isVirtualAdapter = (name: string): boolean => VIRTUAL_ADAPTER.test(name)

/** Ordina gli indirizzi: prima quelli di adattatori reali, poi i virtuali (ordine interno invariato). */
export function sortAddresses(list: RemoteAddress[]): RemoteAddress[] {
  return [...list].sort((a, b) => Number(isVirtualAdapter(a.name)) - Number(isVirtualAdapter(b.name)))
}

/** Indirizzo da proporre di default: il primo di un adattatore reale, altrimenti il primo disponibile. */
export function preferredAddress(list: RemoteAddress[]): RemoteAddress | null {
  return list.find((a) => !isVirtualAdapter(a.name)) ?? list[0] ?? null
}

/**
 * URL da mettere nel QR: il token sta nel frammento, che il browser non manda mai al server.
 * Senza token (`null`) l'URL è semplice.
 */
export const remoteUrl = (address: string, port: number, token: string | null): string =>
  token === null ? `http://${address}:${port}/` : `http://${address}:${port}/#t=${token}`

/** Nome file accettato per l'upload/download: niente percorsi, caratteri riservati o nomi speciali. */
export function safeFileName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const name = raw.normalize('NFC').trim()
  if (!name || name.length > 200 || name === '.' || name === '..') return null
  if (/[\\/:*?"<>|]/.test(name) || /[. ]$/.test(name)) return null
  if ([...name].some((c) => c.charCodeAt(0) < 32)) return null
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(name)) return null
  return name
}

/** Se il nome esiste già aggiunge ` (2)`, ` (3)`… prima dell'estensione. */
export function uniqueName(name: string, taken: Set<string>): string {
  if (!taken.has(name.toLowerCase())) return name
  const dot = name.lastIndexOf('.')
  const base = dot > 0 ? name.slice(0, dot) : name
  const ext = dot > 0 ? name.slice(dot) : ''
  for (let i = 2; ; i++) {
    const candidate = `${base} (${i})${ext}`
    if (!taken.has(candidate.toLowerCase())) return candidate
  }
}

// ───────── Validazione dei corpi JSON ─────────

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown, max: number): string | undefined =>
  typeof v === 'string' ? v.slice(0, max) : undefined
const DATE = /^\d{4}-\d{2}-\d{2}$/
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const DATETIME = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d(:00)?$/

const PRIORITIES: Priority[] = ['low', 'medium', 'high', 'urgent']
const STATUSES: Status[] = [
  'backlog',
  'todo',
  'progress',
  'review',
  'testing',
  'blocked',
  'paused',
  'done',
  'archived',
]
/** Tipi di evento creabili da remoto: quelli generati dal piano restano al PC. */
export const REMOTE_EVENT_TYPES: EventType[] = [
  'MEETING',
  'CUSTOM',
  'FIXED',
  'EMERGENCY',
  'LEAVE',
  'VACATION',
]

export interface TaskPatch {
  title?: string
  description?: string
  completed?: boolean
  priority?: Priority
  status?: Status
  dueDate?: string | null
}

export function parseTaskPatch(raw: unknown): TaskPatch {
  if (!isObj(raw)) return {}
  const p: TaskPatch = {}
  const title = str(raw.title, 300)
  if (title !== undefined) p.title = title
  const description = str(raw.description, 100_000)
  if (description !== undefined) p.description = description
  if (typeof raw.completed === 'boolean') p.completed = raw.completed
  if (PRIORITIES.includes(raw.priority as Priority)) p.priority = raw.priority as Priority
  if (STATUSES.includes(raw.status as Status)) p.status = raw.status as Status
  if (raw.dueDate === null || (typeof raw.dueDate === 'string' && DATE.test(raw.dueDate)))
    p.dueDate = raw.dueDate as string | null
  return p
}

export interface TextPatch {
  title?: string
  content?: string
}

/** Note e documenti: titolo e testo Markdown. */
export function parseTextPatch(raw: unknown): TextPatch {
  if (!isObj(raw)) return {}
  const p: TextPatch = {}
  const title = str(raw.title, 300)
  if (title !== undefined) p.title = title
  const content = str(raw.content, 1_000_000)
  if (content !== undefined) p.content = content
  return p
}

export interface EmailPatch {
  title?: string
  subject?: string
  draft?: string
  result?: string
}

export function parseEmailPatch(raw: unknown): EmailPatch {
  if (!isObj(raw)) return {}
  const p: EmailPatch = {}
  for (const k of ['title', 'subject', 'draft', 'result'] as const) {
    const v = str(raw[k], k === 'title' || k === 'subject' ? 300 : 200_000)
    if (v !== undefined) p[k] = v
  }
  return p
}

export interface AlarmPatch {
  label?: string
  time?: string
  days?: number[]
  date?: string | null
  enabled?: boolean
  sound?: boolean
}

export function parseAlarmPatch(raw: unknown): AlarmPatch {
  if (!isObj(raw)) return {}
  const p: AlarmPatch = {}
  const label = str(raw.label, 100)
  if (label !== undefined) p.label = label
  if (typeof raw.time === 'string' && TIME.test(raw.time)) p.time = raw.time
  if (Array.isArray(raw.days))
    p.days = [...new Set(raw.days.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))]
  if (raw.date === null || (typeof raw.date === 'string' && DATE.test(raw.date)))
    p.date = raw.date as string | null
  if (typeof raw.enabled === 'boolean') p.enabled = raw.enabled
  if (typeof raw.sound === 'boolean') p.sound = raw.sound
  return p
}

export type EventInput = Pick<CalendarEvent, 'title' | 'start' | 'end' | 'type'> & { meetLink?: string }

/** Evento creato o modificato da remoto: sempre `manual`, inizio prima della fine, stesso giorno. */
export function parseEventInput(raw: unknown): EventInput | null {
  if (!isObj(raw)) return null
  const title = str(raw.title, 200)?.trim()
  const { start, end } = raw
  if (!title || typeof start !== 'string' || typeof end !== 'string') return null
  if (!DATETIME.test(start) || !DATETIME.test(end)) return null
  const s = start.length === 16 ? `${start}:00` : start
  const e = end.length === 16 ? `${end}:00` : end
  if (s.slice(0, 10) !== e.slice(0, 10) || s >= e) return null
  const type = REMOTE_EVENT_TYPES.includes(raw.type as EventType) ? (raw.type as EventType) : 'CUSTOM'
  const link = str(raw.meetLink, 500)?.trim()
  return {
    title,
    start: s,
    end: e,
    type,
    ...(link && /^https:\/\//.test(link) ? { meetLink: link } : {}),
  }
}

/** Chiave della settimana (lunedì) di una data `YYYY-MM-DD`. */
export function weekKeyOf(day: string): string | null {
  if (!DATE.test(day)) return null
  const [y, m, d] = day.split('-').map(Number) as [number, number, number]
  const date = new Date(y, m - 1, d)
  if (date.getMonth() !== m - 1) return null
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7))
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

// ───────── Testo dal telefono al PC ─────────

/** Dimensione massima di un testo inviato dal dispositivo (anche per la lettura sul PC). */
export const REMOTE_MAX_TEXT = 200_000

/** Valida il testo inviato dal dispositivo: non vuoto e dentro il limite. */
export function parseTextSend(raw: unknown): string {
  if (!isObj(raw) || typeof raw.text !== 'string') throw new Error('Testo mancante.')
  const text = raw.text.replace(/\r\n/g, '\n').trim()
  if (!text) throw new Error('Il testo è vuoto.')
  if (new TextEncoder().encode(text).length > REMOTE_MAX_TEXT)
    throw new Error('Testo troppo lungo (max 200 KB).')
  return text
}

/** Nome del file di testo nella cartella di scambio, es. `testo-20261213-093015.txt`. */
export function textFileName(now: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  const day = `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}`
  return `testo-${day}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}.txt`
}

/** Vero se il nome è un file di testo inviato con l'accesso remoto (letto con «Copia testo» sul PC). */
export const isTextFileName = (name: string): boolean => name.toLowerCase().endsWith('.txt')
