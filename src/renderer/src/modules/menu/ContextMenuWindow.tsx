import type { ContextAction, ContextItem } from '@shared/context-menu'
import { MENU_ITEM_HEIGHT } from '@shared/context-menu'
import {
  ClipboardPaste,
  Copy,
  Languages,
  type LucideIcon,
  Scissors,
  SearchCode,
  Sparkles,
  TextSelect,
} from 'lucide-react'
import { useEffect, useState } from 'react'

const ICONS: Record<ContextAction, LucideIcon> = {
  cut: Scissors,
  copy: Copy,
  paste: ClipboardPaste,
  selectAll: TextSelect,
  translate: Languages,
  ask: Sparkles,
  inspect: SearchCode,
}

const item =
  'flex w-full items-center gap-2.5 px-3 text-left text-slate-300 text-sm hover:bg-slate-800 hover:text-slate-100 focus:bg-slate-800 focus:outline-none disabled:opacity-50 disabled:hover:bg-transparent'

/** Menu del tasto destro in una finestra a parte, con lo stesso stile del menu «Altro». */
export function ContextMenuWindow() {
  const [items, setItems] = useState<ContextItem[]>([])

  useEffect(() => {
    const load = () => void window.desktop.contextMenu.items().then(setItems)
    load()
    const off = window.desktop.contextMenu.onShow(load)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void window.desktop.contextMenu.close()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      off()
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  return (
    <div
      role="menu"
      aria-label="Menu"
      className="h-screen overflow-hidden border border-slate-700 bg-slate-950 py-1"
    >
      {items.map((i) => {
        const Icon = ICONS[i.action]
        return (
          <div key={i.action}>
            {i.separator && <div className="my-1 border-slate-800 border-t" />}
            <button
              type="button"
              role="menuitem"
              className={item}
              style={{ height: MENU_ITEM_HEIGHT }}
              disabled={!i.enabled}
              onClick={() => void window.desktop.contextMenu.pick(i.action)}
            >
              <Icon size={15} className="shrink-0 text-slate-400" />
              {i.label}
            </button>
          </div>
        )
      })}
    </div>
  )
}
