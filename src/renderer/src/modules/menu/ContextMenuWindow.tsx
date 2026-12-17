import type { ContextAction, ContextItem } from '@shared/context-menu'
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
import { type MenuGroup, MenuGroupsList, menuPanelClass } from '../../components/MenuButton'

const ICONS: Record<ContextAction, LucideIcon> = {
  cut: Scissors,
  copy: Copy,
  paste: ClipboardPaste,
  selectAll: TextSelect,
  translate: Languages,
  ask: Sparkles,
  inspect: SearchCode,
}

/** Le voci arrivano con l'apertura; i separatori diventano gruppi, come nel menu «Altro». */
function toGroups(items: ContextItem[]): MenuGroup[] {
  const groups: MenuGroup[] = []
  for (const i of items) {
    if (i.separator || groups.length === 0) groups.push({ items: [] })
    groups[groups.length - 1].items.push({
      label: i.label,
      hint: i.hint,
      icon: ICONS[i.action],
      disabled: !i.enabled,
      onSelect: () => void window.desktop.contextMenu.pick(i.action),
    })
  }
  return groups
}

/** Menu del tasto destro in una finestra a parte: stesso stile e stessa apertura animata del menu «Altro». */
export function ContextMenuWindow() {
  // `key` cambia a ogni apertura: il pannello rifà l'animazione d'ingresso.
  const [shown, setShown] = useState<{ id: number; groups: MenuGroup[] }>({ id: 0, groups: [] })

  useEffect(() => {
    let id = 0
    const off = window.desktop.contextMenu.onShow((items) => {
      id += 1
      setShown({ id, groups: toGroups(items) })
    })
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
      key={shown.id}
      role="menu"
      aria-label="Menu"
      className={`h-screen overflow-hidden ${menuPanelClass}`}
    >
      <MenuGroupsList groups={shown.groups} />
    </div>
  )
}
