import { formatBytes } from '@shared/api'
import { type CustomInclude, DEFAULT_EXCLUDED, DEV_FILTERS, type FolderEntry } from '@shared/archive'
import {
  Archive,
  ChevronDown,
  ChevronRight,
  Copy,
  FileArchive,
  FileText,
  Folder,
  FolderInput,
  FolderOpen,
  PackageOpen,
} from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { btnPrimary, btnSecondary, field, Modal, PageHeader, Tabs, useToast } from '../../components/ui'
import { useArchive } from '../../store/archive'
import { CustomIncludes, loadCustomIncludes, saveCustomIncludes } from './CustomIncludes'

type Mode = 'compress' | 'extract'

interface Step {
  title: string
  description: string
}

const COMPRESS_STEPS: Step[] = [
  {
    title: 'Generazione password',
    description:
      'Genera una password casuale di 14 caratteri (lettere, numeri e simboli) che non viene salvata da nessuna parte.',
  },
  {
    title: 'Scansione dei file',
    description:
      'Percorre gli elementi selezionati applicando le opzioni per sviluppatori ed escludendo sempre gli altri file .zip.',
  },
  {
    title: 'Compressione e cifratura',
    description: 'Comprime ogni file al livello massimo e lo cifra con la password generata.',
  },
  {
    title: 'Salvataggio',
    description: 'Scrive l’archivio nel percorso scelto e mostra la password una sola volta.',
  },
]

const EXTRACT_STEPS: Step[] = [
  {
    title: 'Lettura dell’archivio',
    description: 'Apre il file ZIP selezionato e ne legge l’elenco dei file.',
  },
  {
    title: 'Creazione cartella',
    description:
      'Crea nella destinazione una nuova cartella extracted_<nome>_<timestamp>, così nessun file esistente viene sovrascritto.',
  },
  {
    title: 'Decifratura ed estrazione',
    description:
      'Decifra ogni file con la password inserita e lo scrive su disco mantenendo la struttura delle cartelle. Se la password è errata, la cartella creata viene eliminata.',
  },
]

/** Fase in corso dalla percentuale di avanzamento (compressione). */
const compressStep = (busy: boolean, progress: number): number | null =>
  !busy ? null : progress <= 0 ? 1 : progress >= 100 ? 3 : 2

function Steps({ title, steps, active }: { title: string; steps: Step[]; active: number | null }) {
  return (
    <section aria-label={title} className="border border-slate-800 bg-slate-900/60 p-4">
      <h3 className="mb-3 font-semibold text-slate-300 text-sm">{title}</h3>
      <ol className="space-y-2">
        {steps.map((s, i) => {
          const isActive = active === i
          const isDone = active !== null && i < active
          return (
            <li key={s.title} className="flex gap-3 text-sm">
              <span
                aria-hidden="true"
                className={`flex h-6 w-6 shrink-0 items-center justify-center font-semibold text-xs ${
                  isActive
                    ? 'animate-pulse bg-emerald-400 text-on-accent'
                    : isDone
                      ? 'bg-emerald-800 text-white'
                      : 'bg-slate-800 text-slate-400'
                }`}
              >
                {isDone ? '✓' : i + 1}
              </span>
              <div>
                <p
                  className={isActive ? 'font-medium text-emerald-300' : 'text-slate-200'}
                  aria-current={isActive ? 'step' : undefined}
                >
                  {s.title}
                </p>
                <p className="text-slate-500">{s.description}</p>
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function PathPicker({
  label,
  value,
  buttonLabel,
  onPick,
  icon,
}: {
  label: string
  value: string | null
  buttonLabel: string
  onPick: () => void
  icon: ReactNode
}) {
  return (
    <div>
      <span className="font-medium text-slate-300 text-sm">{label}</span>
      <div className="mt-1.5 flex gap-2">
        <div
          aria-label={label}
          role="note"
          className="min-w-0 flex-1 truncate border border-slate-800 bg-slate-900 px-3 py-2 text-slate-300 text-sm"
        >
          {value ?? <span className="text-slate-500">Nessuna selezione</span>}
        </div>
        <button type="button" className={btnSecondary} onClick={onPick}>
          {icon} {buttonLabel}
        </button>
      </div>
    </div>
  )
}

function ProgressBar({ value }: { value: number }) {
  return (
    <div
      role="progressbar"
      aria-label="Avanzamento"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-2 overflow-hidden bg-slate-800"
    >
      <div className="h-full bg-emerald-400 transition-all" style={{ width: `${value}%` }} />
    </div>
  )
}

/** Mostra la password una volta sola: non si chiude finché non confermi di averla salvata. */
function PasswordModal({
  password,
  details,
  onClose,
}: {
  password: string
  details: string
  onClose: () => void
}) {
  const toast = useToast()
  const [confirmed, setConfirmed] = useState(false)
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(password)
      setCopied(true)
    } catch {
      toast('error', 'Copia non riuscita: seleziona la password e copiala a mano.')
    }
  }
  return (
    <Modal
      title="Backup completato"
      onClose={() => confirmed && onClose()}
      footer={
        <button type="button" className={btnPrimary} disabled={!confirmed} onClick={onClose}>
          Chiudi
        </button>
      }
    >
      <div className="space-y-4">
        <p className="break-all text-slate-400 text-xs">{details}</p>
        <p className="border border-amber-700 bg-amber-950/30 p-3 text-amber-200 text-sm">
          Questa password viene mostrata <strong>una sola volta</strong> e non viene salvata da nessuna parte.
          Senza di essa non potrai più aprire il backup: conservala in un luogo sicuro.
        </p>
        <div className="flex items-center gap-2">
          <code className="min-w-0 flex-1 select-all break-all bg-slate-950 px-4 py-3 font-mono text-lg tracking-wider">
            {password}
          </code>
          <button type="button" className={btnSecondary} onClick={() => void copy()}>
            <Copy size={14} /> {copied ? 'Copiata!' : 'Copia'}
          </button>
        </div>
        <label className="flex items-center gap-2 text-slate-300 text-sm">
          <input
            type="checkbox"
            className="accent-emerald-600"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
          />
          Ho salvato la password
        </label>
      </div>
    </Modal>
  )
}

function DevFilters({
  excluded,
  onToggle,
  children,
}: {
  excluded: Set<string>
  onToggle: (id: string) => void
  children?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const included = DEV_FILTERS.length - excluded.size
  return (
    <section aria-label="Opzioni per sviluppatori" className="border border-slate-800 bg-slate-900">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-4 py-3 text-sm"
      >
        <span className="flex items-center gap-1.5 font-medium text-slate-300">
          {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />} Opzioni per sviluppatori
        </span>
        <span className="text-slate-500">
          {included}/{DEV_FILTERS.length} incluse
        </span>
      </button>
      {open && (
        <ul className="grid gap-1 border-slate-800 border-t p-2 sm:grid-cols-2">
          {DEV_FILTERS.map((f) => (
            <li key={f.id}>
              <label className="flex cursor-pointer items-start gap-3 px-3 py-2 hover:bg-slate-800">
                <input
                  type="checkbox"
                  className="mt-1 accent-emerald-600"
                  checked={!excluded.has(f.id)}
                  onChange={() => onToggle(f.id)}
                />
                <span>
                  <span className="block text-slate-200 text-sm">{f.label}</span>
                  <span className="block text-slate-500 text-xs">{f.description}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {open && children}
    </section>
  )
}

const cleanError = (e: unknown): string =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

function CompressPanel() {
  const toast = useToast()
  const { job, compress } = useArchive()
  const busy = job?.busy === true && job.kind === 'compress'
  const [sourceDir, setSourceDir] = useState<string | null>(null)
  const [entries, setEntries] = useState<FolderEntry[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [excluded, setExcluded] = useState<Set<string>>(() => new Set(DEFAULT_EXCLUDED))
  const [custom, setCustom] = useState<CustomInclude[]>(loadCustomIncludes)
  const changeCustom = (next: CustomInclude[]) => {
    setCustom(next)
    saveCustomIncludes(next)
  }

  const flip = (set: Set<string>, id: string): Set<string> => {
    const next = new Set(set)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  }

  const chooseFolder = async () => {
    const dir = await window.desktop.archive.pickFolder('Cartella da archiviare')
    if (!dir) return
    try {
      setEntries(await window.desktop.archive.listFolder(dir))
      setSourceDir(dir)
      setSelected(new Set())
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  const allSelected = entries.length > 0 && selected.size === entries.length

  const start = async () => {
    if (!sourceDir || busy) return
    const today = new Date().toISOString().slice(0, 10)
    const outputPath = await window.desktop.archive.pickSaveZip(`backup_${today}.zip`, sourceDir)
    if (!outputPath) return
    void compress({
      sourceDir,
      items: [...selected],
      outputPath,
      excludedFilters: [...excluded],
      customInclude: custom.filter((c) => c.enabled).map((c) => c.pattern),
    })
  }

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="min-w-0 space-y-5">
        <fieldset disabled={busy} className="space-y-5 disabled:opacity-60">
          <PathPicker
            label="Cartella da archiviare"
            value={sourceDir}
            buttonLabel="Seleziona cartella"
            icon={<FolderOpen size={14} />}
            onPick={() => void chooseFolder()}
          />
          {sourceDir && (
            <section aria-label="Elementi da archiviare" className="border border-slate-800 bg-slate-900">
              <div className="flex items-center justify-between border-slate-800 border-b px-4 py-2 text-sm">
                <span className="text-slate-400" role="status">
                  {selected.size} di {entries.length} selezionati
                </span>
                <button
                  type="button"
                  className="text-emerald-400 hover:underline"
                  onClick={() => setSelected(allSelected ? new Set() : new Set(entries.map((e) => e.name)))}
                >
                  {allSelected ? 'Deseleziona tutto' : 'Seleziona tutto'}
                </button>
              </div>
              <ul className="max-h-80 overflow-auto p-2">
                {entries.map((e) => (
                  <li key={e.name}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-1.5 hover:bg-slate-800">
                      <input
                        type="checkbox"
                        className="accent-emerald-600"
                        checked={selected.has(e.name)}
                        onChange={() => setSelected((s) => flip(s, e.name))}
                      />
                      {e.isDirectory ? (
                        <Folder size={15} className="text-slate-400" />
                      ) : (
                        <FileText size={15} className="text-slate-400" />
                      )}
                      <span className="truncate text-sm">{e.name}</span>
                    </label>
                  </li>
                ))}
                {entries.length === 0 && (
                  <li className="px-3 py-2 text-slate-500 text-sm">Nessun elemento disponibile.</li>
                )}
              </ul>
            </section>
          )}
          <DevFilters excluded={excluded} onToggle={(id) => setExcluded((s) => flip(s, id))}>
            <CustomIncludes sourceDir={sourceDir} value={custom} onChange={changeCustom} />
          </DevFilters>
          <button
            type="button"
            className={btnPrimary}
            disabled={selected.size === 0 || busy}
            onClick={() => void start()}
          >
            <Archive size={14} /> {busy ? `Compressione… ${Math.round(job?.progress ?? 0)}%` : 'Crea backup'}
          </button>
        </fieldset>
        {busy && <ProgressBar value={job?.progress ?? 0} />}
        {job?.kind === 'compress' && job.error && (
          <p role="alert" className="border-red-500 border-l-2 bg-red-950/30 px-3 py-2 text-red-200 text-sm">
            {job.error}
          </p>
        )}
      </div>
      <Steps
        title="Cosa succede durante la compressione"
        steps={COMPRESS_STEPS}
        active={compressStep(busy, job?.progress ?? 0)}
      />
    </div>
  )
}

function ExtractPanel() {
  const { job, extract } = useArchive()
  const busy = job?.busy === true && job.kind === 'extract'
  const [zipPath, setZipPath] = useState<string | null>(null)
  const [destination, setDestination] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const canExtract = !!zipPath && !!destination && password.length > 0 && !busy

  const start = () => {
    if (!canExtract || !zipPath || !destination) return
    void extract({ zipPath, destinationDir: destination, password }).then(() => setPassword(''))
  }

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="min-w-0 space-y-5">
        <fieldset disabled={busy} className="space-y-5 disabled:opacity-60">
          <PathPicker
            label="Archivio ZIP"
            value={zipPath}
            buttonLabel="Scegli ZIP"
            icon={<FolderInput size={14} />}
            onPick={() => void window.desktop.archive.pickZip().then((p) => p && setZipPath(p))}
          />
          <PathPicker
            label="Cartella di destinazione"
            value={destination}
            buttonLabel="Scegli cartella"
            icon={<FolderOpen size={14} />}
            onPick={() =>
              void window.desktop.archive
                .pickFolder('Cartella di destinazione')
                .then((p) => p && setDestination(p))
            }
          />
          <div>
            <label htmlFor="zip-password" className="font-medium text-slate-300 text-sm">
              Password
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="zip-password"
                type={show ? 'text' : 'password'}
                autoComplete="off"
                className={`${field} flex-1 font-mono`}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && start()}
              />
              <button type="button" className={btnSecondary} onClick={() => setShow((v) => !v)}>
                {show ? 'Nascondi' : 'Mostra'}
              </button>
            </div>
          </div>
          <button type="button" className={btnPrimary} disabled={!canExtract} onClick={start}>
            {busy ? 'Estrazione in corso…' : 'Decomprimi'}
          </button>
        </fieldset>
        {busy && <ProgressBar value={job?.progress ?? 0} />}
        {job?.kind === 'extract' && job.error && (
          <p role="alert" className="border-red-500 border-l-2 bg-red-950/30 px-3 py-2 text-red-200 text-sm">
            {job.error}
          </p>
        )}
        {job?.kind === 'extract' && job.extracted && (
          <p
            role="status"
            className="break-all border-emerald-500 border-l-2 bg-emerald-950/30 px-3 py-2 text-emerald-200 text-sm"
          >
            Estrazione completata ({job.extracted.fileCount} file) in: {job.extracted.extractedTo}
          </p>
        )}
      </div>
      <Steps title="Cosa succede durante la decompressione" steps={EXTRACT_STEPS} active={busy ? 2 : null} />
    </div>
  )
}

/** Sezione Backup: crea ZIP protetti da password (password casuale mostrata una sola volta) ed estraili. */
export function BackupView() {
  const { job, dismiss } = useArchive()
  const [mode, setMode] = useState<Mode>('compress')
  const result = job?.kind === 'compress' ? job.compressed : null

  return (
    <div className="h-full overflow-y-auto px-6 py-5">
      <div className="space-y-4">
        <PageHeader
          title="Backup"
          text="Crea archivi ZIP protetti da password dalle tue cartelle di progetto, oppure estraili. La password viene generata a caso e non è salvata da nessuna parte."
        />
        <Tabs<Mode>
          inline
          label="Operazione"
          value={mode}
          onChange={setMode}
          tabs={[
            { id: 'compress', icon: FileArchive, label: 'Comprimi' },
            { id: 'extract', icon: PackageOpen, label: 'Estrai' },
          ]}
        />
        {mode === 'compress' ? <CompressPanel /> : <ExtractPanel />}
        {result && (
          <PasswordModal
            password={result.password}
            details={`${result.outputPath} · ${result.fileCount} file · ${formatBytes(result.sizeBytes)}`}
            onClose={dismiss}
          />
        )}
      </div>
    </div>
  )
}
