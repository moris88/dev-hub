import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterAll, describe, expect, it } from 'vitest'
import {
  closeSqlDatabases,
  loadSchema,
  runSql,
  type SqlTarget,
  testConnection,
} from '../src/main/services/sql'
import {
  buildTable,
  detectDelimiter,
  parseCsv,
  sanitizeName,
  tableNameFromFile,
  toCsv,
} from '../src/shared/csv'
import {
  hasMultipleStatements,
  normalizeConnection,
  normalizeCsvFile,
  normalizeSqlQuery,
  SQL_MAX_ROWS,
  type SqlConnection,
  statementKind,
} from '../src/shared/sql'

const dir = mkdtempSync(join(tmpdir(), 'devhub-sql-'))
afterAll(() => closeSqlDatabases())

describe('CSV', () => {
  it('legge virgolette, "" , a capo nei campi, CRLF e BOM', () => {
    const rows = parseCsv('\uFEFFnome,nota\r\n"Rossi, M.","dice ""ciao""\nsu due righe"\r\nVerdi,\r\n')
    expect(rows).toEqual([
      ['nome', 'nota'],
      ['Rossi, M.', 'dice "ciao"\nsu due righe'],
      ['Verdi', ''],
    ])
  })

  it('riconosce il separatore e ignora quelli tra virgolette', () => {
    expect(detectDelimiter('a;b;c\n1;2;3')).toBe(';')
    expect(detectDelimiter('a\tb\n1\t2')).toBe('\t')
    expect(detectDelimiter('"a,b,c";d\n1;2')).toBe(';')
    expect(parseCsv('a;b\n1;"x;y"')).toEqual([
      ['a', 'b'],
      ['1', 'x;y'],
    ])
  })

  it('costruisce la tabella: nomi puliti e univoci, tipi dedotti, vuoti = NULL', () => {
    const t = buildTable(parseCsv('Città,Prezzo €,Qtà,Prezzo €,\nRoma,1.5,3,x,\nBari,2,,y,\n'))
    expect(t.columns.map((c) => c.name)).toEqual(['citta', 'prezzo', 'qta', 'prezzo_2', 'colonna_5'])
    expect(t.columns.map((c) => c.type)).toEqual(['TEXT', 'REAL', 'INTEGER', 'TEXT', 'TEXT'])
    expect(t.rows[1]).toEqual(['Bari', 2, null, 'y', null])
    const noHead = buildTable([['1', 'a']], false)
    expect(noHead.columns.map((c) => c.name)).toEqual(['colonna_1', 'colonna_2'])
  })

  it('nomi di tabella/colonna validi per SQL', () => {
    expect(sanitizeName('  1 Totale %  ', 'x')).toBe('_1_totale')
    expect(sanitizeName('???', 'x')).toBe('x')
    expect(tableNameFromFile('C:\\dati\\Vendite 2026.csv')).toBe('vendite_2026')
  })

  it('esporta in CSV con le virgolette dove servono', () => {
    expect(
      toCsv(
        ['a', 'b'],
        [
          ['x,y', null],
          ['"q"', 3],
        ],
      ),
    ).toBe('a,b\r\n"x,y",\r\n"""q""",3')
  })
})

describe('classificazione delle istruzioni', () => {
  it('distingue letture, scritture e struttura', () => {
    expect(statementKind('  -- commento\nSELECT 1')).toBe('read')
    expect(statementKind('/* x */ with a as (select 1) select * from a')).toBe('read')
    expect(statementKind('WITH a AS (SELECT 1) DELETE FROM t')).toBe('write')
    expect(statementKind('select * into nuova from t')).toBe('write')
    expect(statementKind('Update t set a=1')).toBe('write')
    expect(statementKind('DROP TABLE t')).toBe('ddl')
    expect(statementKind('PRAGMA table_info(t)')).toBe('read')
    expect(statementKind('PRAGMA journal_mode = off')).toBe('write')
    expect(statementKind('boh')).toBe('other')
    expect(statementKind('')).toBe('other')
  })

  it('riconosce più istruzioni ignorando stringhe e commenti', () => {
    expect(hasMultipleStatements('select 1; select 2')).toBe(true)
    expect(hasMultipleStatements("select ';' as a;")).toBe(false)
    expect(hasMultipleStatements('select 1 -- a; b\n;')).toBe(false)
    expect(hasMultipleStatements('select 1; -- fine')).toBe(false)
    expect(hasMultipleStatements('select "a;b" from t')).toBe(false)
  })
})

describe('normalizzazione', () => {
  it('riempie i valori mancanti e limita i non validi', () => {
    expect(normalizeConnection({ engine: 'postgres' as never }).port).toBe(5432)
    expect(normalizeConnection({ engine: 'boh' as never }).engine).toBe('sqlite')
    expect(normalizeConnection({ engine: 'mssql', port: 99999 }).port).toBe(1433)
    expect(normalizeCsvFile({ delimiter: 'x' }).delimiter).toBe('')
    expect(normalizeCsvFile({}).header).toBe(true)
    expect(normalizeSqlQuery({}).source).toBe('csv')
  })
})

const csvFile = (name: string, text: string, table = name) => {
  const path = join(dir, `${name}.csv`)
  writeFileSync(path, text)
  return { id: name, path, table, delimiter: '', header: true, createdAt: '', updatedAt: '' }
}

describe('query sui CSV', () => {
  const clienti = csvFile('clienti', 'id,nome,citta\n1,Anna,Roma\n2,Luca,Bari\n3,Mia,Roma\n')
  const ordini = csvFile('ordini', 'id;cliente;importo\n10;1;12,5\n11;1;7\n12;2;3\n'.replace('12,5', '12.5'))
  const target: SqlTarget = { kind: 'csv', files: [clienti, ordini] }

  it('interroga e unisce più file', async () => {
    const r = await runSql(
      target,
      'SELECT c.nome, SUM(o.importo) AS tot FROM clienti c JOIN ordini o ON o.cliente = c.id GROUP BY c.nome ORDER BY tot DESC',
      false,
    )
    expect(r.columns).toEqual(['nome', 'tot'])
    expect(r.rows).toEqual([
      ['Anna', 19.5],
      ['Luca', 3],
    ])
    expect(r.kind).toBe('read')
    expect(r.affected).toBeNull()
  })

  it('mostra lo schema con i tipi dedotti', async () => {
    const s = await loadSchema(target)
    expect(s.map((t) => t.name)).toEqual(['clienti', 'ordini'])
    expect(s[1]?.columns).toEqual([
      { name: 'id', type: 'INTEGER' },
      { name: 'cliente', type: 'INTEGER' },
      { name: 'importo', type: 'REAL' },
    ])
  })

  it('chiede conferma per le scritture e le esegue in memoria', async () => {
    await expect(runSql(target, 'DELETE FROM clienti', false)).rejects.toThrow(/conferma/)
    await expect(runSql(target, 'boh', false)).rejects.toThrow(/conferma/)
    const w = await runSql(target, "UPDATE clienti SET citta='Milano' WHERE citta='Roma'", true)
    expect(w.affected).toBe(2)
    expect(
      (await runSql(target, "SELECT count(*) FROM clienti WHERE citta='Milano'", false)).rows[0],
    ).toEqual([2])
  })

  it('rilegge il file quando cambia', async () => {
    writeFileSync(clienti.path, 'id,nome,citta\n1,Anna,Roma\n2,Luca,Bari\n3,Mia,Roma\n4,Zoe,Pisa\n')
    const r = await runSql(target, 'SELECT count(*) FROM clienti', false)
    expect(r.rows[0]).toEqual([4])
  })

  it('errori chiari: vuota, più istruzioni, SQL sbagliato, file mancante', async () => {
    await expect(runSql(target, '  ', false)).rejects.toThrow(/Scrivi una query/)
    await expect(runSql(target, 'select 1; select 2', false)).rejects.toThrow(/una sola istruzione/)
    await expect(runSql(target, 'select * from non_esiste', false)).rejects.toThrow(/non_esiste/)
    const gone = { ...clienti, id: 'x', path: join(dir, 'manca.csv'), table: 'manca' }
    await expect(runSql({ kind: 'csv', files: [gone] }, 'select 1', false)).rejects.toThrow(/non trovato/)
  })

  it('taglia i risultati enormi', async () => {
    const big = csvFile('grande', `n\n${Array.from({ length: SQL_MAX_ROWS + 50 }, (_, i) => i).join('\n')}\n`)
    const r = await runSql({ kind: 'csv', files: [big] }, 'SELECT n FROM grande', false)
    expect(r.rows).toHaveLength(SQL_MAX_ROWS)
    expect(r.truncated).toBe(true)
  })

  it('senza file CSV lo schema è vuoto', async () => {
    expect(await loadSchema({ kind: 'csv', files: [] })).toEqual([])
  })
})

describe('database SQLite su file', () => {
  const file = join(dir, 'prova.db')
  const db = new DatabaseSync(file)
  db.exec(
    "CREATE TABLE persone (id INTEGER PRIMARY KEY, nome TEXT); INSERT INTO persone VALUES (1,'Ada'),(2,'Linus')",
  )
  db.close()
  const conn: SqlConnection = normalizeConnection({ id: 'c1', name: 'prova', engine: 'sqlite', file })
  const target: SqlTarget = { kind: 'conn', conn }

  it('legge, mostra lo schema e prova la connessione', async () => {
    const r = await runSql(target, 'SELECT nome FROM persone ORDER BY id', false)
    expect(r.rows).toEqual([['Ada'], ['Linus']])
    expect(await loadSchema(target)).toEqual([
      {
        name: 'persone',
        columns: [
          { name: 'id', type: 'INTEGER' },
          { name: 'nome', type: 'TEXT' },
        ],
      },
    ])
    await expect(testConnection(conn)).resolves.toBeUndefined()
  })

  it('scrive solo con conferma e il file cambia davvero', async () => {
    await expect(runSql(target, "INSERT INTO persone VALUES (3,'Grace')", false)).rejects.toThrow(/conferma/)
    const w = await runSql(target, "INSERT INTO persone VALUES (3,'Grace')", true)
    expect(w.affected).toBe(1)
    expect((await runSql(target, 'SELECT count(*) FROM persone', false)).rows[0]).toEqual([3])
  })

  it('errori: file mancante e server senza indirizzo', async () => {
    await expect(testConnection({ ...conn, file: join(dir, 'no.db') })).rejects.toThrow(/non trovato/)
    await expect(testConnection({ ...conn, file: '' })).rejects.toThrow(/Scegli il file/)
    const pg = normalizeConnection({ engine: 'postgres', host: '' })
    await expect(testConnection(pg)).rejects.toThrow(/server/)
  })

  it('un server non raggiungibile dà errore senza bloccare', async () => {
    const pg = normalizeConnection({ engine: 'postgres', host: '127.0.0.1', port: 1, user: 'u' })
    await expect(testConnection(pg)).rejects.toThrow()
  }, 30_000)
})

describe('SQL sul JSON (Strumenti)', () => {
  const json = JSON.stringify({
    data: [
      { id: 1, nome: 'Mario', a: { b: 2 } },
      { id: 2, nome: 'Anna' },
    ],
  })

  it('interroga la tabella json al percorso scelto', async () => {
    const r = await runSql(
      { kind: 'json', text: json, path: 'data' },
      'SELECT nome, a_b FROM json WHERE id > 0 ORDER BY id',
      false,
    )
    expect(r.columns).toEqual(['nome', 'a_b'])
    expect(r.rows).toEqual([
      ['Mario', 2],
      ['Anna', null],
    ])
  })

  it('rifiuta scritture, JSON non valido e percorsi inesistenti', async () => {
    await expect(
      runSql({ kind: 'json', text: json, path: 'data' }, 'DELETE FROM json', false),
    ).rejects.toThrow()
    await expect(runSql({ kind: 'json', text: '{x', path: '' }, 'SELECT 1', false)).rejects.toThrow(
      'JSON non valido',
    )
    await expect(runSql({ kind: 'json', text: json, path: 'manca' }, 'SELECT 1', false)).rejects.toThrow(
      'non esiste',
    )
  })
})
