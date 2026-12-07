import { normalizeKeyValues } from './api'
import type { ApiCollection, ApiEnvironment, ApiRequest, ApiVariable, KeyValue } from './types'

/** Nome di una variabile: lettere, cifre, `_`, `-`, `.`; inizia con lettera o `_`. */
export const VARIABLE_NAME = /^[A-Za-z_][\w.-]{0,63}$/
/** Segnaposto `{{nome}}` (spazi interni ammessi). */
const PLACEHOLDER = /\{\{\s*([A-Za-z_][\w.-]{0,63})\s*\}\}/g

export const MAX_COLLECTION_NAME = 120
export const MAX_COLLECTION_DESCRIPTION = 1000
export const MAX_BASE_URL = 2000
export const MAX_VARIABLES = 200

/** Nomi dei segnaposto presenti in un testo, senza doppioni. */
export function findPlaceholders(text: string): string[] {
  return [...new Set([...text.matchAll(PLACEHOLDER)].map((m) => m[1] as string))]
}

/** Sostituisce i segnaposto con i valori noti; lascia intatti quelli sconosciuti e li elenca in `missing`. */
export function substitute(text: string, vars: Record<string, string>): { text: string; missing: string[] } {
  const missing = new Set<string>()
  const out = text.replace(PLACEHOLDER, (whole, name: string) => {
    if (Object.hasOwn(vars, name)) return vars[name] as string
    missing.add(name)
    return whole
  })
  return { text: out, missing: [...missing] }
}

/**
 * Mappa delle variabili: `baseUrl` della collezione, poi le variabili della collezione, poi quelle
 * dell'environment (che hanno la precedenza). Solo le voci attive e con nome.
 */
export function variableMap(
  collection: ApiCollection | null,
  environment: ApiEnvironment | null,
): Record<string, string> {
  const map: Record<string, string> = {}
  if (collection?.baseUrl.trim()) map.baseUrl = collection.baseUrl.trim()
  for (const list of [collection?.variables ?? [], environment?.variables ?? []])
    for (const v of list) if (v.enabled && v.key.trim()) map[v.key.trim()] = v.value
  return map
}

export interface ResolvedRequest {
  request: ApiRequest
  /** Segnaposto che non hanno un valore: vanno segnalati prima dell'invio. */
  missing: string[]
}

/** Copia della richiesta con tutti i segnaposto sostituiti (il file salvato non cambia). */
export function resolveRequest(req: ApiRequest, vars: Record<string, string>): ResolvedRequest {
  const missing = new Set<string>()
  const s = (text: string): string => {
    const r = substitute(text, vars)
    for (const m of r.missing) missing.add(m)
    return r.text
  }
  const pairs = (list: KeyValue[]): KeyValue[] =>
    list.map((p) => ({ ...p, key: s(p.key), value: s(p.value) }))
  const request: ApiRequest = {
    ...req,
    url: s(req.url),
    params: pairs(req.params),
    // Le chiavi delle variabili di percorso sono i nomi di `:id`: non si toccano.
    pathVars: req.pathVars.map((p) => ({ ...p, value: s(p.value) })),
    headers: pairs(req.headers),
    form: pairs(req.form),
    body: s(req.body),
    auth: {
      ...req.auth,
      token: s(req.auth.token),
      username: s(req.auth.username),
      password: s(req.auth.password),
    },
  }
  return { request, missing: [...missing] }
}

/** Errore leggibile se restano segnaposto senza valore. */
export function assertResolved(missing: string[]): void {
  if (missing.length === 0) return
  const list = missing.map((m) => `{{${m}}}`).join(', ')
  throw new Error(`Variabili non definite: ${list}. Scegli un environment o definiscile nella collezione.`)
}

/**
 * Prepara la richiesta per l'invio: risolve collezione ed environment (per id) e sostituisce i segnaposto.
 * Lancia un errore se l'environment non esiste o se restano variabili senza valore.
 */
export function prepareRequest(
  req: ApiRequest,
  collections: ApiCollection[],
  environments: ApiEnvironment[],
  environmentId: string | null,
): ApiRequest {
  const collection = req.collectionId ? (collections.find((c) => c.id === req.collectionId) ?? null) : null
  let environment: ApiEnvironment | null = null
  if (environmentId) {
    environment = environments.find((e) => e.id === environmentId) ?? null
    if (!environment) throw new Error('Environment non trovato: potrebbe essere stato eliminato.')
  }
  const { request, missing } = resolveRequest(req, variableMap(collection, environment))
  assertResolved(missing)
  return request
}

const text = (raw: unknown, max: number): string => (typeof raw === 'string' ? raw.slice(0, max) : '')

/** Controlla nomi e duplicati delle variabili; restituisce il primo problema in italiano o null. */
export function variablesError(list: ApiVariable[]): string | null {
  if (list.length > MAX_VARIABLES) return `Al massimo ${MAX_VARIABLES} variabili.`
  const seen = new Set<string>()
  for (const v of list) {
    const key = v.key.trim()
    if (!key) continue
    if (!VARIABLE_NAME.test(key))
      return `Nome di variabile non valido: «${key}» (usa lettere, cifre, _, - o .).`
    if (v.enabled) {
      if (seen.has(key)) return `La variabile «${key}» è definita più volte.`
      seen.add(key)
    }
  }
  return null
}

/** Controlla una collezione prima del salvataggio (sui valori grezzi, prima di troncarli); null = valida. */
export function collectionError(raw: Partial<ApiCollection>): string | null {
  if (typeof raw.name === 'string' && raw.name.length > MAX_COLLECTION_NAME)
    return `Il nome può avere al massimo ${MAX_COLLECTION_NAME} caratteri.`
  if (typeof raw.description === 'string' && raw.description.length > MAX_COLLECTION_DESCRIPTION)
    return `La descrizione può avere al massimo ${MAX_COLLECTION_DESCRIPTION} caratteri.`
  if (typeof raw.baseUrl === 'string' && raw.baseUrl.length > MAX_BASE_URL)
    return `L'URL di base è troppo lungo (massimo ${MAX_BASE_URL} caratteri).`
  return variablesError(Array.isArray(raw.variables) ? raw.variables : [])
}

export function normalizeCollection(raw: Partial<ApiCollection>): ApiCollection {
  const created = typeof raw.createdAt === 'string' ? raw.createdAt : new Date(0).toISOString()
  return {
    id: typeof raw.id === 'string' ? raw.id : '',
    name: text(raw.name, MAX_COLLECTION_NAME),
    description: text(raw.description, MAX_COLLECTION_DESCRIPTION),
    baseUrl: text(raw.baseUrl, MAX_BASE_URL),
    variables: normalizeKeyValues(raw.variables),
    createdAt: created,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : created,
  }
}

export function normalizeEnvironment(raw: Partial<ApiEnvironment>): ApiEnvironment {
  const created = typeof raw.createdAt === 'string' ? raw.createdAt : new Date(0).toISOString()
  return {
    id: typeof raw.id === 'string' ? raw.id : '',
    name: text(raw.name, MAX_COLLECTION_NAME),
    variables: normalizeKeyValues(raw.variables),
    createdAt: created,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : created,
  }
}

/** Segnaposto usati dalle parti attive della richiesta (URL, parametri, header, body, form, autenticazione). */
export function requestPlaceholders(req: ApiRequest): string[] {
  const on = (list: KeyValue[]) => list.filter((p) => p.enabled)
  const texts = [
    req.url,
    req.body,
    req.auth.token,
    req.auth.username,
    req.auth.password,
    ...on(req.params).flatMap((p) => [p.key, p.value]),
    ...req.pathVars.map((p) => p.value),
    ...on(req.headers).flatMap((p) => [p.key, p.value]),
    ...on(req.form).flatMap((p) => [p.key, p.value]),
  ]
  return [...new Set(texts.flatMap(findPlaceholders))]
}

/** Segnaposto della richiesta che la mappa delle variabili non risolve. */
export function unresolvedPlaceholders(req: ApiRequest, vars: Record<string, string>): string[] {
  return requestPlaceholders(req).filter((name) => !Object.hasOwn(vars, name))
}
