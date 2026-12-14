import { validateCloneUrl } from '@shared/git'
import { useState } from 'react'
import { btnPrimary, btnSecondary, field, Modal, useToast } from '../../components/ui'
import { cleanError } from './HistoryTab'

/** Collega il remoto «origin» a una repo esistente. Non invia niente: il primo push resta una scelta separata. */
export function AddOriginModal({
  repoId,
  onClose,
  onDone,
}: {
  repoId: string
  onClose: () => void
  onDone: () => void | Promise<void>
}) {
  const toast = useToast()
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const problem = url.trim() ? validateCloneUrl(url.trim()) : null
  const ready = !busy && url.trim() !== '' && !problem

  const save = async () => {
    setBusy(true)
    setError('')
    try {
      await window.desktop.git.repos.addOrigin(repoId, url.trim())
      toast('success', 'Remoto «origin» collegato.')
      await onDone()
      onClose()
    } catch (e) {
      setError(cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title="Collega remoto «origin»"
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <button type="button" className={btnSecondary} disabled={busy} onClick={onClose}>
            Annulla
          </button>
          <button type="button" className={btnPrimary} disabled={!ready} onClick={() => void save()}>
            {busy ? 'Collegamento…' : 'Collega'}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <label className="block font-medium text-slate-300 text-sm">
          Indirizzo del remoto
          <input
            className={`${field} mt-1.5 font-mono`}
            placeholder="https://github.com/utente/progetto.git"
            spellCheck={false}
            disabled={busy}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </label>
        {problem && (
          <p role="alert" className="text-amber-200 text-xs">
            {problem}
          </p>
        )}
        <p className="text-slate-500 text-xs">
          L’indirizzo viene solo registrato: non si invia niente finché non fai il push.
        </p>
        {error && (
          <p role="alert" className="text-red-300 text-sm">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
