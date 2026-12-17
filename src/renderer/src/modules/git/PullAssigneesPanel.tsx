import type { GithubPull } from '@shared/github'
import { ArrowLeft, UserPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { btnPrimary, btnSecondary, useToast } from '../../components/ui'
import { AssigneePicker } from './AssigneePicker'
import { cleanError } from './HistoryTab'

/** Schermata dedicata per cambiare gli assegnatari di una PR già aperta. */
export function PullAssigneesPanel({
  repoId,
  pull,
  onBack,
  onSaved,
}: {
  repoId: string
  pull: GithubPull
  onBack: () => void
  onSaved: () => void
}) {
  const toast = useToast()
  const [options, setOptions] = useState<string[]>([])
  const [picked, setPicked] = useState<string[]>(pull.assignees)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    window.desktop.git.github
      .meta(repoId)
      .then((m) => {
        // gli assegnatari attuali restano nell'elenco anche se non sono più collaboratori
        if (live) setOptions([...new Set([...m.assignees, ...pull.assignees])])
      })
      .catch((e) => live && setError(cleanError(e)))
      .finally(() => live && setLoading(false))
    return () => {
      live = false
    }
  }, [repoId, pull.assignees])

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      await window.desktop.git.github.pulls.setAssignees(repoId, pull.number, picked)
      toast('success', `Assegnatari della PR #${pull.number} aggiornati.`)
      onSaved()
    } catch (e) {
      setError(cleanError(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-label="Assegnatari della pull request" className="space-y-4 text-sm">
      <button type="button" className={btnSecondary} onClick={onBack}>
        <ArrowLeft size={14} /> Torna alle pull request
      </button>
      <p className="text-slate-300">
        Assegnatari di #{pull.number}: {pull.title}
      </p>
      {loading ? (
        <p className="text-slate-500">Carico i collaboratori…</p>
      ) : (
        <AssigneePicker options={options} picked={picked} onChange={setPicked} />
      )}
      {error && (
        <p role="alert" className="border border-red-400/50 bg-red-950/30 px-3 py-2 text-red-200">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" className={btnSecondary} onClick={onBack}>
          Annulla
        </button>
        <button type="button" className={btnPrimary} disabled={loading || saving} onClick={() => void save()}>
          <UserPlus size={14} /> {saving ? 'Salvo…' : 'Salva assegnatari'}
        </button>
      </div>
    </section>
  )
}
