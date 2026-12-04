import { useEffect, useRef } from 'react'
import '@xterm/xterm/css/xterm.css'
import type { TerminalController } from '../lib/terminal-session'

/** Il riquadro in cui si vede una sessione di terminale; occupa lo spazio che resta. */
export function TerminalPane({ terminal, empty }: { terminal: TerminalController; empty: string }) {
  const { status } = terminal.useState()
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = box.current
    if (!element) return
    const detach = terminal.attach(element)
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => terminal.fit()) : null
    observer?.observe(element)
    return () => {
      observer?.disconnect()
      detach()
    }
  }, [terminal])

  return (
    <div className="relative min-h-64 flex-1 border border-slate-800 bg-canvas p-2">
      <div ref={box} className="h-full w-full overflow-hidden" />
      {status === 'idle' && (
        <p className="pointer-events-none absolute inset-0 p-4 text-slate-500 text-sm">{empty}</p>
      )}
    </div>
  )
}
