import type { ReactNode } from 'react'
import { usePopoverFit } from '../lib/usePopoverFit'
import { menuGroupTitleClass, menuPanelBase } from './MenuButton'

/**
 * Struttura comune di tutti i menu della barra: stesso pannello del menu del tasto destro,
 * con il titolo come titolo di gruppo. La finestra segue l'altezza del contenuto.
 */
export function PopoverFrame({ title, children }: { title: string; children: ReactNode }) {
  const measure = usePopoverFit()
  return (
    <div className={`h-screen w-screen overflow-y-auto ${menuPanelBase}`}>
      <div ref={measure}>
        <div className={menuGroupTitleClass}>{title}</div>
        <div className="flex flex-col pb-1">{children}</div>
      </div>
    </div>
  )
}
