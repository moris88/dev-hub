import { type GitRepo, repoNameFromUrl, validateCloneUrl, validateFolderName } from '@shared/git'
import { FolderOpen } from 'lucide-react'
import { useState } from 'react'
import { btnPrimary, btnSecondary, field, Modal, useToast } from '../../components/ui'
import { useHookOutput } from './HookOutput'

const cleanError = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

/** Ultima riga di avanzamento di git (usa \r per aggiornare la stessa riga). */
const lastLine = (text = '') =>
  text
    .split(/[\r\n]+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .pop() ?? ''

/** Clona una repo da un indirizzo; la cartella parte da quella predefinita in Impostazioni → Git. */
export function CloneModal({
  defaultDir,
  initialUrl = '',
  onClose,
  onCloned,
}: {
  defaultDir: string
  /** Indirizzo già scelto (es. repo appena creata su GitHub). */
  initialUrl?: string
  onClose: () => void
  onCloned: (repo: GitRepo) => void | Promise<void>
}) {
  const toast = useToast()
  const { live, begin } = useHookOutput()
  const [url, setUrl] = useState(initialUrl)
  const [name, setName] = useState(() => repoNameFromUrl(initialUrl))
  const [nameTouched, setNameTouched] = useState(false)
  const [parentDir, setParentDir] = useState(defaultDir)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const urlError = url.trim() ? validateCloneUrl(url) : null
  const nameError = name ? validateFolderName(name) : null
  const ready = !busy && url.trim() !== '' && !urlError && name !== '' && !nameError && parentDir !== ''

  const changeUrl = (value: string) => {
    setUrl(value)
    if (!nameTouched) setName(repoNameFromUrl(value))
  }

  const pick = async () => {
    const dir = await window.desktop.archive.pickFolder('Cartella in cui clonare la repo')
    if (dir) setParentDir(dir)
  }

  const clone = async () => {
    setBusy(true)
    setError('')
    try {
      const repo = await window.desktop.git.repos.clone({ url: url.trim(), parentDir, name, runId: begin() })
      toast('success', `Repo «${repo.name}» clonata.`)
      await onCloned(repo)
      onClose()
    } catch (e) {
      setError(cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title="Clona una repo"
      wide
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <button type="button" className={btnSecondary} disabled={busy} onClick={onClose}>
            Annulla
          </button>
          <button type="button" className={btnPrimary} disabled={!ready} onClick={() => void clone()}>
            {busy ? 'Clonazione in corso…' : 'Clona'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <label className="block font-medium text-slate-300 text-sm">
          Indirizzo della repo
          <input
            className={`${field} mt-1.5 font-mono`}
            placeholder="https://github.com/utente/progetto.git"
            spellCheck={false}
            disabled={busy}
            value={url}
            onChange={(e) => changeUrl(e.target.value)}
          />
        </label>
        {urlError && (
          <p role="alert" className="text-amber-200 text-xs">
            {urlError}
          </p>
        )}
        <div>
          <span className="block font-medium text-slate-300 text-sm">Clona in</span>
          <div className="mt-1.5 flex gap-2">
            <input
              aria-label="Cartella di destinazione"
              readOnly
              className={`${field} flex-1 font-mono`}
              placeholder="Scegli una cartella…"
              value={parentDir}
            />
            <button type="button" className={btnSecondary} disabled={busy} onClick={() => void pick()}>
              <FolderOpen size={14} /> Scegli…
            </button>
          </div>
          {!defaultDir && (
            <p className="mt-1 text-slate-500 text-xs">
              Puoi impostare una cartella predefinita in Impostazioni → Git per non sceglierla ogni volta.
            </p>
          )}
        </div>
        <label className="block font-medium text-slate-300 text-sm">
          Nome della cartella
          <input
            className={`${field} mt-1.5 font-mono`}
            spellCheck={false}
            disabled={busy}
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setNameTouched(true)
            }}
          />
        </label>
        {nameError && (
          <p role="alert" className="text-amber-200 text-xs">
            {nameError}
          </p>
        )}
        {parentDir && name && !nameError && (
          <p className="truncate text-slate-500 text-xs" title={`${parentDir}/${name}`}>
            Verrà creata in:{' '}
            <span className="font-mono">{`${parentDir.replace(/[\\/]+$/, '')}/${name}`}</span>
          </p>
        )}
        {busy && (
          <p role="status" className="truncate font-mono text-sky-300 text-xs">
            {lastLine(live.clone) || 'Connessione…'}
          </p>
        )}
        {error && (
          <p role="alert" className="border border-red-500/40 bg-red-950/20 p-3 text-red-200 text-sm">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
