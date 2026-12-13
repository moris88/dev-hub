// Gantt degli sprint: barre, avanzamento e asse del tempo (logica pura, senza React né moduli Node).

import type { Project, Sprint, SprintStatus, Task } from './types'

const DAY_MS = 86_400_000
/** Giorni di margine prima e dopo le date degli sprint, per non tagliare le barre. */
export const GANTT_PAD_DAYS = 2
/** Intervallo mostrato quando nessuno sprint del progetto ha le date. */
export const GANTT_EMPTY_SPAN_DAYS = 28

/** Giorni trascorsi dall'epoca per una data AAAA-MM-GG (senza effetti del fuso orario). */
export function dayNumber(key: string): number {
  const [y, m, d] = key.slice(0, 10).split('-').map(Number)
  return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS)
}

/** Data AAAA-MM-GG da un numero di giorno. */
export function keyFromDay(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10)
}

export interface GanttTick {
  day: number
  /** Posizione in percentuale sul tracciato. */
  pct: number
}

export interface GanttBar {
  sprint: Sprint
  /** Primo e ultimo giorno (compreso) dello sprint. */
  startDay: number
  endDay: number
  /** Inizio e larghezza in percentuale del tracciato. */
  left: number
  width: number
  /** Frazione di task completati, da 0 a 1. */
  progress: number
  taskCount: number
  /** Scadenza passata e sprint non chiuso. */
  overdue: boolean
}

export interface GanttModel {
  /** Primo e ultimo giorno (compresi) del tracciato. */
  from: number
  to: number
  bars: GanttBar[]
  /** Sprint senza date valide: non si possono disegnare. */
  undated: Sprint[]
  /** Posizione di oggi in percentuale, sempre dentro il tracciato. */
  todayPct: number
  ticks: GanttTick[]
}

const CLOSED: SprintStatus[] = ['completed', 'cancelled']

/** Lo sprint ha entrambe le date e la scadenza non viene prima dell'inizio. */
export function isDated(sprint: Sprint): boolean {
  return Boolean(
    sprint.startDate && sprint.dueDate && dayNumber(sprint.dueDate) >= dayNumber(sprint.startDate),
  )
}

/** Costruisce il tracciato del Gantt per gli sprint indicati, con i task che appartengono a ciascuno. */
export function buildGantt(sprints: Sprint[], tasks: Task[], today: string): GanttModel {
  const todayDay = dayNumber(today)
  const dated = sprints.filter(isDated)
  const undated = sprints.filter((sprint) => !isDated(sprint))

  let from = todayDay - GANTT_PAD_DAYS
  let to = todayDay + GANTT_EMPTY_SPAN_DAYS
  if (dated.length) {
    from = Math.min(todayDay, ...dated.map((s) => dayNumber(s.startDate ?? today))) - GANTT_PAD_DAYS
    to = Math.max(todayDay, ...dated.map((s) => dayNumber(s.dueDate ?? today))) + GANTT_PAD_DAYS
  }
  const span = to - from + 1

  const bars = dated
    .map((sprint): GanttBar => {
      const startDay = dayNumber(sprint.startDate ?? today)
      const endDay = dayNumber(sprint.dueDate ?? today)
      const own = tasks.filter((task) => task.sprintId === sprint.id && !task.deletedAt)
      const done = own.filter((task) => task.completed).length
      return {
        sprint,
        startDay,
        endDay,
        left: ((startDay - from) / span) * 100,
        width: ((endDay - startDay + 1) / span) * 100,
        progress: own.length ? done / own.length : 0,
        taskCount: own.length,
        overdue: !CLOSED.includes(sprint.status) && endDay < todayDay,
      }
    })
    .sort((a, b) => a.startDay - b.startDay || a.endDay - b.endDay)

  return {
    from,
    to,
    bars,
    undated,
    todayPct: ((todayDay - from + 0.5) / span) * 100,
    ticks: weekTicks(from, to),
  }
}

/** Una tacca per ogni lunedì del tracciato; se sono troppe, ne salta alcune. */
function weekTicks(from: number, to: number): GanttTick[] {
  const span = to - from + 1
  const ticks: GanttTick[] = []
  for (let day = from; day <= to; day += 1) {
    // 1 = lunedì (getUTCDay, con il giorno calcolato in UTC).
    if (new Date(day * DAY_MS).getUTCDay() === 1) ticks.push({ day, pct: ((day - from) / span) * 100 })
  }
  const stride = Math.max(1, Math.ceil(ticks.length / 16))
  return ticks.filter((_, index) => index % stride === 0)
}

export interface ProjectSpan {
  /** Primo inizio e ultima scadenza tra gli sprint datati del progetto; null se non ce ne sono. */
  start: string | null
  end: string | null
  /** Giorni totali coperti dagli sprint datati. */
  totalDays: number
  /** Giorni che mancano alla scadenza finale (0 se è passata). */
  daysLeft: number
  /** Minuti stimati dei task aperti (non completati, non nel cestino) del progetto. */
  openMinutes: number
}

/** Quanto tempo c'è nel progetto: intervallo degli sprint, giorni rimanenti e lavoro aperto. */
export function projectSpan(project: Project, sprints: Sprint[], tasks: Task[], today: string): ProjectSpan {
  const own = sprints.filter((s) => s.projectId === project.id && !s.deletedAt)
  const dated = own.filter(isDated)
  const openMinutes = tasks
    .filter((task) => !task.deletedAt && !task.completed && own.some((s) => s.id === task.sprintId))
    .reduce((sum, task) => sum + (task.estimateMinutes ?? 0), 0)
  if (!dated.length) return { start: null, end: null, totalDays: 0, daysLeft: 0, openMinutes }
  const start = dated.map((s) => s.startDate ?? today).sort()[0]
  const end =
    dated
      .map((s) => s.dueDate ?? today)
      .sort()
      .at(-1) ?? today
  return {
    start,
    end,
    totalDays: dayNumber(end) - dayNumber(start) + 1,
    daysLeft: Math.max(0, dayNumber(end) - dayNumber(today)),
    openMinutes,
  }
}

export interface DueSprint {
  id: string
  /** Nome dello sprint con il progetto, per il tooltip. */
  label: string
  color: string
}

/** Scadenze degli sprint attivi o in pianificazione (no chiusi, no cestino), raggruppate per giorno AAAA-MM-GG. */
export function dueSprintsByDay(sprints: Sprint[], projects: Project[]): Record<string, DueSprint[]> {
  const map: Record<string, DueSprint[]> = {}
  for (const sprint of sprints) {
    if (sprint.deletedAt || !sprint.dueDate) continue
    if (sprint.status !== 'active' && sprint.status !== 'planning') continue
    const project = projects.find((item) => item.id === sprint.projectId)
    const key = sprint.dueDate.slice(0, 10)
    map[key] = [
      ...(map[key] ?? []),
      {
        id: sprint.id,
        label: project ? `${sprint.name} · ${project.name}` : sprint.name,
        color: sprint.color,
      },
    ]
  }
  return map
}
