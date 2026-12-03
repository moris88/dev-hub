/** Tipi e funzioni pure della sezione SQL (query su CSV, SQLite, PostgreSQL, MySQL, SQL Server). */

export type SqlEngine = 'sqlite' | 'postgres' | 'mysql' | 'mssql'

export const ENGINES: { id: SqlEngine; label: string; port: number }[] = [
  { id: 'sqlite', label: 'SQLite (file)', port: 0 },
  { id: 'postgres', label: 'PostgreSQL', port: 5432 },
  { id: 'mysql', label: 'MySQL / MariaDB', port: 3306 },
  { id: 'mssql', label: 'SQL Server', port: 1433 },
]

/** Id della sorgente speciale con tutti i file CSV caricati (un database SQLite in memoria). */
export const CSV_SOURCE_ID = 'csv'

export const SQL_MAX_ROWS = 5000
export const SQL_TIMEOUT_MS = 60_000
export const SQL_MAX_LENGTH = 200_000

export interface SqlConnection {
  id: string
  name: string
  engine: SqlEngine
  /** SQLite: percorso del file. */
  file: string
  host: string
  port: number
  database: string
  user: string
  password: string
  ssl: boolean
  createdAt: string
  updatedAt: string
}

export interface SqlCsvFile {
  id: string
  path: string
  table: string
  /** Vuoto = riconosciuto da solo. */
  delimiter: string
  header: boolean
  createdAt: string
  updatedAt: string
}

export interface SqlQuery {
  id: string
  title: string
  sql: string
  /** `csv` oppure l'id di una connessione. */
  source: string
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export interface SqlResult {
  columns: string[]
  rows: unknown[][]
  /** Righe lette (anche oltre il tetto mostrato). */
  rowCount: number
  truncated: boolean
  /** Righe modificate da INSERT/UPDATE/DELETE. */
  affected: number | null
  durationMs: number
  kind: StatementKind
}

export interface SqlSchemaTable {
  name: string
  columns: { name: string; type: string }[]
}

export type StatementKind = 'read' | 'write' | 'ddl' | 'other'

/** Toglie i commenti (riga e blocco) che precedono l'istruzione, senza toccare il resto. */
export function stripLeadingComments(sql: string): string {
  let s = sql.trimStart()
  for (;;) {
    if (s.startsWith('--')) {
      const nl = s.indexOf('\n')
      s = nl < 0 ? '' : s.slice(nl + 1).trimStart()
    } else if (s.startsWith('/*')) {
      const end = s.indexOf('*/')
      s = end < 0 ? '' : s.slice(end + 2).trimStart()
    } else return s
  }
}

const READ = new Set(['select', 'with', 'show', 'describe', 'desc', 'explain', 'values', 'table'])
const WRITE = new Set([
  'insert',
  'update',
  'delete',
  'merge',
  'replace',
  'upsert',
  'truncate',
  'call',
  'exec',
  'execute',
])
const DDL = new Set([
  'create',
  'alter',
  'drop',
  'rename',
  'grant',
  'revoke',
  'attach',
  'detach',
  'vacuum',
  'reindex',
])

/** Tipo di istruzione dalla prima parola: serve a chiedere conferma prima di modificare dati o struttura. */
export function statementKind(sql: string): StatementKind {
  const first = /^[a-z]+/i.exec(stripLeadingComments(sql))?.[0]?.toLowerCase() ?? ''
  if (WRITE.has(first)) return 'write'
  if (DDL.has(first)) return 'ddl'
  if (first === 'pragma') return /^pragma\s+[\w.]+\s*=/i.test(stripLeadingComments(sql)) ? 'write' : 'read'
  if (READ.has(first)) {
    // `WITH x AS (…) DELETE …` o `SELECT … INTO nuova_tabella` modificano i dati: si trattano come scritture
    const body = stripLeadingComments(sql)
    if (first === 'with' && /\)\s*(insert|update|delete|merge)\b/i.test(body)) return 'write'
    if (first === 'select' && /\binto\s+[#@\w"[`]/i.test(body) && !/\binsert\b/i.test(body)) return 'write'
    return 'read'
  }
  return 'other'
}

/** Più di un'istruzione? Ignora `;` dentro stringhe, identificatori tra virgolette e commenti, e un `;` finale. */
export function hasMultipleStatements(sql: string): boolean {
  let i = 0
  while (i < sql.length) {
    const c = sql[i] as string
    if (c === "'" || c === '"' || c === '`') {
      const q = c
      i++
      while (i < sql.length && !(sql[i] === q && sql[i + 1] !== q)) i += sql[i] === q ? 2 : 1
      i++
    } else if (c === '-' && sql[i + 1] === '-') {
      while (i < sql.length && sql[i] !== '\n') i++
    } else if (c === '/' && sql[i + 1] === '*') {
      const end = sql.indexOf('*/', i + 2)
      i = end < 0 ? sql.length : end + 2
    } else if (c === ';') {
      i++
      if (/\S/.test(stripLeadingComments(sql.slice(i)))) return true
      return false
    } else {
      i++
    }
  }
  return false
}

/** Rende leggibile un valore di cella (null, data, oggetti, binari). */
export function formatCell(v: unknown): string {
  if (v === null || v === undefined) return 'NULL'
  if (typeof v === 'string') return v
  if (typeof v === 'object') return JSON.stringify(v)
  return String(v)
}

export const quoteIdent = (name: string): string => `"${name.replace(/"/g, '""')}"`

const text = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback)

export function normalizeConnection(raw: Partial<SqlConnection>): SqlConnection {
  const engine = ENGINES.find((e) => e.id === raw.engine)?.id ?? 'sqlite'
  const created = text(raw.createdAt, new Date(0).toISOString())
  const port =
    typeof raw.port === 'number' && Number.isInteger(raw.port) && raw.port > 0 && raw.port < 65536
      ? raw.port
      : 0
  return {
    id: text(raw.id),
    name: text(raw.name),
    engine,
    file: text(raw.file),
    host: text(raw.host),
    port: port || (ENGINES.find((e) => e.id === engine)?.port ?? 0),
    database: text(raw.database),
    user: text(raw.user),
    password: text(raw.password),
    ssl: raw.ssl === true,
    createdAt: created,
    updatedAt: text(raw.updatedAt, created),
  }
}

export function normalizeCsvFile(raw: Partial<SqlCsvFile>): SqlCsvFile {
  const created = text(raw.createdAt, new Date(0).toISOString())
  return {
    id: text(raw.id),
    path: text(raw.path),
    table: text(raw.table),
    delimiter: [',', ';', '\t', '|'].includes(text(raw.delimiter)) ? text(raw.delimiter) : '',
    header: raw.header !== false,
    createdAt: created,
    updatedAt: text(raw.updatedAt, created),
  }
}

export function normalizeSqlQuery(raw: Partial<SqlQuery>): SqlQuery {
  const created = text(raw.createdAt, new Date(0).toISOString())
  return {
    id: text(raw.id),
    title: text(raw.title),
    sql: text(raw.sql).slice(0, SQL_MAX_LENGTH),
    source: text(raw.source, CSV_SOURCE_ID),
    createdAt: created,
    updatedAt: text(raw.updatedAt, created),
    deletedAt: typeof raw.deletedAt === 'string' ? raw.deletedAt : null,
  }
}

export const sqlQueryTitle = (q: Pick<SqlQuery, 'title' | 'sql'>): string =>
  q.title.trim() || q.sql.trim().split('\n')[0]?.slice(0, 60) || 'Query senza titolo'

/** Descrizione breve di una connessione per l'elenco. */
export function connectionLabel(
  c: Pick<SqlConnection, 'name' | 'engine' | 'file' | 'host' | 'database'>,
): string {
  if (c.name.trim()) return c.name.trim()
  if (c.engine === 'sqlite') return c.file.split(/[\\/]/).pop() || 'SQLite'
  return [c.host, c.database].filter(Boolean).join('/') || 'Connessione'
}
