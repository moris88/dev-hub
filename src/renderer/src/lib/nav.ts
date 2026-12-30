import { siteNavId } from '@shared/browser'
import { sectionLabel, toolNavId } from '@shared/sidebar'
import { useAtomValue } from 'jotai'
import {
  AlarmClock,
  Archive,
  BookOpen,
  Calculator,
  CalendarDays,
  CircleHelp,
  Compass,
  FileCode2,
  FolderKanban,
  GitBranch,
  LayoutDashboard,
  ListChecks,
  Mail,
  Network,
  Pin,
  Settings,
  StickyNote,
  Terminal,
  TerminalSquare,
  Users,
  Wrench,
} from 'lucide-react'
import { useMemo } from 'react'
import type { View } from '../store/atoms'
import { browserSitesAtom } from '../store/browser'
import { sidebarPrefsAtom } from '../store/sidebar'
import { SITE_ICON_COMPONENTS } from './site-icons'
import { TOOL_CATALOG } from './tool-catalog'

export interface NavEntry {
  id: View
  label: string
  icon: typeof Settings
}

/** Sezioni della sidebar nell'ordine predefinito (l'utente può riordinarle in Impostazioni → Generale). */
export const NAV: NavEntry[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'board', label: 'Bacheca', icon: Pin },
  { id: 'estimates', label: 'Stime e Analisi', icon: Calculator },
  { id: 'work', label: 'Progetti e task', icon: FolderKanban },
  { id: 'planner', label: 'Calendario', icon: CalendarDays },
  { id: 'alarms', label: 'Allarmi', icon: AlarmClock },
  { id: 'meetings', label: 'Riunioni', icon: Users },
  { id: 'diagrams', label: 'Diagrammi', icon: Network },
  { id: 'notes', label: 'Note adesive', icon: StickyNote },
  { id: 'email', label: 'Email', icon: Mail },
  { id: 'docs', label: 'Documenti', icon: BookOpen },
  { id: 'git', label: 'Git', icon: GitBranch },
  { id: 'claude', label: 'Claude', icon: Terminal },
  { id: 'ide', label: 'IDE', icon: FileCode2 },
  { id: 'terminal', label: 'Terminale', icon: TerminalSquare },
  { id: 'browser', label: 'Browser', icon: Compass },
  { id: 'planning', label: 'Planning', icon: ListChecks },
  { id: 'backup', label: 'Backup', icon: Archive },
  { id: 'tools', label: 'Strumenti', icon: Wrench },
  { id: 'help', label: 'Aiuto', icon: CircleHelp },
  { id: 'settings', label: 'Impostazioni', icon: Settings },
]

/** Voce della sidebar: una sezione fissa o un sito fissato del browser. */
export interface NavItem {
  id: string
  /** Nome mostrato in sidebar (quello personalizzato, se c'è). */
  label: string
  /** Nome predefinito: serve a rinominare e a ripristinare la sezione. */
  defaultLabel: string
  icon: typeof Settings
  view: View
  siteId: string | null
}

/** Sezioni + siti fissati (id `site:<id>`), da passare a `sidebarOrder`/`normalizeSidebar`. */
export function useNavItems(): {
  ids: string[]
  byId: Record<string, NavItem | undefined>
} {
  const sites = useAtomValue(browserSitesAtom)
  const prefs = useAtomValue(sidebarPrefsAtom)
  return useMemo(() => {
    const items: NavItem[] = [
      ...NAV.map((n) => ({ ...n, view: n.id, siteId: null })),
      // Gli strumenti stanno in Strumenti o, se spostati, nella sidebar: `normalizeSidebar` decide dove.
      ...TOOL_CATALOG.map((t) => ({
        id: toolNavId(t.id),
        label: t.label,
        icon: t.icon,
        view: 'tools' as View,
        siteId: null,
      })),
      ...sites.map((s) => ({
        id: siteNavId(s.id),
        label: s.name,
        icon: SITE_ICON_COMPONENTS[s.icon],
        view: 'browser' as View,
        siteId: s.id,
      })),
    ].map((n) => ({
      id: n.id,
      defaultLabel: n.label,
      label: sectionLabel(prefs, n.id, n.label),
      icon: n.icon,
      view: n.view,
      siteId: n.siteId,
    }))
    return {
      ids: items.map((i) => i.id),
      byId: Object.fromEntries(items.map((i) => [i.id, i])),
    }
  }, [sites, prefs])
}
