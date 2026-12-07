import { cleanTags } from './tags'
import type { ApiRequest, ApiSavedResponse, AuthType, BodyType, HttpMethod, KeyValue } from './types'

export const METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']
export const BODY_TYPES: { id: BodyType; label: string }[] = [
  { id: 'none', label: 'Nessuno' },
  { id: 'json', label: 'JSON' },
  { id: 'text', label: 'Testo' },
  { id: 'form', label: 'Form (urlencoded)' },
]
export const AUTH_TYPES: { id: AuthType; label: string }[] = [
  { id: 'none', label: 'Nessuna' },
  { id: 'bearer', label: 'Bearer token' },
  { id: 'basic', label: 'Basic (utente e password)' },
]

export const MAX_RESPONSE_BYTES = 5 * 1024 * 1024
export const MIN_TIMEOUT_SEC = 1
export const MAX_TIMEOUT_SEC = 120

const nonEmpty = (list: KeyValue[]): KeyValue[] => list.filter((p) => p.enabled && p.key.trim())

const utf8Base64 = (text: string): string => btoa(String.fromCharCode(...new TextEncoder().encode(text)))

const PATH_VAR = /(?<=\/):([A-Za-z_][\w-]*)/g

/** Parte dell'URL prima di `?` e `#`: le variabili di percorso (`/posts/:id`) vivono solo lì. */
const splitPath = (url: string): [string, string] => {
  const cut = url.search(/[?#]/)
  return cut < 0 ? [url, ''] : [url.slice(0, cut), url.slice(cut)]
}

/** Nomi delle variabili di percorso presenti nell'URL (`/posts/:id/commenti/:cid` → id, cid), senza doppioni. */
export function pathVarNames(url: string): string[] {
  const [path] = splitPath(url.trim())
  return [...new Set([...path.matchAll(PATH_VAR)].map((m) => m[1] as string))]
}

/** URL completo: sostituisce le variabili di percorso, aggiunge lo schema se manca (http per localhost, https altrimenti) e i parametri attivi. */
export function buildRequestUrl(url: string, params: KeyValue[], pathVars: KeyValue[] = []): string {
  let raw = url.trim()
  if (!raw) throw new Error('Scrivi un URL.')
  const [path, rest] = splitPath(raw)
  raw =
    path.replace(PATH_VAR, (_m, name: string) => {
      const v = pathVars.find((x) => x.key === name)?.value ?? ''
      if (v === '')
        throw new Error(`Manca il valore della variabile di percorso :${name} (scheda Parametri).`)
      return encodeURIComponent(v)
    }) + rest
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw)
    ? raw
    : `${/^(localhost|127\.|0\.0\.0\.0|\[::1\])/i.test(raw) ? 'http' : 'https'}://${raw}`
  let parsed: URL
  try {
    parsed = new URL(withScheme)
  } catch {
    throw new Error(`URL non valido: ${raw}`)
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
    throw new Error('Sono ammessi solo URL http e https.')
  for (const p of nonEmpty(params)) parsed.searchParams.append(p.key.trim(), p.value)
  return parsed.toString()
}

const hasHeader = (pairs: [string, string][], name: string): boolean =>
  pairs.some(([k]) => k.toLowerCase() === name.toLowerCase())

/** Header attivi + autenticazione + Content-Type automatico (se non li hai già impostati tu). */
export function buildHeaders(req: ApiRequest): [string, string][] {
  const pairs: [string, string][] = nonEmpty(req.headers).map((h) => [h.key.trim(), h.value])
  if (!hasHeader(pairs, 'authorization')) {
    if (req.auth.type === 'bearer' && req.auth.token.trim())
      pairs.push(['Authorization', `Bearer ${req.auth.token.trim()}`])
    else if (req.auth.type === 'basic' && (req.auth.username || req.auth.password))
      pairs.push(['Authorization', `Basic ${utf8Base64(`${req.auth.username}:${req.auth.password}`)}`])
  }
  if (!hasHeader(pairs, 'content-type') && canHaveBody(req.method)) {
    if (req.bodyType === 'json') pairs.push(['Content-Type', 'application/json'])
    else if (req.bodyType === 'form') pairs.push(['Content-Type', 'application/x-www-form-urlencoded'])
    else if (req.bodyType === 'text') pairs.push(['Content-Type', 'text/plain; charset=utf-8'])
  }
  return pairs
}

export const canHaveBody = (method: HttpMethod): boolean => method !== 'GET' && method !== 'HEAD'

/** Corpo da inviare (undefined = nessun corpo). */
export function buildBody(req: ApiRequest): string | undefined {
  if (!canHaveBody(req.method) || req.bodyType === 'none') return undefined
  if (req.bodyType === 'form') {
    const form = new URLSearchParams()
    for (const f of nonEmpty(req.form)) form.append(f.key.trim(), f.value)
    return form.toString()
  }
  return req.body
}

const shellQuote = (text: string): string => `'${text.replace(/'/g, `'\\''`)}'`

/** Comando cURL equivalente (utile per condividerla o provarla da terminale). */
export function toCurl(req: ApiRequest): string {
  const parts = ['curl', '-X', req.method, shellQuote(buildRequestUrl(req.url, req.params, req.pathVars))]
  for (const [k, v] of buildHeaders(req)) parts.push('-H', shellQuote(`${k}: ${v}`))
  const body = buildBody(req)
  if (body !== undefined && body !== '') parts.push('--data-raw', shellQuote(body))
  if (!req.followRedirects) parts.push('--max-redirs', '0')
  else parts.push('-L')
  return parts.join(' ')
}

export const requestTitle = (r: Pick<ApiRequest, 'title' | 'method' | 'url'>): string =>
  r.title.trim() || (r.url.trim() ? `${r.method} ${r.url.trim()}` : 'Richiesta senza titolo')

export const formatBytes = (n: number): string =>
  n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`

export const formatDuration = (ms: number): string =>
  ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`

export type StatusTone = 'ok' | 'redirect' | 'client' | 'server' | 'other'
export const statusTone = (status: number): StatusTone =>
  status >= 200 && status < 300
    ? 'ok'
    : status >= 300 && status < 400
      ? 'redirect'
      : status >= 400 && status < 500
        ? 'client'
        : status >= 500
          ? 'server'
          : 'other'

/** JSON indentato se il corpo è JSON (dal Content-Type o perché si legge come tale); altrimenti il testo com'è. */
export function prettyBody(contentType: string, text: string): { text: string; json: boolean } {
  const looksJson = /json/i.test(contentType) || /^\s*[[{]/.test(text)
  if (looksJson) {
    try {
      return { text: JSON.stringify(JSON.parse(text), null, 2), json: true }
    } catch {
      /* non è JSON valido: si mostra il testo originale */
    }
  }
  return { text, json: false }
}

/** Corpo massimo salvato per una risposta (oltre, si salva con il flag `truncated`). */
export const MAX_SAVED_BODY = 200_000

/** Risposta da salvare: il corpo binario non si salva, quello testuale si taglia al limite. */
export function savedResponseFrom(id: string, res: ApiResponse): Omit<ApiSavedResponse, 'updatedAt'> {
  const contentType = res.headers.find(([k]) => k.toLowerCase() === 'content-type')?.[1] ?? ''
  const text = res.isText ? res.body : ''
  return {
    id,
    status: res.status,
    statusText: res.statusText,
    contentType,
    body: text.slice(0, MAX_SAVED_BODY),
    truncated: res.truncated || text.length > MAX_SAVED_BODY,
  }
}

export function normalizeSavedResponse(raw: Partial<ApiSavedResponse>): ApiSavedResponse {
  const text = (v: unknown) => (typeof v === 'string' ? v : '')
  return {
    id: text(raw.id),
    status: typeof raw.status === 'number' && Number.isFinite(raw.status) ? raw.status : 0,
    statusText: text(raw.statusText),
    contentType: text(raw.contentType),
    body: text(raw.body).slice(0, MAX_SAVED_BODY),
    truncated: raw.truncated === true,
    updatedAt: text(raw.updatedAt) || new Date(0).toISOString(),
  }
}

export interface ApiResponse {
  status: number
  statusText: string
  durationMs: number
  sizeBytes: number
  headers: [string, string][]
  body: string
  /** false = contenuto binario (non mostrato). */
  isText: boolean
  /** Il corpo è stato tagliato al limite di dimensione. */
  truncated: boolean
  /** URL finale (dopo eventuali redirect). */
  url: string
}

/** Coppie chiave/valore da file: scarta le voci non valide e limita il numero. */
export const normalizeKeyValues = (raw: unknown): KeyValue[] =>
  (Array.isArray(raw) ? raw : [])
    .filter((x): x is Partial<KeyValue> => !!x && typeof x === 'object')
    .map((x, i) => ({
      id: typeof x.id === 'string' && x.id ? x.id : `kv-${i}`,
      key: typeof x.key === 'string' ? x.key : '',
      value: typeof x.value === 'string' ? x.value : '',
      enabled: typeof x.enabled === 'boolean' ? x.enabled : true,
    }))
    .slice(0, 200)

/** File vecchi o modificati a mano: i campi mancanti o di tipo sbagliato tornano ai valori predefiniti. */
export function normalizeApiRequest(raw: Partial<ApiRequest>): ApiRequest {
  const text = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback)
  const created = text(raw.createdAt, new Date(0).toISOString())
  const auth: Partial<ApiRequest['auth']> = raw.auth && typeof raw.auth === 'object' ? raw.auth : {}
  const timeout = typeof raw.timeoutSec === 'number' && Number.isFinite(raw.timeoutSec) ? raw.timeoutSec : 30
  return {
    id: text(raw.id, ''),
    title: text(raw.title, ''),
    tags: cleanTags(raw.tags),
    method: METHODS.find((m) => m === raw.method) ?? 'GET',
    url: text(raw.url, ''),
    collectionId: typeof raw.collectionId === 'string' && raw.collectionId ? raw.collectionId : null,
    params: normalizeKeyValues(raw.params),
    pathVars: normalizeKeyValues(raw.pathVars),
    headers: normalizeKeyValues(raw.headers),
    bodyType: BODY_TYPES.find((b) => b.id === raw.bodyType)?.id ?? 'none',
    body: text(raw.body, '').slice(0, 2_000_000),
    form: normalizeKeyValues(raw.form),
    auth: {
      type: AUTH_TYPES.find((a) => a.id === auth.type)?.id ?? 'none',
      token: text(auth.token, ''),
      username: text(auth.username, ''),
      password: text(auth.password, ''),
    },
    timeoutSec: Math.min(MAX_TIMEOUT_SEC, Math.max(MIN_TIMEOUT_SEC, Math.round(timeout))),
    followRedirects: typeof raw.followRedirects === 'boolean' ? raw.followRedirects : true,
    createdAt: created,
    updatedAt: text(raw.updatedAt, created),
    deletedAt: typeof raw.deletedAt === 'string' ? raw.deletedAt : null,
  }
}
