import type { GitRepo } from '@shared/git'
import { useEffect, useState } from 'react'
import { btnPrimary, btnSecondary, Modal, useToast } from '../../components/ui'

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** Sceglie i rami su cui il push diretto da Dev Hub è vietato: il lavoro passa da una pull request. */
export function PushBlockModal({
  repo,
  onClose,
  onSaved,
}: {
  repo: GitRepo
  onClose: () => void
  onSaved: () => void
}) {
  const toast = useToast()
  const [branches, setBranches] = useState<string[] | null>(null)
  const [blocked, setBlocked] = useState<string[]>(repo.pushBlockedBranches)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let live = true
    window.desktop.git.branch
      .list(repo.id)
      .then((list) => live && setBranches(list.filter((b) => !b.remote).map((b) => b.name)))
      .catch(() => live && setBranches([]))
    return () => {
      live = false
    }
  }, [repo.id])

  // Anche i rami bloccati che non esistono più restano visibili, così si possono togliere.
  const names = [...new Set([...(branches ?? []), ...blocked])]

  const toggle = (name: string, on: boolean) =>
    setBlocked((list) => (on ? [...list, name] : list.filter((x) => x !== name)))

  const save = async () => {
    setSaving(true)
    try {
      await window.desktop.git.repos.update({ ...repo, pushBlockedBranches: blocked })
      toast('success', 'Rami con push bloccato salvati.')
      onSaved()
      onClose()
    } catch (e) {
      toast('error', errorText(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title={`Push bloccati di ${repo.name}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btnSecondary} onClick={onClose}>
            Annulla
          </button>
          <button
            type="button"
            className={btnPrimary}
            disabled={saving || branches === null}
            onClick={() => void save()}
          >
            Salva
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-slate-400 text-sm">
          Da Dev Hub non si può fare il push dei rami selezionati: le modifiche passano da una pull request.
          Il controllo vale per il push da Dev Hub, non per il terminale.
        </p>
        {branches === null ? (
          <p className="text-slate-500 text-sm">Carico i rami…</p>
        ) : names.length === 0 ? (
          <p className="text-slate-500 text-sm">Nessun ramo locale.</p>
        ) : (
          <ul className="space-y-1">
            {names.map((name) => (
              <li key={name}>
                <label className="flex items-center gap-2 font-mono text-slate-200 text-sm">
                  <input
                    type="checkbox"
                    checked={blocked.includes(name)}
                    onChange={(e) => toggle(name, e.target.checked)}
                  />
                  {name}
                  {!branches?.includes(name) && (
                    <span className="text-slate-500 text-xs">(non più presente)</span>
                  )}
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  )
}
