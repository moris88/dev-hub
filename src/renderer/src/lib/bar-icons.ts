import type { BarModuleId } from '@shared/bar'
import {
  Bot,
  Briefcase,
  CalendarClock,
  CalendarDays,
  Camera,
  ClipboardList,
  Clock,
  Ellipsis,
  FileText,
  GitBranch,
  LayoutGrid,
  type LucideIcon,
  Mail,
  MessageSquare,
  Music,
  Pipette,
  Settings,
  StickyNote,
  Timer,
  Zap,
} from 'lucide-react'

/** Icona di ogni modulo della barra. Il tipo impone una voce per ogni id di `BAR_MODULES`. */
export const BAR_ICONS: Record<BarModuleId, LucideIcon> = {
  quick: Zap,
  'color-picker': Pipette,
  'new-note': StickyNote,
  'open-git': GitBranch,
  'open-settings': Settings,
  clipboard: ClipboardList,
  events: CalendarClock,
  // Nel modulo «clock» la barra mostra l'orario al posto dell'icona: questa serve solo come riserva.
  clock: Clock,
  notifications: Bot,
  capture: Camera,
  music: Music,
  timer: Timer,
  'open-work': Briefcase,
  'open-planner': CalendarDays,
  'open-chat': MessageSquare,
  'open-email': Mail,
  'open-docs': FileText,
  sections: LayoutGrid,
}

/** Icona del pulsante «Altre»: raggruppa le icone che non entrano nella barra. */
export const BAR_MORE_ICON: LucideIcon = Ellipsis
