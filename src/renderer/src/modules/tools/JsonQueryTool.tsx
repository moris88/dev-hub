import { buildTable, toCsv } from '@shared/csv'
import { JSON_TABLE, jsonToMatrix, pickPath, searchJson } from '@shared/json-query'
import type { SqlResult } from '@shared/sql'
import { Copy, Download, Play } from 'lucide-react'
import { useMemo, useState } from 'react'
import { btnPrimary, btnSecondary, field, useToast } from '../../components/ui'
import { ResultTable } from '../sql/ResultTable'

const errorText = (e: unknown) =>
  e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(e)

/** Ricerca di un testo in chiavi e valori del JSON, con il percorso di ogni risultato. */
export function JsonSearch({ value }: { value: unknown }) {
  const [query, setQuery] = useState('')
  const hits = useMemo(() => searchJson(value, query), [value, query])
  return (
    <div className="space-y-2">
      <input
        className={field}
        aria-label="Testo da cercare"
        placeholder="Cerca nelle chiavi e nei valori…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {query.trim() && (
        <p className="text-slate-400 text-sm">
          {hits.length} {hits.length === 1 ? 'risultato' : 'risultati'}
        </p>
      )}
      {hits.length > 0 && (
        <table className="w-full border border-slate-800 text-sm">
          <tbody>
            {hits.map((h, i) => (
              <tr key={`${h.path}-${h.where}-${i}`} className="border-slate-800 border-t font-mono text-xs">
                <td className="p-2 text-emerald-300">{h.path}</td>
                <td className="p-2 text-slate-500">{h.where === 'key' ? 'chiave' : 'valore'}</td>
                <td className="break-all p-2 text-slate-300">{h.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

/** Query SQL (solo lettura) sulla tabella `json`, risultato in tabella e in CSV, con esportazione. */
export function JsonSql({ text, value }: { text: string; value: unknown }) {
  const [path, setPath] = useState('')
  const [sql, setSql] = useState(`SELECT * FROM ${JSON_TABLE} LIMIT 100`)
  const [result, setResult] = useState<SqlResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  const columns = useMemo(() => {
    const picked = pickPath(value, path)
    return picked.ok ? buildTable(jsonToMatrix(picked.value).slice(0, 1), true).columns : null
  }, [value, path])
  const csv = useMemo(() => (result ? toCsv(result.columns, result.rows) : ''), [result])

  const run = async () => {
    setBusy(true)
    setError(null)
    try {
      setResult(await window.desktop.sql.runJson(text, path, sql))
    } catch (e) {
      setResult(null)
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  const exportCsv = () => {
    // BOM: Excel riconosce così gli accenti in UTF-8.
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'risultato.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }

  return (
    <div className="space-y-3">
      <label className="block space-y-1 text-slate-300 text-sm">
        <span>Percorso dell'elenco da interrogare (vuoto = tutto il JSON)</span>
        <input
          className={`${field} font-mono`}
          placeholder="es. data.items"
          value={path}
          onChange={(e) => setPath(e.target.value)}
        />
      </label>
      <p className="text-slate-500 text-xs">
        {columns
          ? `Tabella «${JSON_TABLE}», colonne: ${columns.map((c) => c.name).join(', ') || '(nessuna)'}. Gli oggetti annidati diventano colonne con _ (indirizzo.citta → indirizzo_citta), gli array restano testo JSON.`
          : 'Il percorso non esiste nel JSON.'}
      </p>
      <textarea
        className={`${field} font-mono`}
        rows={4}
        aria-label="Query SQL"
        value={sql}
        onChange={(e) => setSql(e.target.value)}
        spellCheck={false}
      />
      <button type="button" className={btnPrimary} disabled={busy || !sql.trim()} onClick={() => void run()}>
        <Play size={14} /> {busy ? 'Eseguo…' : 'Esegui'}
      </button>
      {error && <p className="border border-red-800 bg-red-950/40 p-2 text-red-300 text-sm">{error}</p>}
      {result && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-400 text-sm">
              {result.rowCount} righe{result.truncated ? ' (troncate)' : ''} · {result.durationMs} ms
            </span>
            <button
              type="button"
              className={btnSecondary}
              onClick={() =>
                void navigator.clipboard.writeText(csv).then(() => toast('success', 'CSV copiato.'))
              }
            >
              <Copy size={14} /> Copia CSV
            </button>
            <button type="button" className={btnSecondary} onClick={exportCsv}>
              <Download size={14} /> Esporta CSV
            </button>
          </div>
          <div className="max-h-80 overflow-auto border border-slate-800">
            <ResultTable columns={result.columns} rows={result.rows} />
          </div>
          <textarea
            className={`${field} font-mono text-xs`}
            rows={6}
            readOnly
            aria-label="Risultato in CSV"
            value={csv}
          />
        </div>
      )}
    </div>
  )
}
