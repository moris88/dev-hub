// Strumenti → JSON: ricerca nel documento e trasformazione in tabella per le query SQL. Logica pura.

export const JSON_QUERY_MAX_CHARS = 20 * 1024 * 1024
export const JSON_SEARCH_MAX = 500
export const JSON_TABLE = 'json'

type Json = unknown

/** Anteprima breve: oggetti e array non si convertono interi (con JSON grandi bloccherebbe l'interfaccia). */
export function previewText(v: Json): string {
  if (Array.isArray(v)) return `[${v.length} elementi]`
  if (v !== null && typeof v === 'object') return `{${Object.keys(v).length} chiavi}`
  return cellText(v).slice(0, 200)
}

/** Percorso tipo `data.items` o `data.items[0].righe`; vuoto = radice. */
export function pickPath(
  value: Json,
  path: string,
): { ok: true; value: Json } | { ok: false; error: string } {
  const steps = path
    .trim()
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .filter(Boolean)
  let cur: Json = value
  for (const step of steps) {
    if (cur === null || typeof cur !== 'object' || !(step in cur))
      return { ok: false, error: `Il percorso «${path}» non esiste nel JSON.` }
    cur = (cur as Record<string, Json>)[step]
  }
  return { ok: true, value: cur }
}

const cellText = (v: Json): string => {
  if (v === null || v === undefined) return ''
  if (typeof v === 'string') return v
  if (typeof v === 'number' || typeof v === 'boolean') return String(v)
  return JSON.stringify(v)
}

/** Oggetto → colonne piatte: `{a: {b: 1}}` diventa `a.b`; gli array restano testo JSON. */
export function flattenRow(obj: Json, prefix = '', out: Record<string, string> = {}): Record<string, string> {
  if (obj !== null && typeof obj === 'object' && !Array.isArray(obj)) {
    const entries = Object.entries(obj)
    if (entries.length === 0 && prefix) out[prefix] = '{}'
    for (const [k, v] of entries) flattenRow(v, prefix ? `${prefix}.${k}` : k, out)
  } else out[prefix || 'valore'] = cellText(obj)
  return out
}

/**
 * Valore JSON → matrice con intestazione (per `buildTable`): un array di oggetti dà una riga per
 * elemento, un array di valori semplici la colonna `valore`, un oggetto una riga sola.
 */
export function jsonToMatrix(value: Json): string[][] {
  const items = Array.isArray(value) ? value : [value]
  const rows = items.map((item) => flattenRow(item))
  const columns: string[] = []
  const seen = new Set<string>()
  for (const r of rows)
    for (const k of Object.keys(r))
      if (!seen.has(k)) {
        seen.add(k)
        columns.push(k)
      }
  return [columns, ...rows.map((r) => columns.map((c) => r[c] ?? ''))]
}

export interface JsonHit {
  path: string
  /** Dove è stato trovato il testo: nel nome della chiave o nel valore. */
  where: 'key' | 'value'
  value: string
}

/** Cerca il testo (senza badare alle maiuscole) in chiavi e valori semplici; al massimo `JSON_SEARCH_MAX` risultati. */
export function searchJson(value: Json, query: string): JsonHit[] {
  const q = query.trim().toLowerCase()
  const hits: JsonHit[] = []
  if (!q) return hits
  const visit = (v: Json, path: string) => {
    if (hits.length >= JSON_SEARCH_MAX) return
    if (v !== null && typeof v === 'object') {
      for (const [k, child] of Object.entries(v)) {
        const childPath = Array.isArray(v) ? `${path}[${k}]` : path ? `${path}.${k}` : k
        if (!Array.isArray(v) && k.toLowerCase().includes(q))
          hits.push({
            path: childPath,
            where: 'key',
            value: previewText(child),
          })
        visit(child, childPath)
      }
    } else if (cellText(v).toLowerCase().includes(q))
      hits.push({
        path: path || '(radice)',
        where: 'value',
        value: cellText(v).slice(0, 200),
      })
  }
  visit(value, '')
  return hits.slice(0, JSON_SEARCH_MAX)
}
