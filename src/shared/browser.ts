/** Browser interno: logica pura (indirizzi, siti fissati, schede). */
import { normalizeSiteIcon, type SiteIconName } from './site-icons'

/** Sito fissato come voce della sidebar: un file `browsersites/<id>.json`. */
export interface BrowserSite {
  id: string
  name: string
  url: string
  /** Icona nella sidebar, dal catalogo `shared/site-icons.ts`. */
  icon: SiteIconName
  createdAt: string
  updatedAt: string
}

/** Stato di una scheda inviato dal main al renderer. */
export interface BrowserTabState {
  id: string
  /** Sito fissato a cui appartiene la scheda, null per le schede libere. */
  siteId: string | null
  url: string
  title: string
  loading: boolean
  /** Pagina di errore da mostrare al posto del sito, null se è tutto a posto. */
  error: BrowserError | null
  canGoBack: boolean
  canGoForward: boolean
}

/** Errore di una scheda: di rete (la pagina non è arrivata) o HTTP (il server ha risposto 4xx/5xx). */
export interface BrowserError {
  kind: 'network' | 'http'
  /** Codice HTTP (404…) o codice di rete di Chromium (-105…). */
  code: number
  title: string
  message: string
}

/** Rettangolo (pixel CSS della finestra) in cui mostrare il sito. */
export interface BrowserBounds {
  x: number
  y: number
  width: number
  height: number
}

/** Comandi su una scheda accettati dal main. */
export const TAB_ACTIONS = ['back', 'forward', 'reload', 'stop'] as const
export type TabAction = (typeof TAB_ACTIONS)[number]
export const isTabAction = (v: unknown): v is TabAction =>
  typeof v === 'string' && (TAB_ACTIONS as readonly string[]).includes(v)

export const SITE_NAME_MAX = 60
export const URL_MAX = 2048
/** Prefisso degli id della sidebar che indicano un sito fissato. */
export const SITE_NAV_PREFIX = 'site:'

/** Solo http e https: niente file:, javascript:, data: o protocolli dell'app. */
export function isWebUrl(url: string): boolean {
  if (typeof url !== 'string' || url.length > URL_MAX) return false
  try {
    const u = new URL(url)
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname !== ''
  } catch {
    return false
  }
}

/**
 * Indirizzo scritto dall'utente → URL completo, o null se non è un indirizzo web.
 * Senza protocollo si aggiunge https:// (http:// per localhost e indirizzi IP locali).
 */
export function normalizeUrl(input: string): string | null {
  const text = String(input ?? '').trim()
  if (!text || /\s/.test(text)) return null
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text)
  if (!hasScheme && /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(text)) return null // es. javascript:, mailto:
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i.test(text)
  const candidate = hasScheme ? text : `${local ? 'http' : 'https'}://${text}`
  if (!isWebUrl(candidate)) return null
  const host = new URL(candidate).hostname
  if (!hasScheme && !local && !host.includes('.')) return null
  return new URL(candidate).toString()
}

/** URL di una ricerca Google; null se la ricerca è vuota. */
export function googleSearchUrl(query: string): string | null {
  const q = String(query ?? '').trim()
  return q ? `https://www.google.com/search?q=${encodeURIComponent(q)}` : null
}

/** Comando nella barra degli indirizzi: `/search testo` cerca su Google, `/ai testo` chiede all'assistente. */
export type BarCommand =
  | { kind: 'url'; text: string }
  | { kind: 'search'; url: string }
  | { kind: 'ai'; question: string }
  | { kind: 'empty'; command: 'search' | 'ai' }

export function parseBarCommand(input: string): BarCommand {
  const text = String(input ?? '').trim()
  const m = /^\/(search|ai)(?:\s+([\s\S]*))?$/i.exec(text)
  if (!m) return { kind: 'url', text }
  const command = (m[1] as string).toLowerCase() as 'search' | 'ai'
  const rest = (m[2] ?? '').trim()
  if (!rest) return { kind: 'empty', command }
  return command === 'search'
    ? { kind: 'search', url: googleSearchUrl(rest) ?? '' }
    : { kind: 'ai', question: rest }
}

/** Nome predefinito di un sito: l'host senza www. */
export function siteNameFromUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

/** Rende valido un sito letto da disco o arrivato via IPC. */
export function normalizeBrowserSite(raw: Partial<BrowserSite>): BrowserSite {
  const now = new Date().toISOString()
  const url = typeof raw.url === 'string' && isWebUrl(raw.url) ? raw.url : ''
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, SITE_NAME_MAX) : ''
  return {
    id: String(raw.id ?? ''),
    name: name || siteNameFromUrl(url),
    url,
    icon: normalizeSiteIcon(raw.icon),
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : now,
  }
}

/** Errore in italiano, o null se il sito si può salvare. */
export function siteError(site: Pick<BrowserSite, 'name' | 'url'>): string | null {
  if (!isWebUrl(site.url)) return 'Indirizzo non valido: usa un sito http o https.'
  if (site.name.trim().length > SITE_NAME_MAX)
    return `Il nome può avere al massimo ${SITE_NAME_MAX} caratteri.`
  return null
}

export const siteNavId = (id: string): string => `${SITE_NAV_PREFIX}${id}`
export const siteIdFromNav = (navId: string): string | null =>
  navId.startsWith(SITE_NAV_PREFIX) ? navId.slice(SITE_NAV_PREFIX.length) || null : null

/** Rettangolo valido (numeri finiti, arrotondati, non negativi) o null. */
export function parseBounds(raw: unknown): BrowserBounds | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const vals = [o.x, o.y, o.width, o.height]
  if (!vals.every((v) => typeof v === 'number' && Number.isFinite(v))) return null
  const [x, y, width, height] = (vals as number[]).map((v) => Math.max(0, Math.round(v)))
  return {
    x: x as number,
    y: y as number,
    width: width as number,
    height: height as number,
  }
}

/** Errori di rete di Chromium più comuni (codici di net_error_list.h) spiegati in italiano. */
const LOAD_ERRORS: Record<number, string> = {
  [-105]: 'Indirizzo non trovato: il dominio non esiste o è scritto male.',
  [-106]: 'Nessuna connessione a Internet.',
  [-102]: 'Il server ha rifiutato la connessione.',
  [-118]: 'Il server non risponde (tempo scaduto).',
  [-7]: 'Il server non risponde (tempo scaduto).',
  [-137]: 'Indirizzo non trovato: il dominio non esiste o è scritto male.',
  [-200]: 'Certificato HTTPS non valido per questo sito.',
  [-201]: 'Certificato HTTPS scaduto o non ancora valido.',
  [-202]: 'Certificato HTTPS non riconosciuto.',
  [-107]: 'Errore nella connessione sicura (SSL).',
  [-21]: 'La rete è cambiata durante il caricamento: riprova.',
}

/**
 * Messaggio per un caricamento fallito, o null se non va mostrato
 * (-3 = navigazione annullata, per esempio da un'altra navigazione o da un download).
 */
export function loadErrorMessage(code: number, description: string): BrowserError | null {
  if (code === -3 || code === 0) return null
  return {
    kind: 'network',
    code,
    title: 'Impossibile aprire la pagina',
    message: LOAD_ERRORS[code] ?? `La pagina non si è caricata (${description || 'errore'} ${code}).`,
  }
}

const HTTP_ERRORS: Record<number, [string, string]> = {
  400: ['Richiesta non valida', 'Il server non ha capito la richiesta: controlla l’indirizzo.'],
  401: ['Accesso richiesto', 'Per vedere questa pagina devi accedere al sito.'],
  403: ['Accesso negato', 'Il server non ti permette di vedere questa pagina.'],
  404: ['Pagina non trovata', 'La pagina non esiste o è stata spostata: controlla l’indirizzo.'],
  408: ['Tempo scaduto', 'Il server ha impiegato troppo a rispondere.'],
  410: ['Pagina rimossa', 'La pagina non è più disponibile.'],
  429: ['Troppe richieste', 'Il sito ha ricevuto troppe richieste: aspetta un po’ e riprova.'],
  500: ['Errore del server', 'Il sito ha avuto un problema interno.'],
  502: ['Gateway non valido', 'Il server intermedio ha ricevuto una risposta non valida.'],
  503: ['Servizio non disponibile', 'Il sito è in manutenzione o sovraccarico.'],
  504: ['Tempo scaduto', 'Il server intermedio non ha ricevuto risposta in tempo.'],
}

/** Pagina di errore per una risposta HTTP della pagina principale; null se non è un errore (< 400). */
export function httpError(code: number, statusText: string): BrowserError | null {
  if (!Number.isInteger(code) || code < 400 || code > 599) return null
  const [title, message] = HTTP_ERRORS[code] ?? [
    statusText.trim() || (code < 500 ? 'Errore nella richiesta' : 'Errore del server'),
    code < 500 ? 'Il sito ha rifiutato la richiesta.' : 'Il sito ha avuto un problema.',
  ]
  return { kind: 'http', code, title, message }
}

/** Titolo da mostrare sulla scheda. */
export const tabLabel = (tab: Pick<BrowserTabState, 'title' | 'url'>): string =>
  tab.title.trim() || siteNameFromUrl(tab.url) || 'Nuova scheda'

/**
 * Scheda da mostrare dopo averne chiusa una: la successiva nella stessa lista, altrimenti la precedente.
 */
export function nextActiveTab(ids: string[], closed: string, active: string | null): string | null {
  if (active !== closed) return active
  const i = ids.indexOf(closed)
  const rest = ids.filter((id) => id !== closed)
  if (rest.length === 0) return null
  return rest[Math.min(Math.max(i, 0), rest.length - 1)] ?? null
}
