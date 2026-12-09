import {
  AlarmClock,
  Archive,
  BookOpen,
  CalendarDays,
  Database,
  FileCode2,
  FolderKanban,
  GitBranch,
  Globe,
  LayoutDashboard,
  ListChecks,
  Mail,
  Network,
  Pin,
  Settings,
  Sparkles,
  SquareTerminal,
  StickyNote,
  Terminal,
  Wrench,
} from 'lucide-react'
import type { View } from '../store/atoms'

export interface NavEntry {
  id: View
  label: string
  icon: typeof Settings
}

/** Sezioni della sidebar nell'ordine predefinito (l'utente può riordinarle in Impostazioni → Generale). */
export const NAV: NavEntry[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'board', label: 'Bacheca', icon: Pin },
  { id: 'estimates', label: 'Stime AI', icon: Sparkles },
  { id: 'work', label: 'Progetti e task', icon: FolderKanban },
  { id: 'planner', label: 'Calendario', icon: CalendarDays },
  { id: 'alarms', label: 'Allarmi', icon: AlarmClock },
  { id: 'diagrams', label: 'Diagrammi', icon: Network },
  { id: 'notes', label: 'Note adesive', icon: StickyNote },
  { id: 'email', label: 'Email', icon: Mail },
  { id: 'docs', label: 'Documenti', icon: BookOpen },
  { id: 'code', label: 'Codice', icon: SquareTerminal },
  { id: 'prompts', label: 'Prompt', icon: Sparkles },
  { id: 'api', label: 'API', icon: Globe },
  { id: 'sql', label: 'SQL', icon: Database },
  { id: 'git', label: 'Git', icon: GitBranch },
  { id: 'claude', label: 'Claude', icon: Terminal },
  { id: 'ide', label: 'IDE', icon: FileCode2 },
  { id: 'planning', label: 'Planning', icon: ListChecks },
  { id: 'backup', label: 'Backup', icon: Archive },
  { id: 'tools', label: 'Strumenti', icon: Wrench },
  { id: 'settings', label: 'Impostazioni', icon: Settings },
]

export const NAV_IDS: string[] = NAV.map((n) => n.id)
export const NAV_BY_ID: Record<string, NavEntry | undefined> = Object.fromEntries(NAV.map((n) => [n.id, n]))
