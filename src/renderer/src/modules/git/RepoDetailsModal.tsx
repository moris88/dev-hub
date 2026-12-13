import { type GitRepo, MAX_DESCRIPTION, MAX_TAG_LENGTH, MAX_TAGS, normalizeTags } from '@shared/git'
import { X } from 'lucide-react'
import { useState } from 'react'
import { btnPrimary, btnSecondary, field, Label, Modal } from '../../components/ui'

/** Descrizione e tag di una repo, per ritrovarla nell'elenco. `known` = tag già usati, suggeriti mentre scrivi. */
export function RepoDetailsModal({
  repo,
  known,
  projects,
  onClose,
  onSave,
}: {
  repo: GitRepo
  known: string[]
  projects: { id: string; name: string }[]
  onClose: () => void
  onSave: (description: string, tags: string[], projectId: string | null) => void | Promise<void>
}) {
  const [description, setDescription] = useState(repo.description)
  const [projectId, setProjectId] = useState(repo.projectId ?? '')
  const [tags, setTags] = useState(repo.tags)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)

  const addDraft = () => {
    if (!draft.trim()) return
    setTags(normalizeTags([...tags, ...draft.split(',')]))
    setDraft('')
  }
  const save = async () => {
    setBusy(true)
    try {
      await onSave(description, normalizeTags([...tags, ...draft.split(',')]), projectId || null)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={`Dettagli di ${repo.name}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btnSecondary} onClick={onClose}>
            Annulla
          </button>
          <button type="button" className={btnPrimary} disabled={busy} onClick={() => void save()}>
            Salva
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Label text="Progetto collegato">
          <select
            className={field}
            aria-label="Progetto collegato"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
          >
            <option value="">Nessun progetto</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Label>
        <Label text="Descrizione">
          <textarea
            className={`${field} min-h-20`}
            maxLength={MAX_DESCRIPTION}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="A cosa serve, per quale cliente…"
          />
        </Label>
        <Label text={`Tag (massimo ${MAX_TAGS})`}>
          <ul className="mb-2 flex flex-wrap gap-1" aria-label="Tag della repo">
            {tags.map((t) => (
              <li
                key={t}
                className="flex items-center gap-1 border border-slate-700 px-1.5 py-0.5 text-slate-200 text-xs"
              >
                {t}
                <button
                  type="button"
                  aria-label={`Togli il tag ${t}`}
                  className="text-slate-500 hover:text-red-300"
                  onClick={() => setTags(tags.filter((x) => x !== t))}
                >
                  <X size={12} />
                </button>
              </li>
            ))}
          </ul>
          <input
            className={field}
            aria-label="Nuovo tag"
            list="repo-known-tags"
            maxLength={MAX_TAG_LENGTH}
            value={draft}
            disabled={tags.length >= MAX_TAGS}
            placeholder="Scrivi un tag e premi Invio"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                addDraft()
              }
            }}
            onBlur={addDraft}
          />
          <datalist id="repo-known-tags">
            {known
              .filter((k) => !tags.some((t) => t.toLowerCase() === k.toLowerCase()))
              .map((k) => (
                <option key={k} value={k} />
              ))}
          </datalist>
        </Label>
      </div>
    </Modal>
  )
}
