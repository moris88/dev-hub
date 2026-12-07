import { requestTitle } from './api'
import { findPlaceholders } from './api-collections'
import type { ApiCollection, ApiRequest } from './types'

/** Nomi di campi, header e parametri che possono contenere segreti: i valori non finiscono mai nella documentazione. */
export const SENSITIVE_NAME =
  /(auth|token|secret|pass|pwd|cookie|session|api[-_]?key|private|credential|signature)/i
const REDACTED = '***'
/** Oltre questa lunghezza il corpo di esempio non viene incluso (resta lo schema). */
export const MAX_EXAMPLE_CHARS = 20_000
const MAX_DEPTH = 8

export type OpenApiObject = Record<string, unknown>

/** Testi generati dall'AI per una richiesta. */
export interface ApiDocNote {
  summary?: string
  description?: string
  tag?: string
}

/** Ultima risposta ricevuta per una richiesta (solo in memoria, usata come esempio). */
export interface ApiResponseSample {
  status: number
  contentType: string
  body: string
}

export interface OpenApiInput {
  title: string
  version: string
  description?: string
  collections: ApiCollection[]
  requests: ApiRequest[]
  responses?: Record<string, ApiResponseSample>
  notes?: Record<string, ApiDocNote>
}

export interface OpenApiResult {
  document: OpenApiObject
  warnings: string[]
}

/** `{{nome}}` → `<nome>`: negli esempi resta visibile dove andava il valore, senza il valore. */
const toRef = (text: string): string => text.replace(/\{\{\s*([A-Za-z_][\w.-]*)\s*\}\}/g, '<$1>')
const hasPlaceholder = (text: string): boolean => findPlaceholders(text).length > 0
const slug = (text: string): string => text.replace(/[^a-zA-Z0-9_.-]+/g, '_').replace(/^_+|_+$/g, '') || 'op'

/** Schema JSON ricavato da un valore di esempio. */
export function inferSchema(value: unknown, depth = 0): Record<string, unknown> {
  if (depth > MAX_DEPTH) return {}
  if (value === null) return { type: 'null' }
  if (Array.isArray(value))
    return { type: 'array', items: value.length ? inferSchema(value[0], depth + 1) : {} }
  if (typeof value === 'string') return { type: 'string' }
  if (typeof value === 'number') return { type: Number.isInteger(value) ? 'integer' : 'number' }
  if (typeof value === 'boolean') return { type: 'boolean' }
  if (typeof value === 'object')
    return {
      type: 'object',
      properties: Object.fromEntries(Object.entries(value).map(([k, v]) => [k, inferSchema(v, depth + 1)])),
    }
  return {}
}

/** Esempio senza segreti: i valori di chiavi sensibili diventano `***`, i segnaposto diventano `<nome>`. */
export function redactExample(value: unknown, depth = 0): unknown {
  if (depth > MAX_DEPTH) return undefined
  if (typeof value === 'string') return toRef(value)
  if (Array.isArray(value)) return value.map((v) => redactExample(v, depth + 1))
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [
        k,
        SENSITIVE_NAME.test(k) && (v === null || typeof v !== 'object')
          ? REDACTED
          : redactExample(v, depth + 1),
      ]),
    )
  return value
}

/** Origine e percorso di una richiesta, con le variabili di percorso in forma OpenAPI (`{id}`). */
/** Server OpenAPI: URL, con le sue variabili se contiene segnaposto. */
export interface ServerRef {
  url: string
  variables?: Record<string, { default: string }>
}

export interface RequestTarget {
  server: ServerRef | null
  path: string
  pathNames: string[]
}

export function splitTarget(
  raw: string,
  collections: ApiCollection[],
  collectionId: string | null,
): RequestTarget {
  const url = raw.trim()
  const base = (collections.find((c) => c.id === collectionId)?.baseUrl ?? '').trim().replace(/\/+$/, '')
  let rest = url
  let server: string | null = null
  if (/^\{\{\s*baseUrl\s*\}\}/.test(url)) {
    rest = url.replace(/^\{\{\s*baseUrl\s*\}\}/, '')
    server = base || null
  } else if (/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) {
    if (base && (url === base || url.startsWith(`${base}/`))) {
      server = base
      rest = url.slice(base.length)
    } else {
      const m = url.match(/^([a-z][a-z0-9+.-]*:\/\/[^/?#]*)(.*)$/i)
      server = m?.[1] ?? null
      rest = m?.[2] ?? ''
    }
  }
  rest = (rest.split(/[?#]/)[0] ?? '').replace(/^\{\{[^}]*\}\}/, '')
  if (!rest.startsWith('/')) rest = `/${rest}`
  if (rest.length > 1) rest = rest.replace(/\/+$/, '')
  const path = rest
    .replace(/\{\{\s*([A-Za-z_][\w.-]*)\s*\}\}/g, '{$1}')
    .replace(/(?<=\/):([A-Za-z_][\w-]*)/g, '{$1}')
  const pathNames = [...new Set([...path.matchAll(/\{([^}]+)\}/g)].map((m) => m[1] as string))]
  return { server: server ? serverUrl(server) : null, path, pathNames }
}

/** URL del server OpenAPI: `{{x}}` diventa la variabile `{x}` con un valore predefinito. */
function serverUrl(url: string): ServerRef {
  const names = [
    ...new Set([...url.matchAll(/\{\{\s*([A-Za-z_][\w.-]*)\s*\}\}/g)].map((m) => m[1] as string)),
  ]
  if (names.length === 0) return { url }
  return {
    url: url.replace(/\{\{\s*([A-Za-z_][\w.-]*)\s*\}\}/g, '{$1}'),
    variables: Object.fromEntries(names.map((n) => [n, { default: n }])),
  }
}

const serverKey = (s: { url: string } | null): string => (s ? s.url : '')

/** Documento OpenAPI 3.1 dalle richieste (deterministico: l'AI non decide endpoint, metodi o schemi). */
export function buildOpenApi(input: OpenApiInput): OpenApiResult {
  const warnings: string[] = []
  const collectionName = (id: string | null) => input.collections.find((c) => c.id === id)?.name.trim() || ''
  const schemes: Record<string, Record<string, unknown>> = {}
  const paths: Record<string, Record<string, unknown>> = {}
  const operationIds = new Set<string>()
  const tags = new Set<string>()
  const servers: Record<string, number> = {}
  type Built = { r: ApiRequest; target: RequestTarget; key: string; op: Record<string, unknown> }
  const built: Built[] = []

  for (const r of input.requests) {
    const target = splitTarget(r.url, input.collections, r.collectionId)
    const label = requestTitle(r)
    if (!target.server) warnings.push(`«${label}»: URL di base non nota, il percorso è relativo.`)
    if (target.server) servers[serverKey(target.server)] = (servers[serverKey(target.server)] ?? 0) + 1
    const method = r.method.toLowerCase()
    const key = `${r.method} ${target.path}`
    if (built.some((b) => b.key === key)) {
      warnings.push(`«${label}»: stesso metodo e percorso di un'altra richiesta, saltata.`)
      continue
    }
    const note = input.notes?.[r.id]
    const tag = note?.tag?.trim() || collectionName(r.collectionId) || 'Non assegnate'
    tags.add(tag)

    const parameters: Record<string, unknown>[] = []
    for (const name of target.pathNames) {
      const value = r.pathVars.find((v) => v.key === name)?.value ?? ''
      parameters.push({
        name,
        in: 'path',
        required: true,
        schema: { type: 'string' },
        ...(value && !hasPlaceholder(value) && !SENSITIVE_NAME.test(name) ? { example: value } : {}),
      })
    }
    const seen = new Set<string>()
    for (const p of r.params.filter((x) => x.enabled && x.key.trim())) {
      const name = p.key.trim()
      if (seen.has(`query:${name}`)) continue
      seen.add(`query:${name}`)
      parameters.push({
        name,
        in: 'query',
        required: false,
        schema: { type: 'string' },
        ...(p.value && !hasPlaceholder(p.value) && !SENSITIVE_NAME.test(name) ? { example: p.value } : {}),
      })
    }
    const apiKeyHeaders: string[] = []
    for (const h of r.headers.filter((x) => x.enabled && x.key.trim())) {
      const name = h.key.trim()
      const lower = name.toLowerCase()
      if (lower === 'content-type' || lower === 'authorization') continue
      if (/api[-_]?key/i.test(name)) {
        apiKeyHeaders.push(name)
        continue
      }
      if (seen.has(`header:${lower}`)) continue
      seen.add(`header:${lower}`)
      parameters.push({
        name,
        in: 'header',
        required: false,
        schema: { type: 'string' },
        ...(h.value && !hasPlaceholder(h.value) && !SENSITIVE_NAME.test(name) ? { example: h.value } : {}),
      })
    }

    const requirement: Record<string, unknown[]> = {}
    if (r.auth.type === 'bearer') {
      schemes.bearerAuth = { type: 'http', scheme: 'bearer' }
      requirement.bearerAuth = []
    }
    if (r.auth.type === 'basic') {
      schemes.basicAuth = { type: 'http', scheme: 'basic' }
      requirement.basicAuth = []
    }
    for (const name of apiKeyHeaders) {
      const id = `apiKey_${slug(name)}`
      schemes[id] = { type: 'apiKey', in: 'header', name }
      requirement[id] = []
    }

    let requestBody: Record<string, unknown> | undefined
    if (r.bodyType !== 'none' && method !== 'get' && method !== 'head') {
      if (r.bodyType === 'json') {
        try {
          const value = JSON.parse(r.body) as unknown
          const example =
            JSON.stringify(redactExample(value)).length <= MAX_EXAMPLE_CHARS
              ? redactExample(value)
              : undefined
          requestBody = {
            required: true,
            content: {
              'application/json': {
                schema: inferSchema(value),
                ...(example !== undefined ? { example } : {}),
              },
            },
          }
        } catch {
          warnings.push(`«${label}»: il body JSON non è valido, lo schema resta generico.`)
          requestBody = { required: true, content: { 'application/json': { schema: {} } } }
        }
      } else if (r.bodyType === 'form') {
        const fields = r.form.filter((f) => f.enabled && f.key.trim())
        requestBody = {
          required: true,
          content: {
            'application/x-www-form-urlencoded': {
              schema: {
                type: 'object',
                properties: Object.fromEntries(fields.map((f) => [f.key.trim(), { type: 'string' }])),
              },
              example: Object.fromEntries(
                fields.map((f) => [f.key.trim(), SENSITIVE_NAME.test(f.key) ? REDACTED : toRef(f.value)]),
              ),
            },
          },
        }
      } else {
        requestBody = {
          required: true,
          content: {
            'text/plain': { schema: { type: 'string' }, example: toRef(r.body).slice(0, MAX_EXAMPLE_CHARS) },
          },
        }
      }
    }

    const sample = input.responses?.[r.id]
    let responses: Record<string, unknown>
    if (sample) {
      const isJson = /json/i.test(sample.contentType) || /^\s*[[{]/.test(sample.body)
      let content: Record<string, unknown> | undefined
      if (isJson) {
        try {
          const value = JSON.parse(sample.body) as unknown
          content = {
            'application/json': {
              schema: inferSchema(value),
              ...(sample.body.length <= MAX_EXAMPLE_CHARS ? { example: redactExample(value) } : {}),
            },
          }
        } catch {
          content = undefined
        }
      }
      if (!content && sample.contentType)
        content = {
          [sample.contentType.split(';')[0]?.trim() || 'text/plain']: { schema: { type: 'string' } },
        }
      responses = {
        [String(sample.status || 200)]: {
          description: `Esempio dall'ultimo invio (${sample.status || 200})`,
          ...(content ? { content } : {}),
        },
      }
    } else {
      responses = {
        '200': { description: 'Risposta non documentata: invia la richiesta per includere un esempio.' },
      }
    }

    let opId = slug(note?.summary?.trim() || label || `${r.method}_${target.path}`)
    for (let n = 2; operationIds.has(opId); n++) opId = `${slug(label)}_${n}`
    operationIds.add(opId)

    const op: Record<string, unknown> = {
      operationId: opId,
      summary: note?.summary?.trim() || label,
      ...(note?.description?.trim() ? { description: note.description.trim() } : {}),
      tags: [tag],
      ...(parameters.length ? { parameters } : {}),
      ...(requestBody ? { requestBody } : {}),
      responses,
      ...(Object.keys(requirement).length ? { security: [requirement] } : {}),
    }
    built.push({ r, target, key, op })
  }

  const top = Object.entries(servers).sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
  for (const b of built) {
    const url = b.target.server
    if (!b.target.path) continue
    paths[b.target.path] ??= {}
    const pathItem = paths[b.target.path] as Record<string, unknown>
    const method = b.r.method.toLowerCase()
    pathItem[method] = {
      ...b.op,
      ...(url && url.url !== top ? { servers: [url] } : {}),
    }
  }

  const serverList = top
    ? [built.map((b) => b.target.server).find((s) => s && s.url === top) ?? { url: top }]
    : [{ url: '/' }]
  const document: OpenApiObject = {
    openapi: '3.1.0',
    info: {
      title: input.title.trim() || 'API',
      version: input.version.trim() || '1.0.0',
      ...(input.description?.trim() ? { description: input.description.trim() } : {}),
    },
    servers: serverList,
    tags: [...tags].map((name) => ({ name })),
    paths,
    ...(Object.keys(schemes).length ? { components: { securitySchemes: schemes } } : {}),
  }
  return { document, warnings }
}

/** Richiesta come la vede l'AI: metodo, percorso e nomi dei campi. Nessun valore, nessun segreto. */
export interface ApiDocsAiOp {
  id: string
  method: string
  path: string
  name: string
  query: string[]
  headers: string[]
  body: string[]
}

export const MAX_AI_OPS = 150
const MAX_SUMMARY = 120
const MAX_DESCRIPTION = 1000
const MAX_TAG = 60

/** Riepilogo per l'AI: solo nomi (mai valori), senza header di autenticazione né campi sensibili. */
export function aiDigest(requests: ApiRequest[], collections: ApiCollection[]): ApiDocsAiOp[] {
  return requests.slice(0, MAX_AI_OPS).map((r) => {
    const target = splitTarget(r.url, collections, r.collectionId)
    const keep = (name: string) => !SENSITIVE_NAME.test(name)
    return {
      id: r.id,
      method: r.method,
      path: target.path,
      name: requestTitle(r).slice(0, 200),
      query: r.params.filter((p) => p.enabled && p.key.trim() && keep(p.key)).map((p) => p.key.trim()),
      headers: r.headers
        .filter(
          (h) => h.enabled && h.key.trim() && keep(h.key) && !/^(authorization|content-type)$/i.test(h.key),
        )
        .map((h) => h.key.trim()),
      body:
        r.bodyType === 'json'
          ? jsonKeys(r.body)
          : r.bodyType === 'form'
            ? r.form.filter((f) => f.enabled && f.key.trim() && keep(f.key)).map((f) => f.key.trim())
            : [],
    }
  })
}

function jsonKeys(text: string): string[] {
  try {
    const value = JSON.parse(text) as unknown
    return value && typeof value === 'object' && !Array.isArray(value)
      ? Object.keys(value).filter((k) => !SENSITIVE_NAME.test(k))
      : []
  } catch {
    return []
  }
}

/** Accetta solo gli elementi ben formati, con id noti e lunghezze massime. */
export function normalizeAiOps(raw: unknown): ApiDocsAiOp[] {
  if (!Array.isArray(raw)) return []
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
  const list = (v: unknown) =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 100) : []
  return raw
    .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
    .filter((x) => typeof x.id === 'string' && /^[a-zA-Z0-9-]{1,64}$/.test(x.id))
    .slice(0, MAX_AI_OPS)
    .map((x) => ({
      id: x.id as string,
      method: str(x.method, 10),
      path: str(x.path, 300),
      name: str(x.name, 200),
      query: list(x.query),
      headers: list(x.headers),
      body: list(x.body),
    }))
}

/** Testi dell'AI: solo per id noti, con lunghezze limitate. */
export function normalizeDocNotes(raw: unknown, known: Set<string>): Record<string, ApiDocNote> {
  const out: Record<string, ApiDocNote> = {}
  const operations = (raw as { operations?: unknown } | null)?.operations
  if (!Array.isArray(operations)) return out
  for (const item of operations) {
    if (!item || typeof item !== 'object') continue
    const x = item as Record<string, unknown>
    if (typeof x.id !== 'string' || !known.has(x.id)) continue
    const pick = (v: unknown, max: number) =>
      typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined
    out[x.id] = {
      summary: pick(x.summary, MAX_SUMMARY),
      description: pick(x.description, MAX_DESCRIPTION),
      tag: pick(x.tag, MAX_TAG),
    }
  }
  return out
}

export const API_DOCS_SYSTEM =
  'Scrivi per una documentazione API in italiano: un riepilogo breve, una descrizione di uno o due periodi e un raggruppamento (tag) per ogni operazione. Ti arrivano solo metodo, percorso e nomi dei campi: non inventare endpoint, parametri o valori. Rispondi chiamando lo strumento.'

export function apiDocsPrompt(ops: ApiDocsAiOp[]): string {
  const lines = ops.map((o) =>
    [
      `id: ${o.id}`,
      `${o.method} ${o.path}`,
      `nome: ${o.name}`,
      o.query.length ? `query: ${o.query.join(', ')}` : '',
      o.headers.length ? `header: ${o.headers.join(', ')}` : '',
      o.body.length ? `campi body: ${o.body.join(', ')}` : '',
    ]
      .filter(Boolean)
      .join(' | '),
  )
  return `Operazioni da documentare:\n${lines.join('\n')}`
}
