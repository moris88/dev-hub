import { useEffect, useRef, useState } from 'react'
import { field } from '../../components/ui'

/** Nome di una voce in rinomina: Invio conferma, Esc o l'uscita dal campo annullano. */
export function TreeRenameInput({
  initial,
  depthPad,
  onSubmit,
  onCancel,
}: {
  initial: string
  depthPad: string
  onSubmit: (name: string) => void
  onCancel: () => void
}) {
  const [value, setValue] = useState(initial)
  const ref = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.focus()
    // Il nome senza estensione è già selezionato, come in Esplora file.
    const dot = initial.lastIndexOf('.')
    el.setSelectionRange(0, dot > 0 ? dot : initial.length)
  }, [initial])

  return (
    <div style={{ paddingLeft: depthPad }} className="py-0.5 pr-2">
      <input
        ref={ref}
        aria-label="Nuovo nome"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onSubmit(value)
          if (e.key === 'Escape') onCancel()
        }}
        onBlur={onCancel}
        className={`${field} py-0.5 text-sm`}
      />
    </div>
  )
}
