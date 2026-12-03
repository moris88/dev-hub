import { useState } from 'react'
import { btnPrimary, btnSecondary, field, Modal } from '../../components/ui'

/** Chiede un nome (ramo, stash…) con il controllo in diretta. */
export function NameDialog({
  title,
  label,
  initial = '',
  confirmLabel,
  validate,
  children,
  onClose,
  onSubmit,
}: {
  title: string
  label: string
  initial?: string
  confirmLabel: string
  validate: (value: string) => string | null
  children?: (value: string) => React.ReactNode
  onClose: () => void
  onSubmit: (value: string) => void | Promise<void>
}) {
  const [value, setValue] = useState(initial)
  const [busy, setBusy] = useState(false)
  const problem = value ? validate(value) : null
  const ready = !busy && value.trim() !== '' && !problem
  const submit = async () => {
    setBusy(true)
    try {
      await onSubmit(value.trim())
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btnSecondary} onClick={onClose}>
            Annulla
          </button>
          <button type="button" className={btnPrimary} disabled={!ready} onClick={() => void submit()}>
            {confirmLabel}
          </button>
        </>
      }
    >
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (ready) void submit()
        }}
      >
        <label className="block font-medium text-slate-300 text-sm">
          {label}
          <input
            // biome-ignore lint/a11y/noAutofocus: la finestra serve solo a scrivere questo nome
            autoFocus
            className={`${field} mt-1.5 font-mono`}
            spellCheck={false}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
        {problem && (
          <p role="alert" className="text-amber-200 text-xs">
            {problem}
          </p>
        )}
        {children?.(value)}
      </form>
    </Modal>
  )
}
