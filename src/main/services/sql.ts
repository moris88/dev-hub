import { promises as fs } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { buildTable, CSV_MAX_BYTES, parseCsv } from '@shared/csv'
import { JSON_QUERY_MAX_CHARS, JSON_TABLE, jsonToMatrix, pickPath } from '@shared/json-query'
import {
  hasMultipleStatements,
  quoteIdent,
  SQL_MAX_LENGTH,
  SQL_MAX_ROWS,
  SQL_TIMEOUT_MS,
  type SqlConnection,
  type SqlCsvFile,
  type SqlResult,
  type SqlSchemaTable,
  statementKind,
} from '@shared/sql'

/** Dove eseguire: i file CSV caricati (SQLite in memoria) o una connessione. */
export type SqlTarget =
  | { kind: 'csv'; files: SqlCsvFile[] }
  | { kind: 'conn'; conn: SqlConnection }
  /** Strumenti → JSON: il documento (o la parte al percorso indicato) diventa la tabella `json`. */
  | { kind: 'json'; text: string; path: string }

interface Raw {
  columns: string[]
  rows: unknown[][]
  affected: number | null
}

/** Valori adatti al passaggio al renderer e alla visualizzazione. */
function plain(v: unknown): unknown {
  if (v === null || v === undefined) return null
  if (typeof v === 'bigint') return v.toString()
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString()
  if (v instanceof Uint8Array) return `[binario ${v.byteLength} byte]`
  if (typeof v === 'object')
    return JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? x.toString() : x)))
  return v
}

const clean = (e: unknown): Error => {
  const msg = e instanceof Error ? e.message : String(e)
  return new Error(msg.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))
}

// ───────── SQLite (file e CSV in memoria) ─────────

function runLocal(db: DatabaseSync, sql: string): Raw {
  const stmt = db.prepare(sql)
  const names = stmt.columns().map((c) => c.name)
  if (names.length === 0) return { columns: [], rows: [], affected: Number(stmt.run().changes) }
  stmt.setReturnArrays(true)
  const rows: unknown[][] = []
  for (const r of stmt.iterate()) {
    rows.push((r as unknown as unknown[]).map(plain))
    if (rows.length > SQL_MAX_ROWS) break
  }
  return { columns: names, rows, affected: null }
}

/** Database usa e getta con la tabella `json`, chiuso subito dopo la query. */
function runOnJson(jsonText: string, path: string, sql: string): Raw {
  if (jsonText.length > JSON_QUERY_MAX_CHARS) throw new Error('JSON troppo grande (massimo 20 MB).')
  let parsed: unknown
  try {
    parsed = JSON.parse(jsonText)
  } catch (e) {
    throw new Error(`JSON non valido: ${e instanceof Error ? e.message : String(e)}`)
  }
  const picked = pickPath(parsed, path)
  if (!picked.ok) throw new Error(picked.error)
  const table = buildTable(jsonToMatrix(picked.value), true)
  const db = new DatabaseSync(':memory:')
  try {
    db.exec(
      `CREATE TABLE ${quoteIdent(JSON_TABLE)} (${table.columns.map((c) => `${quoteIdent(c.name)} ${c.type}`).join(', ')})`,
    )
    const insert = db.prepare(
      `INSERT INTO ${quoteIdent(JSON_TABLE)} VALUES (${table.columns.map(() => '?').join(', ')})`,
    )
    for (const row of table.rows) insert.run(...row)
    return runLocal(db, sql)
  } finally {
    db.close()
  }
}

let csvDb: DatabaseSync | null = null
let csvSignature = ''

async function loadCsvIntoDb(db: DatabaseSync, f: SqlCsvFile): Promise<void> {
  const stat = await fs.stat(f.path)
  if (stat.size > CSV_MAX_BYTES) throw new Error(`${f.path}: file troppo grande (massimo 100 MB).`)
  const table = buildTable(parseCsv(await fs.readFile(f.path, 'utf8'), f.delimiter), f.header)
  if (table.columns.length === 0) throw new Error(`${f.path}: il file è vuoto.`)
  db.exec(
    `CREATE TABLE ${quoteIdent(f.table)} (${table.columns.map((c) => `${quoteIdent(c.name)} ${c.type}`).join(', ')})`,
  )
  const insert = db.prepare(
    `INSERT INTO ${quoteIdent(f.table)} VALUES (${table.columns.map(() => '?').join(', ')})`,
  )
  db.exec('BEGIN')
  try {
    for (const row of table.rows) insert.run(...(row as (string | number | null)[]))
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}

/** Database in memoria con tutti i CSV: si ricostruisce solo se cambia l'elenco o un file. */
async function csvDatabase(files: SqlCsvFile[]): Promise<DatabaseSync> {
  const parts: string[] = []
  for (const f of files) {
    let stamp = 'mancante'
    try {
      const s = await fs.stat(f.path)
      stamp = `${s.size}:${s.mtimeMs}`
    } catch {
      throw new Error(`File CSV non trovato: ${f.path}`)
    }
    parts.push(`${f.id}|${f.path}|${f.table}|${f.delimiter}|${f.header}|${stamp}`)
  }
  const signature = parts.join('\n')
  if (csvDb && signature === csvSignature) return csvDb
  csvDb?.close()
  csvDb = null
  const db = new DatabaseSync(':memory:')
  try {
    for (const f of files) await loadCsvIntoDb(db, f)
  } catch (e) {
    db.close()
    throw clean(e)
  }
  csvDb = db
  csvSignature = signature
  return db
}

export function closeSqlDatabases(): void {
  csvDb?.close()
  csvDb = null
  csvSignature = ''
}

// ───────── Server ─────────

async function runPostgres(c: SqlConnection, sql: string): Promise<Raw> {
  const mod = await import('pg')
  const pg = mod.default ?? mod
  const client = new pg.Client({
    host: c.host,
    port: c.port,
    database: c.database || undefined,
    user: c.user,
    password: c.password,
    ssl: c.ssl ? true : undefined,
    connectionTimeoutMillis: 10_000,
    statement_timeout: SQL_TIMEOUT_MS,
    query_timeout: SQL_TIMEOUT_MS,
  })
  await client.connect()
  try {
    const r = await client.query({ text: sql, rowMode: 'array' })
    const res = Array.isArray(r) ? (r[r.length - 1] ?? r[0]) : r
    const columns = ((res.fields ?? []) as { name: string }[]).map((f) => f.name)
    return {
      columns,
      rows: columns.length
        ? (res.rows as unknown[][]).slice(0, SQL_MAX_ROWS + 1).map((row) => row.map(plain))
        : [],
      affected: columns.length ? null : (res.rowCount ?? 0),
    }
  } finally {
    await client.end().catch(() => undefined)
  }
}

async function runMysql(c: SqlConnection, sql: string): Promise<Raw> {
  const mod = await import('mysql2/promise')
  const mysql = mod.default ?? mod
  const conn = await mysql.createConnection({
    host: c.host,
    port: c.port,
    database: c.database || undefined,
    user: c.user,
    password: c.password,
    ssl: c.ssl ? {} : undefined,
    connectTimeout: 10_000,
    rowsAsArray: true,
    dateStrings: true,
    supportBigNumbers: true,
    bigNumberStrings: true,
  })
  try {
    const [res, fields] = await conn.query({ sql, timeout: SQL_TIMEOUT_MS })
    if (Array.isArray(res)) {
      const columns = ((fields ?? []) as { name: string }[]).map((f) => f.name)
      return {
        columns,
        rows: (res as unknown[][]).slice(0, SQL_MAX_ROWS + 1).map((row) => row.map(plain)),
        affected: null,
      }
    }
    return { columns: [], rows: [], affected: Number((res as { affectedRows?: number }).affectedRows ?? 0) }
  } finally {
    await conn.end().catch(() => undefined)
  }
}

async function runMssql(c: SqlConnection, sql: string): Promise<Raw> {
  const mod = await import('mssql')
  const mssql = mod.default ?? mod
  const pool = new mssql.ConnectionPool({
    server: c.host,
    port: c.port,
    database: c.database || undefined,
    user: c.user,
    password: c.password,
    connectionTimeout: 10_000,
    requestTimeout: SQL_TIMEOUT_MS,
    options: { encrypt: c.ssl, trustServerCertificate: !c.ssl },
  })
  await pool.connect()
  try {
    const req = pool.request()
    req.arrayRowMode = true
    const res = await req.query(sql)
    const arr = res as unknown as { recordsets?: unknown[][][]; columns?: { name: string }[][] }
    const set = arr.recordsets?.[0]
    const columns = arr.columns?.[0]?.map((x) => x.name) ?? []
    if (!set || columns.length === 0) {
      return { columns: [], rows: [], affected: (res.rowsAffected ?? []).reduce((a, b) => a + b, 0) }
    }
    return { columns, rows: set.slice(0, SQL_MAX_ROWS + 1).map((row) => row.map(plain)), affected: null }
  } finally {
    await pool.close().catch(() => undefined)
  }
}

async function runConnection(c: SqlConnection, sql: string, allowWrite: boolean): Promise<Raw> {
  if (c.engine === 'sqlite') {
    if (!c.file.trim()) throw new Error('Scegli il file SQLite.')
    try {
      await fs.access(c.file)
    } catch {
      throw new Error(`File non trovato: ${c.file}`)
    }
    const db = new DatabaseSync(c.file, { readOnly: !allowWrite })
    try {
      return runLocal(db, sql)
    } finally {
      db.close()
    }
  }
  if (!c.host.trim()) throw new Error('Scrivi l’indirizzo del server.')
  if (c.engine === 'postgres') return runPostgres(c, sql)
  if (c.engine === 'mysql') return runMysql(c, sql)
  return runMssql(c, sql)
}

const withTimeout = <T>(p: Promise<T>, ms: number): Promise<T> =>
  new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`Tempo scaduto dopo ${Math.round(ms / 1000)} secondi.`)), ms)
    p.then(
      (v) => {
        clearTimeout(t)
        resolve(v)
      },
      (e) => {
        clearTimeout(t)
        reject(e)
      },
    )
  })

/** Esegue una sola istruzione. Le scritture (e quello che non si riconosce) richiedono `allowWrite`. */
export async function runSql(target: SqlTarget, sql: string, allowWrite: boolean): Promise<SqlResult> {
  const text = sql.trim()
  if (!text) throw new Error('Scrivi una query.')
  if (text.length > SQL_MAX_LENGTH) throw new Error('Query troppo lunga.')
  if (hasMultipleStatements(text)) throw new Error('Esegui una sola istruzione per volta.')
  const kind = statementKind(text)
  if (kind !== 'read' && !allowWrite)
    throw new Error(
      'Questa istruzione può modificare dati o struttura: serve la conferma prima di eseguirla.',
    )
  const start = Date.now()
  try {
    const raw =
      target.kind === 'csv'
        ? runLocal(await csvDatabase(target.files), text)
        : target.kind === 'json'
          ? runOnJson(target.text, target.path, text)
          : await withTimeout(runConnection(target.conn, text, allowWrite), SQL_TIMEOUT_MS + 5000)
    const truncated = raw.rows.length > SQL_MAX_ROWS
    const rows = truncated ? raw.rows.slice(0, SQL_MAX_ROWS) : raw.rows
    return {
      columns: raw.columns,
      rows,
      rowCount: rows.length,
      truncated,
      affected: raw.affected,
      durationMs: Date.now() - start,
      kind,
    }
  } catch (e) {
    throw clean(e)
  }
}

const SCHEMA_SQL = {
  postgres: `SELECT table_schema AS s, table_name AS t, column_name AS c, data_type AS d
    FROM information_schema.columns WHERE table_schema NOT IN ('pg_catalog','information_schema')
    ORDER BY table_schema, table_name, ordinal_position`,
  mysql: `SELECT table_schema AS s, table_name AS t, column_name AS c, data_type AS d
    FROM information_schema.columns WHERE table_schema = DATABASE() ORDER BY table_name, ordinal_position`,
  mssql: `SELECT TABLE_SCHEMA AS s, TABLE_NAME AS t, COLUMN_NAME AS c, DATA_TYPE AS d
    FROM INFORMATION_SCHEMA.COLUMNS ORDER BY TABLE_SCHEMA, TABLE_NAME, ORDINAL_POSITION`,
} as const

const DEFAULT_SCHEMAS = new Set(['public', 'dbo'])

function schemaOfLocal(db: DatabaseSync): SqlSchemaTable[] {
  const tables = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )
    .all() as { name: string }[]
  return tables.map((t) => ({
    name: t.name,
    columns: (
      db.prepare(`PRAGMA table_info(${quoteIdent(t.name)})`).all() as { name: string; type: string }[]
    ).map((c) => ({ name: c.name, type: c.type || '' })),
  }))
}

/** Tabelle e colonne della sorgente, per il pannello laterale. */
export async function loadSchema(target: SqlTarget): Promise<SqlSchemaTable[]> {
  try {
    if (target.kind === 'csv')
      return target.files.length ? schemaOfLocal(await csvDatabase(target.files)) : []
    if (target.kind === 'json') return []
    const c = target.conn
    if (c.engine === 'sqlite') {
      if (!c.file.trim()) throw new Error('Scegli il file SQLite.')
      const db = new DatabaseSync(c.file, { readOnly: true })
      try {
        return schemaOfLocal(db)
      } finally {
        db.close()
      }
    }
    const raw = await withTimeout(runConnection(c, SCHEMA_SQL[c.engine], false), 20_000)
    const out = new Map<string, SqlSchemaTable>()
    for (const [s, t, col, d] of raw.rows as string[][]) {
      const name = DEFAULT_SCHEMAS.has(String(s)) || c.engine === 'mysql' ? String(t) : `${s}.${t}`
      const table = out.get(name) ?? { name, columns: [] }
      table.columns.push({ name: String(col), type: String(d) })
      out.set(name, table)
    }
    return [...out.values()]
  } catch (e) {
    throw clean(e)
  }
}

/** Prova la connessione: connette ed esegue `SELECT 1` (SQLite: apre il file). */
export async function testConnection(c: SqlConnection): Promise<void> {
  try {
    await withTimeout(runConnection(c, 'SELECT 1', false), 20_000)
  } catch (e) {
    throw clean(e)
  }
}
