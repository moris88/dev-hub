import { Copy, Minus, Square, X } from 'lucide-react'
import { useEffect, useState } from 'react'

/** Pulsanti min/max/chiudi della finestra senza cornice di sistema: quadrati, la X ha il contorno rosso. */
export function WindowControls() {
  const [maximized, setMaximized] = useState(false)
  useEffect(() => window.desktop?.onWindowMaximized?.(setMaximized), [])
  const run = (action: 'minimize' | 'maximize' | 'close') =>
    void window.desktop?.app?.windowControl?.(action)?.catch?.(() => undefined)
  const base = 'grid h-8 w-11 place-items-center border transition-colors'

  return (
    <div className="no-drag fixed top-0 right-0 z-[60] flex gap-1 p-1">
      <button
        type="button"
        aria-label="Riduci a icona"
        onClick={() => run('minimize')}
        className={`${base} border-slate-700 text-slate-300 hover:border-slate-500 hover:bg-slate-800`}
      >
        <Minus size={14} />
      </button>
      <button
        type="button"
        aria-label={maximized ? 'Ripristina' : 'Massimizza'}
        title={maximized ? 'Ripristina' : 'Massimizza'}
        onClick={() => run('maximize')}
        className={`${base} border-slate-700 text-slate-300 hover:border-slate-500 hover:bg-slate-800`}
      >
        {maximized ? <Copy size={13} /> : <Square size={12} />}
      </button>
      <button
        type="button"
        aria-label="Chiudi"
        onClick={() => run('close')}
        className={`${base} border-red-500 text-red-500 hover:bg-red-500/15`}
      >
        <X size={14} />
      </button>
    </div>
  )
}
