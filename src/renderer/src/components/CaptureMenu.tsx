import type { CaptureMode, CaptureScreen } from '@shared/capture'
import type { Attachment } from '@shared/types'
import { Camera, Loader2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

const cleanError = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

/**
 * Pulsante «Cattura schermo» con un piccolo menu: tutti gli schermi, uno schermo, una porzione.
 * Le finestre di Dev Hub si nascondono un attimo; i PNG diventano allegati di `ownerId` (task o nota).
 */
export function CaptureMenu({
  ownerId,
  onAdd,
  onError,
  buttonClass,
  label = 'Cattura schermo',
  placement = 'down',
}: {
  ownerId: string
  onAdd: (added: Attachment[]) => void | Promise<void>
  onError: (message: string) => void
  buttonClass: string
  label?: string
  /** Dove si apre il menu: sotto il pulsante o sopra (per i pulsanti in fondo a una finestra). */
  placement?: 'down' | 'up'
}) {
  const [open, setOpen] = useState(false)
  const [screens, setScreens] = useState<CaptureScreen[]>([])
  const [busy, setBusy] = useState(false)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    void window.desktop.capture
      .screens()
      .then(setScreens)
      .catch(() => setScreens([]))
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
      }
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  const take = async (mode: CaptureMode) => {
    setOpen(false)
    setBusy(true)
    try {
      const added = await window.desktop.capture.take(ownerId, mode)
      if (added.length) await onAdd(added)
    } catch (e) {
      onError(cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const item = 'block w-full px-3 py-1.5 text-left text-sm hover:bg-slate-800'
  return (
    <div ref={root} className="relative inline-block">
      <button
        type="button"
        className={buttonClass}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={busy}
        title={label}
        aria-label={label}
        onClick={() => setOpen((o) => !o)}
      >
        {busy ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />} {label}
      </button>
      {open && (
        <div
          role="menu"
          aria-label="Cosa catturare"
          className={`absolute z-50 min-w-56 border border-slate-700 bg-slate-900 py-1 text-slate-100 shadow-lg ${placement === 'up' ? 'bottom-full left-0 mb-1' : 'right-0 mt-1'}`}
        >
          <button type="button" role="menuitem" className={item} onClick={() => void take({ kind: 'all' })}>
            Tutti gli schermi
          </button>
          {screens.length > 1 &&
            screens.map((s) => (
              <button
                key={s.id}
                type="button"
                role="menuitem"
                className={item}
                onClick={() => void take({ kind: 'screen', id: s.id })}
              >
                {s.label}
              </button>
            ))}
          <button
            type="button"
            role="menuitem"
            className={item}
            onClick={() => void take({ kind: 'region' })}
          >
            Una porzione dello schermo…
          </button>
        </div>
      )}
    </div>
  )
}
