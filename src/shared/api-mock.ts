import { METHODS, normalizeKeyValues } from './api'
import { splitTarget } from './openapi'
import type {
  ApiCollection,
  ApiMock,
  ApiRequest,
  ApiSavedResponse,
  HttpMethod,
  MockError,
  MockRoute,
} from './types'

export const MOCK_HOST = '127.0.0.1'
export const MOCK_MIN_PORT = 1024
export const MOCK_MAX_PORT = 65535
export const MOCK_DEFAULT_PORT = 4010
export const MAX_ROUTES = 200
export const MAX_ERRORS = 50
export const MAX_MOCK_BODY = 200_000
export const MAX_MOCK_DELAY = 10_000
export const MAX_LOG = 100

const SLUG = /^[a-z0-9][a-z0-9-]{0,39}$/
const HEADER_NAME = /^[A-Za-z0-9-]{1,64}$/
const ID = /^[a-zA-Z0-9-]{1,64}$/

const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '')
const num = (v: unknown, min: number, max: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback
const stamp = (v: unknown): string => (typeof v === 'string' && v ? v : new Date(0).toISOString())

/** Percorso senza barra finale (tranne la radice). */
export const normalizePath = (path: string): string =>
  path.length > 1 ? path.replace(/\/+$/, '') || '/' : '/'

export function normalizeError(raw: Partial<MockError>): MockError {
  return {
    id: text(raw.id, 64),
    status: num(raw.status, 400, 599, 500),
    contentType: text(raw.contentType, 120) || 'application/json; charset=utf-8',
    body: text(raw.body, MAX_MOCK_BODY),
  }
}

export function normalizeRoute(raw: Partial<MockRoute>): MockRoute {
  return {
    id: text(raw.id, 64),
    enabled: raw.enabled !== false,
    method: METHODS.find((m) => m === raw.method) ?? 'GET',
    path: text(raw.path, 200) || '/',
    status: num(raw.status, 100, 599, 200),
    contentType: text(raw.contentType, 120) || 'application/json; charset=utf-8',
    headers: normalizeKeyValues(raw.headers),
    body: text(raw.body, MAX_MOCK_BODY),
    delayMs: num(raw.delayMs, 0, MAX_MOCK_DELAY, 0),
    errors: (Array.isArray(raw.errors) ? raw.errors : []).slice(0, MAX_ERRORS).map(normalizeError),
  }
}

export function normalizeMock(raw: Partial<ApiMock>): ApiMock {
  return {
    id: text(raw.id, 64),
    name: text(raw.name, 120),
    collectionId: text(raw.collectionId, 64),
    slug: text(raw.slug, 40),
    cors: raw.cors === true,
    apiKey: {
      enabled: raw.apiKey?.enabled === true,
      header: text(raw.apiKey?.header, 64) || 'X-API-Key',
      value: text(raw.apiKey?.value, 500),
    },
    routes: (Array.isArray(raw.routes) ? raw.routes : []).slice(0, MAX_ROUTES).map(normalizeRoute),
    createdAt: stamp(raw.createdAt),
    updatedAt: stamp(raw.updatedAt),
  }
}

/** Controllo prima del salvataggio: indirizzo, una collezione per mock, API key, route. Null = valido. */
export function validateMock(mock: ApiMock, others: ApiMock[]): string | null {
  if (!ID.test(mock.id)) return 'Id del mock non valido.'
  if (!mock.collectionId) return 'Scegli la collezione.'
  if (!SLUG.test(mock.slug))
    return 'L’indirizzo può contenere solo lettere minuscole, cifre e trattini (massimo 40 caratteri).'
  const rest = others.filter((o) => o.id !== mock.id)
  if (rest.some((o) => o.slug === mock.slug))
    return `L’indirizzo «${mock.slug}» è già usato da un altro mock.`
  if (rest.some((o) => o.collectionId === mock.collectionId)) return 'Questa collezione ha già un mock.'
  if (mock.apiKey.enabled) {
    if (!HEADER_NAME.test(mock.apiKey.header)) return 'Il nome dell’header della API key non è valido.'
    if (!mock.apiKey.value.trim()) return 'Scrivi il valore della API key.'
  }
  const seen = new Set<string>()
  for (const r of mock.routes) {
    if (!r.path.startsWith('/')) return `Il percorso «${r.path}» deve iniziare con /.`
    const key = `${r.method} ${normalizePath(r.path)}`
    if (seen.has(key)) return `Route duplicata: ${key}.`
    seen.add(key)
  }
  return null
}

/** Percorso in forma express (`/users/:id`) → espressione regolare e nomi dei parametri. */
export function compileRoute(path: string): { pattern: RegExp; names: string[] } {
  const names: string[] = []
  const body = normalizePath(path)
    .split('/')
    .map((seg) => {
      if (seg.startsWith(':') && seg.length > 1) {
        names.push(seg.slice(1))
        return '([^/]+)'
      }
      return seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    })
    .join('/')
  return { pattern: new RegExp(`^${body}$`), names }
}

const safeDecode = (value: string): string => {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/** Route attiva per metodo e percorso, con i parametri (`:id`) già decodificati. */
export function matchRoute(
  routes: MockRoute[],
  method: string,
  path: string,
): { route: MockRoute; params: Record<string, string> } | null {
  for (const route of routes) {
    if (!route.enabled || route.method !== method) continue
    const { pattern, names } = compileRoute(route.path)
    const m = pattern.exec(normalizePath(path))
    if (m) return { route, params: Object.fromEntries(names.map((n, i) => [n, safeDecode(m[i + 1] ?? '')])) }
  }
  return null
}

/** Mock a cui appartiene un percorso (`/<slug>/…`), con la parte restante. */
export function findMock(mocks: ApiMock[], pathname: string): { mock: ApiMock; rest: string } | null {
  for (const mock of mocks) {
    const prefix = `/${mock.slug}`
    if (pathname === prefix || pathname.startsWith(`${prefix}/`))
      return { mock, rest: pathname.slice(prefix.length) || '/' }
  }
  return null
}

/** API key: se attiva, l'header deve contenere esattamente il valore impostato. */
export function checkApiKey(mock: ApiMock, headers: Record<string, string | string[] | undefined>): boolean {
  if (!mock.apiKey.enabled) return true
  const raw = headers[mock.apiKey.header.toLowerCase()]
  return (Array.isArray(raw) ? raw[0] : raw) === mock.apiKey.value
}

export function corsHeaders(mock: ApiMock): Record<string, string> {
  if (!mock.cors) return {}
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': METHODS.join(', '),
    'Access-Control-Allow-Headers': '*',
  }
}

/** Stato errore richiesto con `?mock_error=404` oppure con l'header `X-Mock-Error: 404`; null se assente o non valido. */
export function parseTrigger(
  query: URLSearchParams,
  headers: Record<string, string | string[] | undefined>,
): number | null {
  const raw =
    query.get('mock_error') ??
    (Array.isArray(headers['x-mock-error']) ? headers['x-mock-error'][0] : headers['x-mock-error']) ??
    ''
  const n = Number(raw)
  return raw !== '' && Number.isInteger(n) && n >= 100 && n <= 599 ? n : null
}

export interface MockReply {
  status: number
  contentType: string
  headers: [string, string][]
  body: string
  delayMs: number
  error: boolean
}

/** Risposta da inviare: quella della route, oppure l'errore richiesto se la route ne ha uno con quello stato. */
export function resolveReply(route: MockRoute, trigger: number | null): MockReply {
  const err = trigger !== null ? route.errors.find((e) => e.status === trigger) : undefined
  if (err)
    return {
      status: err.status,
      contentType: err.contentType,
      headers: [],
      body: err.body,
      delayMs: route.delayMs,
      error: true,
    }
  return {
    status: route.status,
    contentType: route.contentType,
    headers: route.headers.filter((h) => h.enabled && h.key.trim()).map((h) => [h.key.trim(), h.value]),
    body: route.body,
    delayMs: route.delayMs,
    error: false,
  }
}

export function mockUrl(port: number, slug: string): string {
  return `http://${MOCK_HOST}:${port}/${slug}`
}

/** Voce del registro delle richieste ricevute dal mock. */
export interface MockLogEntry {
  /** Istante di arrivo (ISO). */
  at: string
  /** Id del mock che ha gestito la richiesta; vuoto se l'indirizzo non appartiene a nessun mock. */
  mockId: string
  method: string
  /** Percorso dopo lo slug del mock. */
  path: string
  /** Query string, con il punto interrogativo. */
  query: string
  status: number
  mock: string
  /** Percorso della route trovata, null se nessuna route ha risposto. */
  route: string | null
  error: boolean
  /** Durata della risposta in millisecondi. */
  ms: number
}

/** Stato del server locale mostrato nell'interfaccia. */
export interface MockServerState {
  running: boolean
  port: number
  log: MockLogEntry[]
}

export function validPort(value: number): string | null {
  return Number.isInteger(value) && value >= MOCK_MIN_PORT && value <= MOCK_MAX_PORT
    ? null
    : `Porta non valida (da ${MOCK_MIN_PORT} a ${MOCK_MAX_PORT}).`
}

/** Mock di una collezione a partire da una richiesta e, se c'è, la sua ultima risposta salvata. */
export function routeFromRequest(
  req: ApiRequest,
  collections: ApiCollection[],
  saved: ApiSavedResponse | undefined,
): MockRoute {
  const target = splitTarget(req.url, collections, req.collectionId)
  const path = target.path.replace(/\{([^}]+)\}/g, ':$1')
  const status = saved && saved.status >= 100 && saved.status <= 599 ? saved.status : 200
  return normalizeRoute({
    id: crypto.randomUUID(),
    enabled: true,
    method: (METHODS.includes(req.method as HttpMethod) ? req.method : 'GET') as HttpMethod,
    path,
    status,
    contentType: saved?.contentType || 'application/json; charset=utf-8',
    body: saved?.body ?? '',
    headers: [],
    delayMs: 0,
    errors: [],
  })
}
