import { newSqlConnection } from '@shared/factories'
import { connectionLabel, ENGINES, type SqlConnection, type SqlCsvFile, type SqlEngine } from '@shared/sql'
import { FileSpreadsheet, FolderOpen, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import {
  btnPrimary,
  btnSecondary,
  Confirm,
  field,
  fieldFixed,
  iconBtnDanger,
  Label,
  Modal,
  useToast,
} from '../../components/ui'

const cleanError = (e: unknown): string =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

const DELIMITERS = [
  { id: '', label: 'Automatico' },
  { id: ',', label: 'Virgola ,' },
  { id: ';', label: 'Punto e virgola ;' },
  { id: '\t', label: 'Tabulazione' },
  { id: '|', label: 'Barra |' },
]

function CsvRow({
  file,
  onSave,
  onRemove,
}: {
  file: SqlCsvFile
  onSave: (f: SqlCsvFile) => Promise<void>
  onRemove: () => void
}) {
  const [table, setTable] = useState(file.table)
  return (
    <li className="space-y-2 border border-slate-800 p-3">
      <div className="flex items-center gap-2">
        <FileSpreadsheet size={14} className="shrink-0 text-slate-400" />
        <span className="min-w-0 flex-1 truncate text-slate-400 text-xs" title={file.path}>
          {file.path}
        </span>
        <button
          type="button"
          aria-label={`Rimuovi ${file.table}`}
          title="Rimuovi dall'elenco"
          className={iconBtnDanger}
          onClick={onRemove}
        >
          <Trash2 size={14} />
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Label text="Nome tabella" className="w-44">
          <input
            aria-label={`Nome tabella di ${file.path}`}
            className={`${fieldFixed} w-full font-mono`}
            value={table}
            onChange={(e) => setTable(e.target.value)}
            onBlur={() => table !== file.table && void onSave({ ...file, table })}
          />
        </Label>
        <Label text="Separatore" className="w-44">
          <select
            aria-label={`Separatore di ${file.table}`}
            className={`${fieldFixed} w-full`}
            value={file.delimiter}
            onChange={(e) => void onSave({ ...file, delimiter: e.target.value })}
          >
            {DELIMITERS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>
        </Label>
        <label className="mt-4 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="accent-emerald-600"
            checked={file.header}
            onChange={(e) => void onSave({ ...file, header: e.target.checked })}
          />
          La prima riga contiene i nomi
        </label>
      </div>
    </li>
  )
}

function ConnectionForm({
  initial,
  onSaved,
  onCancel,
}: {
  initial: SqlConnection
  onSaved: (c: SqlConnection) => void
  onCancel: () => void
}) {
  const toast = useToast()
  const [c, setC] = useState(initial)
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<SqlConnection>) => setC((x) => ({ ...x, ...patch }))
  const sqlite = c.engine === 'sqlite'

  const changeEngine = (engine: SqlEngine) =>
    set({ engine, port: ENGINES.find((e) => e.id === engine)?.port ?? 0 })

  const pickFile = async () => {
    const path = await window.desktop.sql.pickDbFile()
    if (path) set({ file: path })
  }
  const test = async () => {
    setBusy(true)
    try {
      await window.desktop.sql.test(c)
      toast('success', 'Connessione riuscita.')
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }
  const save = async () => {
    setBusy(true)
    try {
      onSaved(await window.desktop.sql.connections.save({ ...c, updatedAt: new Date().toISOString() }))
    } catch {
      toast('error', 'Salvataggio non riuscito.')
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3 border border-emerald-800 p-3" role="group" aria-label="Connessione">
      <div className="grid gap-3 sm:grid-cols-2">
        <Label text="Tipo">
          <select
            aria-label="Tipo di database"
            className={field}
            value={c.engine}
            onChange={(e) => changeEngine(e.target.value as SqlEngine)}
          >
            {ENGINES.map((e) => (
              <option key={e.id} value={e.id}>
                {e.label}
              </option>
            ))}
          </select>
        </Label>
        <Label text="Nome (facoltativo)">
          <input
            aria-label="Nome connessione"
            className={field}
            value={c.name}
            onChange={(e) => set({ name: e.target.value })}
          />
        </Label>
      </div>
      {sqlite ? (
        <Label text="File del database">
          <div className="flex gap-2">
            <input
              aria-label="File SQLite"
              className={`${field} min-w-0 flex-1 font-mono`}
              value={c.file}
              onChange={(e) => set({ file: e.target.value })}
            />
            <button type="button" className={btnSecondary} onClick={() => void pickFile()}>
              <FolderOpen size={14} /> Scegli
            </button>
          </div>
        </Label>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-[1fr_7rem]">
            <Label text="Server">
              <input
                aria-label="Server"
                className={field}
                value={c.host}
                onChange={(e) => set({ host: e.target.value })}
              />
            </Label>
            <Label text="Porta">
              <input
                aria-label="Porta"
                type="number"
                className={field}
                value={c.port || ''}
                onChange={(e) => set({ port: Number(e.target.value) || 0 })}
              />
            </Label>
          </div>
          <Label text="Database">
            <input
              aria-label="Database"
              className={field}
              value={c.database}
              onChange={(e) => set({ database: e.target.value })}
            />
          </Label>
          <div className="grid gap-3 sm:grid-cols-2">
            <Label text="Utente">
              <input
                aria-label="Utente"
                className={field}
                value={c.user}
                onChange={(e) => set({ user: e.target.value })}
              />
            </Label>
            <Label text="Password">
              <input
                aria-label="Password"
                type="password"
                className={field}
                value={c.password}
                onChange={(e) => set({ password: e.target.value })}
              />
            </Label>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="accent-emerald-600"
              checked={c.ssl}
              onChange={(e) => set({ ssl: e.target.checked })}
            />
            Connessione cifrata (SSL/TLS, con verifica del certificato)
          </label>
          <p className="text-slate-500 text-xs">
            La password è salvata in chiaro nella cartella dei dati (e nel backup). Usa un utente con i soli
            permessi che servono.
          </p>
        </>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" className={btnSecondary} onClick={onCancel}>
          Annulla
        </button>
        <button type="button" className={btnSecondary} disabled={busy} onClick={() => void test()}>
          Prova connessione
        </button>
        <button type="button" className={btnPrimary} disabled={busy} onClick={() => void save()}>
          Salva
        </button>
      </div>
    </div>
  )
}

/** Gestione delle sorgenti dati: file CSV caricati e connessioni ai database. */
export function SourcesModal({
  csv,
  connections,
  onCsvChange,
  onConnectionsChange,
  onClose,
}: {
  csv: SqlCsvFile[]
  connections: SqlConnection[]
  onCsvChange: (files: SqlCsvFile[]) => void
  onConnectionsChange: (list: SqlConnection[]) => void
  onClose: () => void
}) {
  const toast = useToast()
  const [editing, setEditing] = useState<SqlConnection | null>(null)
  const [removing, setRemoving] = useState<SqlConnection | null>(null)

  const addCsv = async () => {
    try {
      const added = await window.desktop.sql.csv.add()
      if (added.length) onCsvChange([...csv, ...added])
    } catch (e) {
      toast('error', cleanError(e))
    }
  }
  const saveCsv = async (f: SqlCsvFile) => {
    try {
      const saved = await window.desktop.sql.csv.save(f)
      onCsvChange(csv.map((x) => (x.id === saved.id ? saved : x)))
    } catch (e) {
      toast('error', cleanError(e))
    }
  }
  const removeCsv = async (f: SqlCsvFile) => {
    await window.desktop.sql.csv.remove(f.id)
    onCsvChange(csv.filter((x) => x.id !== f.id))
  }
  const connSaved = (c: SqlConnection) => {
    onConnectionsChange(
      connections.some((x) => x.id === c.id)
        ? connections.map((x) => (x.id === c.id ? c : x))
        : [...connections, c],
    )
    setEditing(null)
  }
  const removeConnection = async (c: SqlConnection) => {
    await window.desktop.sql.connections.remove(c.id)
    onConnectionsChange(connections.filter((x) => x.id !== c.id))
    setRemoving(null)
  }

  return (
    <>
      <Modal
        title="Sorgenti dati"
        wide
        onClose={onClose}
        footer={
          <button type="button" className={btnPrimary} onClick={onClose}>
            Chiudi
          </button>
        }
      >
        <div className="space-y-6">
          <section className="space-y-3" aria-label="File CSV">
            <div className="flex items-center justify-between">
              <h3 className="font-medium">File CSV</h3>
              <button type="button" className={btnSecondary} onClick={() => void addCsv()}>
                <Plus size={14} /> Carica CSV
              </button>
            </div>
            <p className="text-slate-500 text-xs">
              Ogni file diventa una tabella della sorgente «CSV»: puoi interrogarli insieme (anche con JOIN).
              I file restano dove sono e vengono riletti se cambiano.
            </p>
            {csv.length === 0 ? (
              <p className="text-slate-500 text-sm">Nessun file caricato.</p>
            ) : (
              <ul className="space-y-2">
                {csv.map((f) => (
                  <CsvRow key={f.id} file={f} onSave={saveCsv} onRemove={() => void removeCsv(f)} />
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-3" aria-label="Database">
            <div className="flex items-center justify-between">
              <h3 className="font-medium">Database</h3>
              {!editing && (
                <button type="button" className={btnSecondary} onClick={() => setEditing(newSqlConnection())}>
                  <Plus size={14} /> Nuova connessione
                </button>
              )}
            </div>
            {editing && (
              <ConnectionForm
                key={editing.id}
                initial={editing}
                onSaved={connSaved}
                onCancel={() => setEditing(null)}
              />
            )}
            {connections.length === 0 && !editing && (
              <p className="text-slate-500 text-sm">Nessuna connessione.</p>
            )}
            <ul className="space-y-2">
              {connections.map((c) => (
                <li key={c.id} className="flex items-center gap-3 border border-slate-800 px-3 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{connectionLabel(c)}</span>
                    <span className="block truncate text-slate-500 text-xs">
                      {ENGINES.find((e) => e.id === c.engine)?.label}
                      {c.engine === 'sqlite' ? ` · ${c.file}` : ` · ${c.host}:${c.port}`}
                    </span>
                  </span>
                  <button type="button" className={btnSecondary} onClick={() => setEditing(c)}>
                    Modifica
                  </button>
                  <button
                    type="button"
                    aria-label={`Elimina ${connectionLabel(c)}`}
                    className={iconBtnDanger}
                    onClick={() => setRemoving(c)}
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </Modal>
      {removing && (
        <Confirm
          danger
          title="Elimina connessione"
          text={`Eliminare «${connectionLabel(removing)}»? Il database non viene toccato: si cancella solo la connessione salvata.`}
          confirmLabel="Elimina"
          onConfirm={() => void removeConnection(removing)}
          onClose={() => setRemoving(null)}
        />
      )}
    </>
  )
}
