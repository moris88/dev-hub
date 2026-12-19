import type { BarModuleId } from '@shared/bar'
import { useEffect, useState } from 'react'
import { MenuGroupsList } from '../../components/MenuButton'
import { PopoverFrame } from '../../components/PopoverFrame'
import { BAR_ICONS } from '../../lib/bar-icons'

/** Menu «Altre» della barra: le icone che non entrano nello schermo, da scegliere qui. */
export function BarMorePopover() {
  const [items, setItems] = useState<{ id: BarModuleId; label: string }[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void window.desktop.barEvents.close()
    }
    window.addEventListener('keydown', onKey)
    void window.desktop.barEvents.moreItems().then(setItems)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Il menu si chiude prima di eseguire la voce: così il menu della voce (se ne ha uno) si apre al suo posto.
  const choose = async (id: BarModuleId) => {
    setError(null)
    try {
      await window.desktop.barEvents.close()
      await window.desktop.bar.run(id)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <PopoverFrame title="Altre icone">
      {error && <p className="px-3 py-2 text-xs text-red-300">{error}</p>}
      <MenuGroupsList
        groups={[
          {
            items: items.map((item) => ({
              label: item.label,
              icon: BAR_ICONS[item.id],
              onSelect: () => void choose(item.id),
            })),
          },
        ]}
      />
    </PopoverFrame>
  )
}
