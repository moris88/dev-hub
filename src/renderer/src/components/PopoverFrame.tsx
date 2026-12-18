import type { ReactNode } from 'react'
import { usePopoverFit } from '../lib/usePopoverFit'

/**
 * Struttura comune di tutti i menu della barra: intestazione con il titolo, poi il contenuto.
 * La finestra segue l'altezza del contenuto e scorre solo se non ci sta.
 */
export function PopoverFrame({ title, children }: { title: string; children: ReactNode }) {
  const measure = usePopoverFit()
  return (
    <div className="h-screen w-screen overflow-y-auto border border-slate-700 bg-panel">
      <div ref={measure}>
        <header className="border-slate-800 border-b px-3 py-2 font-medium text-slate-400 text-xs uppercase tracking-wide">
          {title}
        </header>
        <div className="flex flex-col gap-2 p-2">{children}</div>
      </div>
    </div>
  )
}
