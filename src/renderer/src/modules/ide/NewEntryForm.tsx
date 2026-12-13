import { Check, X } from 'lucide-react'
import { useState } from 'react'
import { btnPrimary, field, iconBtn } from '../../components/ui'

/** Riga per scegliere il nome di un file o di una cartella nuova: Invio conferma, Esc annulla. */
export function NewEntryForm({
  kind,
  target,
  busy,
  onSubmit,
  onCancel,
}: {
  kind: 'file' | 'dir'
  target: string
  busy: boolean
  onSubmit: (name: string) => void
  onCancel: () => void
}) {
  const [name, setName] = useState('')
  const label = kind === 'file' ? 'File' : 'Cartella'

  return (
    <form
      className="flex items-center gap-1 border-slate-800 border-b px-2 py-1.5"
      onSubmit={(e) => {
        e.preventDefault()
        if (name.trim() && !busy) onSubmit(name)
      }}
    >
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && onCancel()}
        aria-label={`Nome del nuovo ${kind === 'file' ? 'file' : 'cartella'} in ${target || 'radice'}`}
        placeholder={`${label} in ${target || 'radice'}`}
        className={`${field} min-w-0 flex-1 py-1 text-xs`}
      />
      <button
        type="submit"
        className={`${btnPrimary} px-2 py-1`}
        disabled={busy || !name.trim()}
        aria-label="Crea"
      >
        <Check size={14} />
      </button>
      <button type="button" className={iconBtn} aria-label="Annulla" onClick={onCancel}>
        <X size={14} />
      </button>
    </form>
  )
}
