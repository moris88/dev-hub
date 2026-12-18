import type { ContextAction, ContextItem } from '@shared/context-menu'
import {
  ClipboardPaste,
  Copy,
  Crop,
  Languages,
  type LucideIcon,
  Monitor,
  Scissors,
  SearchCode,
  Sparkles,
  StickyNote,
  TextSelect,
} from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { type MenuGroup, MenuGroupsList, menuPanelClass } from '../../components/MenuButton'

const ICONS: Record<ContextAction, LucideIcon> = {
  cut: Scissors,
  copy: Copy,
  paste: ClipboardPaste,
  selectAll: TextSelect,
  sticky: StickyNote,
  captureRegion: Crop,
  captureScreen: Monitor,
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
  const [shown, setShown] = useState<{ id: number; groups: MenuGroup[] }>({
    id: 0,
    groups: [],
  })
  const panel = useRef<HTMLDivElement>(null)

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

  // Dopo aver disegnato le voci misura l'altezza vera (le spiegazioni vanno a capo) e la comunica al main,
  // che mostra la finestra solo a quel punto.
  useLayoutEffect(() => {
    if (shown.id === 0 || !panel.current) return
    void window.desktop.contextMenu.fit(panel.current.offsetHeight)
  }, [shown.id])

  return (
    <div
      key={shown.id}
      ref={panel}
      role="menu"
      aria-label="Menu"
      className={`overflow-hidden ${menuPanelClass}`}
    >
      <MenuGroupsList groups={shown.groups} />
    </div>
  )
}
