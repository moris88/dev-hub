import type { BarModuleId } from '@shared/bar'
import {
  Bot,
  CalendarClock,
  Camera,
  ClipboardList,
  Clock,
  Crop,
  GitBranch,
  type LucideIcon,
  Monitor,
  Music,
  Pipette,
  Play,
  Settings,
  SkipBack,
  SkipForward,
  StickyNote,
  Timer,
  Zap,
} from 'lucide-react'

/** Icona di ogni modulo della barra. Il tipo impone una voce per ogni id di `BAR_MODULES`. */
export const BAR_ICONS: Record<BarModuleId, LucideIcon> = {
  quick: Zap,
  'capture-region': Crop,
  'capture-all': Monitor,
  'color-picker': Pipette,
  'music-previous': SkipBack,
  'music-toggle': Play,
  'music-next': SkipForward,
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
}
