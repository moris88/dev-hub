/**
 * CSV ↔ elenchi di record (Strumenti → Conversione formati). Usa il parser CSV di `csv.ts`.
 * I campi annidati si appiattiscono con la notazione a punto (`indirizzo.citta`); gli array dentro una cella diventano JSON.
 */

import { parseCsv, toCsv } from './csv'
import type { Result } from './devtools'

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v)

const INTEGER_OR_DECIMAL = /^-?(0|[1-9]\d*)(\.\d+)?$/

/** Valore di una cella: testo, oppure numero/booleano se richiesto e non ambiguo (niente zeri iniziali). */
function cellValue(cell: string, inferTypes: boolean): string | number | boolean {
  if (!inferTypes) return cell
  if (cell === 'true') return true
  if (cell === 'false') return false
  if (INTEGER_OR_DECIMAL.test(cell)) {
    const n = Number(cell)
    if (cell.includes('.') || Number.isSafeInteger(n)) return n
  }
  return cell
}

/** Intestazioni senza vuoti né doppioni: vuote → `colonnaN`, doppie → `nome_2`. */
export function uniqueHeaders(raw: string[]): string[] {
  const used = new Set<string>()
  return raw.map((h, i) => {
    const base = h.trim() || `colonna${i + 1}`
    let name = base
    for (let n = 2; used.has(name); n++) name = `${base}_${n}`
    used.add(name)
    return name
  })
}

/** CSV con intestazione sulla prima riga → un oggetto per riga. */
export function csvToRecords(text: string, inferTypes: boolean): Result<Record<string, unknown>[]> {
  const rows = parseCsv(text)
  const header = rows[0]
  if (!header) return { ok: false, error: 'CSV vuoto: manca la riga di intestazione.' }
  const names = uniqueHeaders(header)
  const records: Record<string, unknown>[] = []
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r] ?? []
    if (row.length > names.length) {
      return {
        ok: false,
        error: `riga ${r + 1}: ${row.length} campi, ma l'intestazione ne ha ${names.length}.`,
      }
    }
    const record: Record<string, unknown> = {}
    names.forEach((name, i) => {
      record[name] = cellValue(row[i] ?? '', inferTypes)
    })
    records.push(record)
  }
  return { ok: true, value: records }
}

/**
 * Il contenuto da trattare come righe. Oggetti con una sola chiave che contiene oggetti o array
 * (come `{ libri: { libro: [...] } }` di un XML) si attraversano fino all'elenco vero.
 */
export function recordsOf(value: unknown): unknown[] {
  let current = value
  for (let depth = 0; depth < 10; depth++) {
    if (!isPlainObject(current)) break
    const keys = Object.keys(current)
    const only = keys[0]
    const inner = only === undefined ? undefined : current[only]
    if (keys.length !== 1 || (!isPlainObject(inner) && !Array.isArray(inner))) break
    current = inner
  }
  return Array.isArray(current) ? current : [current]
}

/** Testo di una cella: null e oggetti vuoti diventano vuoti, array e oggetti diventano JSON. */
function cellText(v: unknown): string {
  if (v === null || v === undefined) return ''
  if (Array.isArray(v)) return JSON.stringify(v)
  if (isPlainObject(v)) return Object.keys(v).length === 0 ? '' : JSON.stringify(v)
  return String(v)
}

/** Appiattisce un oggetto in coppie `percorso → testo`. */
function flatten(obj: Record<string, unknown>, prefix: string, out: Record<string, string>): void {
  for (const [key, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (isPlainObject(v) && Object.keys(v).length > 0) flatten(v, path, out)
    else out[path] = cellText(v)
  }
}

/** Elenco di record → CSV con intestazione (colonne nell'ordine di prima comparsa). */
export function recordsToCsv(value: unknown): Result<string> {
  const rows = recordsOf(value)
  if (rows.length === 0) return { ok: false, error: 'Nessun elemento da scrivere in CSV.' }
  const flat: Record<string, string>[] = []
  for (const row of rows) {
    if (Array.isArray(row)) {
      return { ok: false, error: 'Array di array non supportato: serve un elenco di oggetti.' }
    }
    const out: Record<string, string> = {}
    if (isPlainObject(row)) flatten(row, '', out)
    else out.valore = cellText(row)
    flat.push(out)
  }
  const columns: string[] = []
  const seen = new Set<string>()
  for (const r of flat)
    for (const key of Object.keys(r))
      if (!seen.has(key)) {
        seen.add(key)
        columns.push(key)
      }
  return {
    ok: true,
    value: toCsv(
      columns,
      flat.map((r) => columns.map((c) => r[c] ?? '')),
    ),
  }
}
