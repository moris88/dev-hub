/** Lettura CSV (RFC 4180) e preparazione delle colonne per le tabelle SQL. Funzioni pure, senza dipendenze. */

export const CSV_MAX_BYTES = 100 * 1024 * 1024
export const CSV_DELIMITERS = [',', ';', '\t', '|'] as const

/** Sceglie il separatore più frequente nella prima riga fuori dalle virgolette. */
export function detectDelimiter(text: string): string {
  const counts = new Map<string, number>(CSV_DELIMITERS.map((d) => [d, 0]))
  let quoted = false
  for (let i = 0; i < text.length && i < 20000; i++) {
    const c = text[i] as string
    if (c === '"') quoted = !quoted
    else if (!quoted && (c === '\n' || c === '\r')) break
    else if (!quoted && counts.has(c)) counts.set(c, (counts.get(c) ?? 0) + 1)
  }
  let best = ','
  let max = 0
  for (const [d, n] of counts)
    if (n > max) {
      best = d
      max = n
    }
  return best
}

/** Righe del CSV come matrice di testo. Gestisce virgolette, "" come virgoletta, separatori e a capo nei campi. */
export function parseCsv(input: string, delimiter?: string): string[][] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input
  const sep = delimiter || detectDelimiter(text)
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  let touched = false
  const endField = () => {
    row.push(field)
    field = ''
  }
  const endRow = () => {
    endField()
    if (touched || row.length > 1 || row[0] !== '') rows.push(row)
    row = []
    touched = false
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i] as string
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else quoted = false
      } else field += c
    } else if (c === '"' && field === '') {
      quoted = true
      touched = true
    } else if (c === sep) {
      endField()
      touched = true
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      endRow()
    } else field += c
  }
  if (field !== '' || row.length > 0 || touched) endRow()
  return rows
}

/** Nome di colonna/tabella utilizzabile in SQL: minuscolo, solo lettere/numeri/_, non vuoto, non numerico all'inizio. */
export function sanitizeName(raw: string, fallback: string): string {
  const base = raw
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
  const name = base || fallback
  return /^[0-9]/.test(name) ? `_${name}` : name
}

export const tableNameFromFile = (path: string): string =>
  sanitizeName((path.split(/[\\/]/).pop() ?? '').replace(/\.[^.]*$/, ''), 'dati')

export type CsvColumnType = 'INTEGER' | 'REAL' | 'TEXT'

export interface CsvTable {
  columns: { name: string; type: CsvColumnType }[]
  rows: (string | number | null)[][]
}

const INT = /^[+-]?(0|[1-9]\d{0,14})$/
const REAL = /^[+-]?(\d+\.\d*|\.\d+|\d+)([eE][+-]?\d+)?$/

/**
 * Trasforma la matrice in tabella: la prima riga dà i nomi (se `header`), i nomi vengono resi univoci,
 * i tipi (INTEGER/REAL/TEXT) sono dedotti da tutti i valori, le celle vuote diventano NULL.
 */
export function buildTable(matrix: string[][], header = true): CsvTable {
  const width = matrix.reduce((m, r) => Math.max(m, r.length), 0)
  const head = header && matrix.length > 0 ? (matrix[0] as string[]) : []
  const data = header ? matrix.slice(1) : matrix
  const used = new Set<string>()
  const names = Array.from({ length: width }, (_, i) => {
    const base = sanitizeName(head[i] ?? '', `colonna_${i + 1}`)
    let name = base
    for (let n = 2; used.has(name); n++) name = `${base}_${n}`
    used.add(name)
    return name
  })
  const types: CsvColumnType[] = names.map((_, c) => {
    let int = true
    let real = true
    let any = false
    for (const r of data) {
      const v = (r[c] ?? '').trim()
      if (v === '') continue
      any = true
      if (!INT.test(v)) int = false
      if (!REAL.test(v)) real = false
      if (!int && !real) break
    }
    return !any ? 'TEXT' : int ? 'INTEGER' : real ? 'REAL' : 'TEXT'
  })
  const rows = data.map((r) =>
    names.map((_, c) => {
      const raw = r[c]
      if (raw === undefined || raw.trim() === '') return null
      return types[c] === 'INTEGER' || types[c] === 'REAL' ? Number(raw.trim()) : raw
    }),
  )
  return { columns: names.map((name, i) => ({ name, type: types[i] as CsvColumnType })), rows }
}

const needsQuotes = /[",\r\n;\t]/

/** Matrice → testo CSV (separatore virgola), per copiare i risultati delle query. */
export function toCsv(columns: string[], rows: unknown[][]): string {
  const cell = (v: unknown): string => {
    if (v === null || v === undefined) return ''
    const s = typeof v === 'string' ? v : String(v)
    return needsQuotes.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [columns.map(cell).join(','), ...rows.map((r) => r.map(cell).join(','))].join('\r\n')
}
