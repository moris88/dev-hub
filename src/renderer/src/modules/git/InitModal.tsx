import { type GitRepo, validateFolderName, validateInitRequest } from '@shared/git'
import { FolderOpen } from 'lucide-react'
import { useEffect, useState } from 'react'
import { btnPrimary, btnSecondary, field, Modal, useToast } from '../../components/ui'
import { cleanError } from './HistoryTab'

/** Crea una cartella nuova con `git init` e le impostazioni iniziali (autore e origin valgono solo per questa repo). */
export function InitModal({
  defaultDir,
  onClose,
  onCreated,
}: {
  defaultDir: string
  onClose: () => void
  onCreated: (repo: GitRepo) => void | Promise<void>
}) {
  const toast = useToast()
  const [parentDir, setParentDir] = useState(defaultDir)
  const [name, setName] = useState('')
  const [branch, setBranch] = useState('main')
  const [userName, setUserName] = useState('')
  const [userEmail, setUserEmail] = useState('')
  const [remoteUrl, setRemoteUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // propone nome ed email globali di git, se ci sono
  useEffect(() => {
    let live = true
    window.desktop.git.repos
      .globalIdentity()
      .then((g) => {
        if (!live) return
        setUserName((v) => v || g.name)
        setUserEmail((v) => v || g.email)
      })
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [])

  const request = { parentDir, name, branch, userName, userEmail, remoteUrl }
  const problem = name || userName || userEmail || remoteUrl ? validateInitRequest(request) : null
  const nameProblem = name ? validateFolderName(name) : null
  const ready = !busy && name !== '' && parentDir !== '' && !validateInitRequest(request)

  const pick = async () => {
    const dir = await window.desktop.archive.pickFolder('Cartella in cui creare la repo')
    if (dir) setParentDir(dir)
  }

  const create = async () => {
    setBusy(true)
    setError('')
    try {
      const repo = await window.desktop.git.repos.init(request)
      toast('success', `Repo «${repo.name}» creata.`)
      await onCreated(repo)
      onClose()
    } catch (e) {
      setError(cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title="Nuova repo"
      wide
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <button type="button" className={btnSecondary} disabled={busy} onClick={onClose}>
            Annulla
          </button>
          <button type="button" className={btnPrimary} disabled={!ready} onClick={() => void create()}>
            {busy ? 'Creazione…' : 'Crea repo'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <span className="block font-medium text-slate-300 text-sm">Crea in</span>
          <div className="mt-1.5 flex gap-2">
            <input
              aria-label="Cartella madre"
              readOnly
              className={`${field} flex-1 font-mono`}
              placeholder="Scegli una cartella…"
              value={parentDir}
            />
            <button type="button" className={btnSecondary} disabled={busy} onClick={() => void pick()}>
              <FolderOpen size={14} /> Scegli…
            </button>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
          <label className="block font-medium text-slate-300 text-sm">
            Nome della cartella
            <input
              className={`${field} mt-1.5 font-mono`}
              spellCheck={false}
              disabled={busy}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="block font-medium text-slate-300 text-sm">
            Ramo iniziale
            <input
              className={`${field} mt-1.5 font-mono`}
              spellCheck={false}
              disabled={busy}
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
            />
          </label>
        </div>
        {nameProblem && (
          <p role="alert" className="text-amber-200 text-xs">
            {nameProblem}
          </p>
        )}
        <fieldset className="space-y-3 border border-slate-800 p-3">
          <legend className="px-1 text-slate-400 text-xs">Impostazioni della repo (facoltative)</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block font-medium text-slate-300 text-sm">
              Nome autore
              <input
                className={`${field} mt-1.5`}
                disabled={busy}
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
              />
            </label>
            <label className="block font-medium text-slate-300 text-sm">
              Email autore
              <input
                className={`${field} mt-1.5`}
                type="email"
                disabled={busy}
                value={userEmail}
                onChange={(e) => setUserEmail(e.target.value)}
              />
            </label>
          </div>
          <label className="block font-medium text-slate-300 text-sm">
            Remote «origin»
            <input
              className={`${field} mt-1.5 font-mono`}
              placeholder="https://github.com/utente/progetto.git"
              spellCheck={false}
              disabled={busy}
              value={remoteUrl}
              onChange={(e) => setRemoteUrl(e.target.value)}
            />
          </label>
          <p className="text-slate-500 text-xs">
            Nome ed email proposti sono quelli globali di git e si salvano solo in questa repo. L’indirizzo di
            origin viene solo registrato: non si collega né si invia niente finché non fai il push.
          </p>
        </fieldset>
        {problem && !nameProblem && (
          <p role="alert" className="text-amber-200 text-xs">
            {problem}
          </p>
        )}
        {error && (
          <p role="alert" className="text-red-300 text-sm">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
