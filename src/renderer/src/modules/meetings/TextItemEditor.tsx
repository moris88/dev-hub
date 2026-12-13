import { useState } from 'react'
import { btnPrimary, btnSecondary, field } from '../../components/ui'

/** Testo di una voce scritta a mano (azione o avviso): si legge, si modifica in un'area di testo o si elimina. */
export function TextItemEditor({
  text,
  onSave,
  onDelete,
}: {
  text: string
  /** Restituisce true se il salvataggio è andato a buon fine: solo allora si chiude la modifica. */
  onSave: (text: string) => Promise<boolean>
  onDelete: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(text)
  const [busy, setBusy] = useState(false)

  if (!editing) {
    return (
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="min-w-0 flex-1 whitespace-pre-wrap text-sm">{text}</p>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            className={btnSecondary}
            onClick={() => {
              setDraft(text)
              setEditing(true)
            }}
          >
            Modifica
          </button>
          <button type="button" className={btnSecondary} onClick={onDelete}>
            Elimina
          </button>
        </div>
      </div>
    )
  }

  const save = async () => {
    setBusy(true)
    const ok = await onSave(draft.trim())
    setBusy(false)
    if (ok) setEditing(false)
  }

  return (
    <div className="space-y-2">
      <textarea
        className={field}
        rows={4}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        aria-label="Testo"
      />
      <div className="flex justify-end gap-2">
        <button type="button" className={btnSecondary} onClick={() => setEditing(false)}>
          Annulla
        </button>
        <button
          type="button"
          className={btnPrimary}
          disabled={busy || !draft.trim()}
          onClick={() => void save()}
        >
          Salva
        </button>
      </div>
    </div>
  )
}
