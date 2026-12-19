import { matchesSearch } from '@shared/menu-search'
import { SETTINGS_CATEGORIES, type SettingsCategory } from '@shared/settings-categories'
import {
  Bell,
  CalendarDays,
  Database,
  GitBranch,
  Globe,
  Keyboard,
  type LucideIcon,
  Mail,
  Mic,
  Palette,
  PanelLeft,
  PanelTop,
  Paperclip,
  Settings2,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { MenuGroupsList } from '../../components/MenuButton'
import { PopoverFrame } from '../../components/PopoverFrame'
import { PopoverSearch } from '../../components/PopoverSearch'

/** Icona di ogni sottosezione di Impostazioni. Il tipo impone una voce per ogni sottosezione del catalogo. */
const SETTINGS_ICONS: Record<SettingsCategory, LucideIcon> = {
  appearance: Palette,
  general: Settings2,
  sidebar: PanelLeft,
  bar: PanelTop,
  browser: Globe,
  notifications: Bell,
  shortcuts: Keyboard,
  calendar: CalendarDays,
  ai: Sparkles,
  email: Mail,
  transcribe: Mic,
  git: GitBranch,
  data: Database,
  attachments: Paperclip,
  trash: Trash2,
}

/** Menu del tasto «Impostazioni» della barra: ogni sottosezione apre direttamente la sua pagina. */
export function BarSettingsPopover() {
  const [query, setQuery] = useState('')
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void window.desktop.barEvents.close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // La finestra principale mostra la sottosezione e il menu si chiude nel main.
  const open = (category: SettingsCategory) => {
    void window.desktop.barEvents.openSettings(category)
  }

  const items = SETTINGS_CATEGORIES.filter((c) => matchesSearch(c.label, query)).map((c) => ({
    label: c.label,
    icon: SETTINGS_ICONS[c.id],
    onSelect: () => open(c.id),
  }))

  return (
    <PopoverFrame title="Impostazioni">
      <PopoverSearch
        label="Cerca una sottosezione"
        value={query}
        onChange={setQuery}
        onEnter={() => items[0]?.onSelect()}
      />
      {items.length > 0 ? (
        <MenuGroupsList groups={[{ items }]} />
      ) : (
        <p className="px-3 py-2 text-slate-500 text-xs">Nessuna sottosezione trovata.</p>
      )}
    </PopoverFrame>
  )
}
