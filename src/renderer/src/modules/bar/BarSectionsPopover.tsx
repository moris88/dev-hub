import { BAR_SECTION_GROUPS, type BarSectionView } from '@shared/bar-sections'
import { matchesSearch } from '@shared/menu-search'
import { useEffect, useMemo, useState } from 'react'
import { type MenuGroup, MenuGroupsList } from '../../components/MenuButton'
import { PopoverFrame } from '../../components/PopoverFrame'
import { PopoverSearch } from '../../components/PopoverSearch'
import { BAR_SECTION_ICONS } from '../../lib/bar-section-icons'

// Aprire una sezione chiude il menu nel main (come il tasto «Apri» degli altri menu).
const open = (view: BarSectionView) => {
  void window.desktop.barEvents.openSection(view)
}

/** Menu «Tutte le sezioni» della barra: ogni sezione dell'app, raggruppata per categoria, con ricerca. */
export function BarSectionsPopover() {
  const [query, setQuery] = useState('')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void window.desktop.barEvents.close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Solo le categorie con almeno una sezione che corrisponde alla ricerca.
  const groups = useMemo<MenuGroup[]>(
    () =>
      BAR_SECTION_GROUPS.map((group) => ({
        title: group.title,
        items: group.items
          .filter((item) => matchesSearch(item.label, query))
          .map((item) => ({
            label: item.label,
            icon: BAR_SECTION_ICONS[item.view],
            onSelect: () => open(item.view),
          })),
      })).filter((group) => group.items.length > 0),
    [query],
  )

  return (
    <PopoverFrame title="Tutte le sezioni">
      <PopoverSearch
        label="Cerca una sezione"
        value={query}
        onChange={setQuery}
        onEnter={() => groups[0]?.items[0]?.onSelect()}
      />
      {groups.length > 0 ? (
        <MenuGroupsList groups={groups} />
      ) : (
        <p className="px-3 py-2 text-slate-500 text-xs">Nessuna sezione trovata.</p>
      )}
    </PopoverFrame>
  )
}
