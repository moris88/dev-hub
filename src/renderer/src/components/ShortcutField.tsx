import { checkShortcut, shortcutFromEvent, shortcutLabel } from '@shared/shortcuts'
import { useEffect, useState } from 'react'

interface ShortcutFieldProps {
  /** Nome accessibile del campo, es. «Scorciatoia per la ricerca». */
  label: string
  /** Accelerator attuale, es. «CommandOrControl+K». */
  value: string
  onChange: (accelerator: string) => void
}

/** Campo per registrare una scorciatoia: si clicca, si preme la combinazione; Esc annulla. */
export function ShortcutField({ label, value, onChange }: ShortcutFieldProps) {
  const [recording, setRecording] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!recording) return
    // in fase di cattura: la combinazione non deve arrivare ai comandi già esistenti (es. Ctrl+K)
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') {
        setRecording(false)
        setError('')
        return
      }
      const accel = shortcutFromEvent(e)
      if (!accel) return
      const checked = checkShortcut(accel)
      if (!checked.ok) {
        setError(checked.reason)
        return
      }
      setRecording(false)
      setError('')
      onChange(checked.value)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [recording, onChange])

  return (
    <div className="space-y-1">
      <button
        type="button"
        aria-label={label}
        onClick={() => {
          setError('')
          setRecording(true)
        }}
        onBlur={() => setRecording(false)}
        className={`min-w-[14rem] border bg-canvas px-3 py-1.5 text-left font-mono text-sm hover:border-slate-500 ${
          recording ? 'border-emerald-500 text-emerald-300' : 'border-slate-700 text-slate-200'
        }`}
      >
        {recording ? 'Premi la combinazione… (Esc annulla)' : shortcutLabel(value)}
      </button>
      {error && (
        <p role="alert" className="text-red-400 text-xs">
          {error}
        </p>
      )}
    </div>
  )
}
