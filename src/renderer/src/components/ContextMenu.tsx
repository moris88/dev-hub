import { type MouseEvent as ReactMouseEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { type MenuGroup, MenuGroupsList, menuPanelClass } from './MenuButton'

/** Altezza stimata del menu (per non farlo uscire dalla finestra): voci di 36 px, separatori di 9 px. */
function estimateHeight(groups: MenuGroup[]): number {
  const items = groups.reduce((n, g) => n + g.items.length, 0)
  return items * 36 + Math.max(0, groups.length - 1) * 9 + 10
}

/** Menu del tasto destro nel punto del clic: stesse voci e stile del menu «Altro» (MenuButton). */
export function ContextMenu({
  x,
  y,
  groups,
  onClose,
}: {
  x: number
  y: number
  groups: MenuGroup[]
  onClose: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!(e.target instanceof Node && ref.current?.contains(e.target))) onClose()
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    // Scorrendo o ridimensionando la finestra la posizione non vale più: il menu si chiude.
    document.addEventListener('scroll', onClose, true)
    window.addEventListener('resize', onClose)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('scroll', onClose, true)
      window.removeEventListener('resize', onClose)
    }
  }, [onClose])

  const left = Math.max(4, Math.min(x, window.innerWidth - 292))
  const top = Math.max(4, Math.min(y, window.innerHeight - estimateHeight(groups) - 4))

  return (
    <div
      ref={ref}
      role="menu"
      aria-label="Azioni sulla voce"
      className={`fixed ${menuPanelClass}`}
      style={{ left, top }}
    >
      <MenuGroupsList groups={groups} onDone={onClose} />
    </div>
  )
}

/**
 * Menu del tasto destro per qualsiasi elenco dell'app. `open(e, groups)` nel gestore `onContextMenu`
 * (blocca il menu di sistema); `node` va messo nel JSX una volta.
 */
export function useContextMenu(): {
  open: (e: ReactMouseEvent | MouseEvent, groups: MenuGroup[]) => void
  node: ReactNode
} {
  const [menu, setMenu] = useState<{ x: number; y: number; groups: MenuGroup[] } | null>(null)
  const open = (e: ReactMouseEvent | MouseEvent, groups: MenuGroup[]) => {
    e.preventDefault()
    setMenu({ x: e.clientX, y: e.clientY, groups })
  }
  const node = menu ? (
    <ContextMenu x={menu.x} y={menu.y} groups={menu.groups} onClose={() => setMenu(null)} />
  ) : null
  return { open, node }
}
