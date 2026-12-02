import type { Priority, ProjectStatus, SprintStatus, Status } from '@shared/types'

export const PRIORITY_LABEL: Record<Priority, string> = {
  urgent: 'Urgente',
  high: 'Alta',
  medium: 'Media',
  low: 'Bassa',
}
export const PRIORITY_COLOR: Record<Priority, string> = {
  urgent: '#ef4444',
  high: '#f59e0b',
  medium: '#38bdf8',
  low: '#94a3b8',
}
export const PRIORITIES: Priority[] = ['urgent', 'high', 'medium', 'low']

export const STATUS_LABEL: Record<Status, string> = {
  backlog: 'Backlog',
  todo: 'Da fare',
  progress: 'In corso',
  review: 'Review',
  testing: 'Testing',
  blocked: 'Bloccato',
  paused: 'In pausa',
  done: 'Completato',
  archived: 'Archiviato',
}
export const STATUSES = Object.keys(STATUS_LABEL) as Status[]

export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  active: 'Attivo',
  paused: 'In pausa',
  completed: 'Completato',
  archived: 'Archiviato',
}
export const SPRINT_STATUS_LABEL: Record<SprintStatus, string> = {
  planning: 'Planning',
  active: 'Attivo',
  completed: 'Completato',
  cancelled: 'Annullato',
}

/** Colori distinti per stato di progetto e sprint (verde = in corso, ambra = in pausa/pianificazione, blu = completato, grigio = archiviato/annullato). */
export const PROJECT_STATUS_COLOR: Record<ProjectStatus, string> = {
  active: '#34d399',
  paused: '#fbbf24',
  completed: '#60a5fa',
  archived: '#94a3b8',
}
export const SPRINT_STATUS_COLOR: Record<SprintStatus, string> = {
  planning: '#fbbf24',
  active: '#34d399',
  completed: '#60a5fa',
  cancelled: '#f87171',
}

export const PLANNER_PRIORITY_LABEL = {
  P1: 'P1 · principale (fino a 20 h/sett.)',
  P2: 'P2 · secondario (fino a 10 h/sett.)',
  P3: 'P3 · minore (slot automatico)',
} as const

export const formatHours = (minutes: number | null): string =>
  minutes === null ? '' : `${Math.round((minutes / 60) * 100) / 100} h`
