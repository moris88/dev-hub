import { toCsv } from '@shared/csv'
import { newSqlQuery } from '@shared/factories'
import { matchesShortcut, shortcutLabel } from '@shared/shortcuts'
import {
  CSV_SOURCE_ID,
  connectionLabel,
  type SqlConnection,
  type SqlCsvFile,
  type SqlQuery,
  type SqlResult,
  type SqlSchemaTable,
  sqlQueryTitle,
  statementKind,
} from '@shared/sql'
import type { SqlDialect } from '@shared/text-to-code'
import { ChevronDown, ChevronRight, Copy, Play, Plus, Settings2, Table2, Trash2 } from 'lucide-react'
import { type KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PromptToCode } from '../../components/PromptToCode'
import {
  askConfirm,
  btnPrimary,
  btnSecondary,
  Confirm,
  Empty,
  field,
  fieldFixed,
  iconBtn,
  ListRow,
  listBox,
  PageHeader,
  useToast,
} from '../../components/ui'
import { useAutosave } from '../../lib/useAutosave'
import { useShortcuts } from '../../lib/useShortcuts'
import { DISPLAY_ROWS, ResultTable } from './ResultTable'
import { SourcesModal } from './SourcesModal'

const cleanError = (e: unknown): string =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

const fmtDate = (iso: string): string =>
  new Date(iso).toLocaleDateString('it-IT', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })

type Outcome = { result: SqlResult; error?: undefined } | { error: string; result?: undefined }

/** Ultimo risultato di ogni query: resta mentre l'app è aperta (non viene salvato su disco). */
const lastOutcomes = new Map<string, Outcome>()

function SchemaPanel({
  tables,
  loading,
  error,
  onPick,
}: {
  tables: SqlSchemaTable[] | null
  loading: boolean
  error: string
  onPick: (table: string) => void
}) {
  const [open, setOpen] = useState<Set<string>>(new Set())
  const toggle = (name: string) =>
    setOpen((s) => {
      const n = new Set(s)
      if (n.has(name)) n.delete(name)
      else n.add(name)
      return n
    })
  return (
    <aside
      aria-label="Schema"
      className="w-56 shrink-0 overflow-y-auto border-slate-800 border-r p-2 text-sm"
    >
      {loading && <p className="p-1 text-slate-500 text-xs">Lettura dello schema…</p>}
      {error && (
        <p role="alert" className="p-1 text-red-300 text-xs">
          {error}
        </p>
      )}
      {!loading && !error && tables?.length === 0 && (
        <p className="p-1 text-slate-500 text-xs">Nessuna tabella. Carica un CSV o scegli un database.</p>
      )}
      <ul>
        {tables?.map((t) => (
          <li key={t.name}>
            <div className="flex items-center">
              <button
                type="button"
                aria-label={`${open.has(t.name) ? 'Chiudi' : 'Apri'} le colonne di ${t.name}`}
                aria-expanded={open.has(t.name)}
                className={iconBtn}
                onClick={() => toggle(t.name)}
              >
                {open.has(t.name) ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </button>
              <button
                type="button"
                title="Inserisci un SELECT di questa tabella"
                className="flex min-w-0 flex-1 items-center gap-1.5 px-1 py-1 text-left hover:text-emerald-400"
                onClick={() => onPick(t.name)}
              >
                <Table2 size={13} className="shrink-0 text-slate-500" />
                <span className="truncate">{t.name}</span>
              </button>
            </div>
            {open.has(t.name) && (
              <ul className="mb-1 ml-7 space-y-0.5 text-xs">
                {t.columns.map((c) => (
                  <li key={c.name} className="flex justify-between gap-2 font-mono">
                    <span className="truncate">{c.name}</span>
                    <span className="shrink-0 text-slate-500">{c.type}</span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </aside>
  )
}

function ResultsPanel({ outcome, running }: { outcome: Outcome | null; running: boolean }) {
  const shortcuts = useShortcuts()
  const toast = useToast()
  const [open, setOpen] = useState(true)
  const res = outcome?.result
  const status = running
    ? 'In esecuzione…'
    : !outcome
      ? `Risultati: premi Esegui (${shortcutLabel(shortcuts.run)}).`
      : outcome.error
        ? 'Errore'
        : res && res.columns.length === 0
          ? `Eseguita · ${res.affected ?? 0} righe interessate · ${res.durationMs} ms`
          : res
            ? `${res.rowCount}${res.truncated ? '+' : ''} righe · ${res.durationMs} ms${
                res.rowCount > DISPLAY_ROWS ? ` · ne mostro ${DISPLAY_ROWS}` : ''
              }${res.truncated ? ' · risultato tagliato: usa LIMIT o filtri' : ''}`
            : ''

  // A ogni nuova esecuzione il pannello si riapre
  // biome-ignore lint/correctness/useExhaustiveDependencies: si riapre quando arriva un nuovo risultato
  useEffect(() => setOpen(true), [outcome])

  const copy = async () => {
    if (!res) return
    try {
      await navigator.clipboard.writeText(toCsv(res.columns, res.rows))
      toast('success', 'Risultati copiati come CSV.')
    } catch {
      toast('error', 'Copia non riuscita.')
    }
  }

  return (
    <section
      aria-label="Risultato"
      className={`flex flex-col border-slate-800 border-t ${open ? 'h-1/2 min-h-32' : ''}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-slate-800 border-b px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            className={iconBtn}
            aria-expanded={open}
            aria-label={open ? 'Chiudi i risultati' : 'Apri i risultati'}
            title={open ? 'Chiudi i risultati' : 'Apri i risultati'}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </button>
          <p role="status" className={`text-sm ${outcome?.error ? 'text-red-300' : 'text-slate-400'}`}>
            {status}
          </p>
        </div>
        <button
          type="button"
          className={btnSecondary}
          disabled={!res || res.columns.length === 0}
          onClick={() => void copy()}
        >
          <Copy size={14} /> Copia CSV
        </button>
      </div>
      <div hidden={!open} className="min-h-0 flex-1 overflow-auto">
        {outcome?.error && (
          <pre
            role="alert"
            className="whitespace-pre-wrap wrap-break-word p-3 font-mono text-red-300 text-sm"
          >
            {outcome.error}
          </pre>
        )}
        {res && res.columns.length > 0 && <ResultTable columns={res.columns} rows={res.rows} />}
        {res && res.columns.length > 0 && res.rows.length === 0 && (
          <p className="p-3 text-slate-500 text-sm">Nessuna riga.</p>
        )}
      </div>
    </section>
  )
}

function QueryEditor({
  query,
  csv,
  connections,
  schemaVersion,
  onSave,
  onDelete,
  onSourcesChanged,
}: {
  query: SqlQuery
  csv: SqlCsvFile[]
  connections: SqlConnection[]
  schemaVersion: number
  onSave: (q: SqlQuery) => Promise<SqlQuery>
  onDelete: () => void
  onSourcesChanged: () => void
}) {
  const shortcuts = useShortcuts()
  const toast = useToast()
  const { local, update, flush } = useAutosave(query, onSave, () =>
    toast('error', 'Salvataggio non riuscito.'),
  )
  const area = useRef<HTMLTextAreaElement>(null)
  const [outcome, setOutcome] = useState<Outcome | null>(lastOutcomes.get(query.id) ?? null)
  const [running, setRunning] = useState(false)
  const [confirm, setConfirm] = useState<string | null>(null)
  const [schema, setSchema] = useState<SqlSchemaTable[] | null>(null)
  const [schemaLoading, setSchemaLoading] = useState(false)
  const [schemaError, setSchemaError] = useState('')
  const [showSchema, setShowSchema] = useState(true)

  const sourceOk = local.source === CSV_SOURCE_ID || connections.some((c) => c.id === local.source)
  const source = sourceOk ? local.source : CSV_SOURCE_ID
  const dialectOf = (id: string): SqlDialect => {
    const engine = connections.find((c) => c.id === id)?.engine
    return engine === 'postgres' || engine === 'mysql' || engine === 'mssql' ? engine : 'sqlite'
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: lo schema si rilegge se cambia sorgente, file o dopo una modifica
  useEffect(() => {
    let alive = true
    setSchemaLoading(true)
    setSchemaError('')
    window.desktop.sql
      .schema(source)
      .then((t) => alive && setSchema(t))
      .catch((e) => {
        if (!alive) return
        setSchema(null)
        setSchemaError(cleanError(e))
      })
      .finally(() => alive && setSchemaLoading(false))
    return () => {
      alive = false
    }
  }, [source, schemaVersion, csv.length])

  /** Il testo selezionato, se c'è; altrimenti tutta la query. */
  const currentSql = (): string => {
    const el = area.current
    if (el && el.selectionStart !== el.selectionEnd)
      return local.sql.slice(el.selectionStart, el.selectionEnd)
    return local.sql
  }

  const execute = async (sql: string, allowWrite: boolean) => {
    setRunning(true)
    await flush()
    let next: Outcome
    try {
      next = { result: await window.desktop.sql.run(source, sql, allowWrite) }
    } catch (e) {
      next = { error: cleanError(e) }
    }
    lastOutcomes.set(query.id, next)
    setOutcome(next)
    setRunning(false)
    if (next.result && next.result.kind !== 'read') onSourcesChanged()
  }

  const run = () => {
    if (running) return
    const sql = currentSql()
    if (!sql.trim()) {
      toast('error', 'Scrivi una query.')
      return
    }
    if (statementKind(sql) === 'read') void execute(sql, false)
    else setConfirm(sql)
  }

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (matchesShortcut(e, shortcuts.run)) {
      e.preventDefault()
      run()
    } else if (matchesShortcut(e, shortcuts.save)) {
      e.preventDefault()
      void flush()
    } else if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault()
      const el = e.currentTarget
      const { selectionStart: a, selectionEnd: b } = el
      update({ sql: `${local.sql.slice(0, a)}  ${local.sql.slice(b)}` })
      requestAnimationFrame(() => el.setSelectionRange(a + 2, a + 2))
    }
  }

  const insertSelect = (table: string) => {
    const quoted = /^[a-z_][a-z0-9_]*$/i.test(table) ? table : `"${table.replace(/"/g, '""')}"`
    const stmt = `SELECT * FROM ${quoted} LIMIT 100;`
    update({ sql: local.sql.trim() ? `${local.sql.replace(/\s+$/, '')}\n\n${stmt}` : stmt })
  }

  const kindOfConfirm = confirm ? statementKind(confirm) : 'read'
  const sourceLabel =
    source === CSV_SOURCE_ID
      ? 'i file CSV (in memoria: il file originale non cambia)'
      : connectionLabel(connections.find((c) => c.id === source) as SqlConnection)

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border-slate-800 border-b p-3">
        <input
          aria-label="Titolo della query"
          className={`${field} min-w-0 flex-1`}
          placeholder="Titolo (facoltativo)"
          value={local.title}
          onChange={(e) => update({ title: e.target.value })}
        />
        <select
          aria-label="Sorgente"
          className={`${fieldFixed} w-52`}
          value={source}
          onChange={(e) => update({ source: e.target.value })}
        >
          <option value={CSV_SOURCE_ID}>CSV ({csv.length} file)</option>
          {connections.map((c) => (
            <option key={c.id} value={c.id}>
              {connectionLabel(c)}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={btnPrimary}
          title={shortcutLabel(shortcuts.run)}
          disabled={running}
          onClick={run}
        >
          <Play size={14} /> Esegui
        </button>
        <button type="button" className={btnSecondary} onClick={onDelete}>
          <Trash2 size={14} /> Elimina
        </button>
      </div>
      <div className="flex min-h-0 flex-1">
        {showSchema && (
          <SchemaPanel tables={schema} loading={schemaLoading} error={schemaError} onPick={insertSelect} />
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-2 border-slate-800 border-b px-2 py-1 text-slate-500 text-xs">
            <button type="button" className="hover:text-white" onClick={() => setShowSchema((s) => !s)}>
              {showSchema ? 'Nascondi schema' : 'Mostra schema'}
            </button>
            <span>· se selezioni del testo, esegue solo quello</span>
          </div>
          <PromptToCode
            placeholder="Descrivi la query, es. i 10 clienti con più ordini nel 2026"
            current={local.sql}
            onApply={(sql) => update({ sql })}
            generate={(prompt) =>
              window.desktop.textToCode.sql({
                prompt,
                schema: schema ?? [],
                dialect: dialectOf(source),
              })
            }
          />
          <textarea
            ref={area}
            aria-label="Query SQL"
            spellCheck={false}
            className="min-h-0 flex-1 resize-none border-0 bg-transparent p-4 font-mono text-sm outline-none"
            placeholder={'SELECT * FROM tabella LIMIT 100;'}
            value={local.sql}
            onChange={(e) => update({ sql: e.target.value })}
            onKeyDown={onKey}
          />
        </div>
      </div>
      <ResultsPanel outcome={outcome} running={running} />
      {confirm && (
        <Confirm
          danger
          title={kindOfConfirm === 'ddl' ? 'Modificare la struttura?' : 'Modificare i dati?'}
          text={
            <div className="space-y-2">
              <p>
                Questa istruzione può modificare {kindOfConfirm === 'ddl' ? 'la struttura' : 'i dati'} di{' '}
                <b>{sourceLabel}</b>.
              </p>
              <pre className="max-h-40 overflow-auto whitespace-pre-wrap border border-slate-800 p-2 font-mono text-xs">
                {confirm}
              </pre>
              <p className="text-slate-400 text-xs">Su un database vero la modifica non si può annullare.</p>
            </div>
          }
          confirmLabel="Esegui"
          onConfirm={() => {
            const sql = confirm
            setConfirm(null)
            void execute(sql, true)
          }}
          onClose={() => setConfirm(null)}
        />
      )}
    </>
  )
}

/** Sezione SQL: carica CSV e interrogali con SQL, oppure collegati a SQLite, PostgreSQL, MySQL e SQL Server. */
export function SqlView() {
  const toast = useToast()
  const [queries, setQueries] = useState<SqlQuery[]>([])
  const [csv, setCsv] = useState<SqlCsvFile[]>([])
  const [connections, setConnections] = useState<SqlConnection[]>([])
  const [loaded, setLoaded] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [sources, setSources] = useState(false)
  const [removing, setRemoving] = useState<SqlQuery | null>(null)
  const [schemaVersion, setSchemaVersion] = useState(0)

  useEffect(() => {
    let alive = true
    Promise.all([
      window.desktop.sql.queries.list(),
      window.desktop.sql.csv.list(),
      window.desktop.sql.connections.list(),
    ])
      .then(([q, f, c]) => {
        if (!alive) return
        setQueries(q)
        setCsv(f)
        setConnections(c)
        setLoaded(true)
      })
      .catch(() => alive && toast('error', 'Impossibile leggere i dati SQL.'))
    return () => {
      alive = false
    }
  }, [toast])

  const save = useCallback(async (q: SqlQuery): Promise<SqlQuery> => {
    const saved = await window.desktop.sql.queries.save(q)
    setQueries((all) =>
      all.some((x) => x.id === saved.id) ? all.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...all],
    )
    return saved
  }, [])

  const visible = useMemo(() => {
    const s = search.trim().toLowerCase()
    return queries
      .filter((q) => !s || q.title.toLowerCase().includes(s) || q.sql.toLowerCase().includes(s))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }, [queries, search])
  const current = queries.find((q) => q.id === selected) ?? visible[0]

  const create = async () => {
    try {
      const created = await save(
        newSqlQuery({ source: csv.length || !connections[0] ? CSV_SOURCE_ID : connections[0].id }),
      )
      setSelected(created.id)
      setSearch('')
    } catch {
      toast('error', 'Impossibile creare la query.')
    }
  }

  const remove = async (q: SqlQuery) => {
    try {
      await window.desktop.sql.queries.remove(q.id)
      setQueries((all) => all.filter((x) => x.id !== q.id))
      setSelected(null)
      setRemoving(null)
    } catch {
      toast('error', 'Impossibile eliminare la query.')
    }
  }

  const addCsv = async () => {
    try {
      const added = await window.desktop.sql.csv.add()
      if (added.length) {
        setCsv((c) => [...c, ...added])
        toast(
          'success',
          `Caricat${added.length === 1 ? 'o 1 file' : `i ${added.length} file`}: ora sono tabelle della sorgente CSV.`,
        )
      }
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <PageHeader
        title="SQL"
        text="Carica file CSV e interrogali con SQL (anche più file insieme), oppure collegati a un database SQLite, PostgreSQL, MySQL o SQL Server. Le modifiche ai dati chiedono sempre conferma."
      >
        <button type="button" className={btnSecondary} onClick={() => void addCsv()}>
          <Plus size={14} /> Carica CSV
        </button>
        <button type="button" className={btnSecondary} onClick={() => setSources(true)}>
          <Settings2 size={14} /> Sorgenti dati
        </button>
        <button type="button" className={btnPrimary} onClick={() => void create()}>
          <Plus size={14} /> Nuova query
        </button>
      </PageHeader>

      <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-[16rem_1fr]">
        <div className="flex min-h-0 flex-col gap-2">
          <input
            aria-label="Cerca nelle query"
            placeholder="Cerca nelle query…"
            className={field}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <ul aria-label="Elenco query" className={`min-h-0 flex-1 overflow-y-auto ${listBox}`}>
            {visible.map((q) => (
              <ListRow
                key={q.id}
                active={q.id === current?.id}
                title={sqlQueryTitle(q)}
                subtitle={fmtDate(q.updatedAt)}
                onSelect={() => setSelected(q.id)}
                deleteLabel="Elimina"
                onDelete={() => {
                  void askConfirm({
                    title: 'Eliminare la query?',
                    text: 'La query viene eliminata e non si può annullare.',
                    confirmLabel: 'Elimina',
                    danger: true,
                  }).then((ok) => {
                    if (ok) void remove(q)
                  })
                }}
              />
            ))}
            {queries.length > 0 && visible.length === 0 && (
              <li className="px-3 py-2 text-slate-500 text-sm">Nessun risultato.</li>
            )}
          </ul>
        </div>

        <article className="flex min-h-0 min-w-0 flex-col border border-slate-800">
          {current ? (
            <QueryEditor
              key={current.id}
              query={current}
              csv={csv}
              connections={connections}
              schemaVersion={schemaVersion}
              onSave={save}
              onDelete={() => setRemoving(current)}
              onSourcesChanged={() => setSchemaVersion((v) => v + 1)}
            />
          ) : (
            <div className="p-5">
              {loaded && (
                <Empty>
                  Nessuna query: creane una con «Nuova query». Per iniziare con i dati carica un file con
                  «Carica CSV» oppure aggiungi un database da «Sorgenti dati».
                </Empty>
              )}
            </div>
          )}
        </article>
      </div>

      {sources && (
        <SourcesModal
          csv={csv}
          connections={connections}
          onCsvChange={(f) => {
            setCsv(f)
            setSchemaVersion((v) => v + 1)
          }}
          onConnectionsChange={setConnections}
          onClose={() => setSources(false)}
        />
      )}
      {removing && (
        <Confirm
          danger
          title="Elimina query"
          text={`Eliminare «${sqlQueryTitle(removing)}»? Non si può annullare.`}
          confirmLabel="Elimina"
          onConfirm={() => void remove(removing)}
          onClose={() => setRemoving(null)}
        />
      )}
    </div>
  )
}
