import { addDays, type CalendarEvent, dateKey, getMonday } from './planner/scheduler'
import { DEFAULT_TASK_MINUTES } from './taskSlots'
import { entryMinutes } from './time'
import type { Priority, Project, Sprint, Status, Task } from './types'

const DAY_MS = 86_400_000
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
const minutesOfTask = (t: Task) => t.estimateMinutes ?? DEFAULT_TASK_MINUTES
const isLive = (t: Task) => !t.deletedAt && t.status !== 'archived'
const isOpen = (t: Task) => isLive(t) && !t.completed && t.status !== 'done'

export interface WeekPoint {
  /** Lunedì della settimana (YYYY-MM-DD). */
  start: string
  created: number
  completed: number
}
export interface Count {
  key: string
  count: number
  minutes: number
}
export interface ProjectLoad {
  id: string
  name: string
  color: string
  open: number
  done: number
  openMinutes: number
}
export interface SprintProgress {
  id: string
  name: string
  project: string
  done: number
  total: number
  doneMinutes: number
  totalMinutes: number
  dueDate: string | null
}
export interface Accuracy {
  id: string
  name: string
  /** Minuti stimati / registrati sui task chiusi del progetto con tempo registrato. */
  estimate: number
  actual: number
}
export interface BurndownPoint {
  date: string
  /** Ore residue ideali. */
  ideal: number
  /** Ore residue reali (null nei giorni futuri). */
  actual: number | null
}
export interface DashboardStats {
  trackedLast7: number
  /** Minuti registrati per settimana, allineati a `weekly`. */
  weeklyTracked: number[]
  accuracy: Accuracy[]
  open: number
  overdue: number
  completedTotal: number
  completedLast7: number
  createdLast7: number
  openMinutes: number
  /** Task aperti senza stima (il calcolo usa il valore predefinito). */
  unestimated: number
  /** % di task completati sul totale dei task non archiviati (0-100). */
  completionRate: number
  /** Giorni medi tra creazione e completamento dei task chiusi negli ultimi 30 giorni. */
  avgCompletionDays: number | null
  weekly: WeekPoint[]
  byStatus: Count[]
  byPriority: Count[]
  dueBuckets: Count[]
  projects: ProjectLoad[]
  sprints: SprintProgress[]
}

/** Statistiche della dashboard: tutto calcolato da task, progetti e sprint, nulla viene salvato. */
export function computeStats(
  tasks: Task[],
  projects: Project[],
  sprints: Sprint[],
  now = new Date(),
  weeks = 8,
): DashboardStats {
  const live = tasks.filter(isLive)
  const open = live.filter(isOpen)
  const today = startOfDay(now)
  const todayKey = dateKey(new Date(today))
  const last7 = now.getTime() - 7 * DAY_MS
  const last30 = now.getTime() - 30 * DAY_MS
  const at = (iso: string | null) => (iso ? new Date(iso).getTime() : Number.NaN)

  const completed = live.filter((t) => t.completed || t.status === 'done')
  const closedRecently = completed.filter((t) => at(t.completedAt) >= last30)
  const durations = closedRecently
    .map((t) => (at(t.completedAt) - at(t.createdAt)) / DAY_MS)
    .filter((d) => d >= 0)

  const firstMonday = getMonday(addDays(getMonday(now), -7 * (weeks - 1)))
  const weekly: WeekPoint[] = Array.from({ length: weeks }, (_, i) => ({
    start: dateKey(addDays(firstMonday, i * 7)),
    created: 0,
    completed: 0,
  }))
  const bucket = (iso: string | null) => {
    const time = at(iso)
    if (Number.isNaN(time)) return undefined
    return weekly[Math.floor((time - firstMonday.getTime()) / (7 * DAY_MS))]
  }
  for (const t of tasks.filter((t) => !t.deletedAt)) {
    const c = bucket(t.createdAt)
    if (c) c.created += 1
    if (t.completedAt) {
      const d = bucket(t.completedAt)
      if (d) d.completed += 1
    }
  }

  const tally = (keys: string[], pick: (t: Task) => string): Count[] =>
    keys.map((key) => {
      const rows = open.filter((t) => pick(t) === key)
      return { key, count: rows.length, minutes: rows.reduce((s, t) => s + minutesOfTask(t), 0) }
    })
  const statuses: Status[] = ['backlog', 'todo', 'progress', 'review', 'testing', 'blocked', 'paused']
  const priorities: Priority[] = ['urgent', 'high', 'medium', 'low']

  const dueKey = (t: Task) => {
    if (!t.dueDate) return 'none'
    if (t.dueDate < todayKey) return 'overdue'
    if (t.dueDate === todayKey) return 'today'
    return t.dueDate <= dateKey(new Date(today + 7 * DAY_MS)) ? 'week' : 'later'
  }

  const projectRows: ProjectLoad[] = projects
    .filter((p) => !p.deletedAt && p.status !== 'archived')
    .map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      open: open.filter((t) => t.projectId === p.id).length,
      done: completed.filter((t) => t.projectId === p.id).length,
      openMinutes: open.filter((t) => t.projectId === p.id).reduce((s, t) => s + minutesOfTask(t), 0),
    }))
    .filter((p) => p.open + p.done > 0)
    .sort((a, b) => b.openMinutes - a.openMinutes)

  const projectName = new Map(projects.map((p) => [p.id, p.name]))
  const sprintRows: SprintProgress[] = sprints
    .filter((s) => !s.deletedAt && s.status === 'active')
    .map((s) => {
      const mine = live.filter((t) => t.sprintId === s.id)
      const done = mine.filter((t) => t.completed || t.status === 'done')
      return {
        id: s.id,
        name: s.name,
        project: projectName.get(s.projectId) ?? '',
        done: done.length,
        total: mine.length,
        doneMinutes: done.reduce((sum, t) => sum + minutesOfTask(t), 0),
        totalMinutes: mine.reduce((sum, t) => sum + minutesOfTask(t), 0),
        dueDate: s.dueDate,
      }
    })

  const weeklyTracked = weekly.map(() => 0)
  let trackedLast7 = 0
  for (const t of live) {
    for (const e of t.timeEntries) {
      const minutes = entryMinutes(e, now)
      const idx = Math.floor((at(e.start) - firstMonday.getTime()) / (7 * DAY_MS))
      if (idx >= 0 && idx < weeklyTracked.length) weeklyTracked[idx] = (weeklyTracked[idx] ?? 0) + minutes
      if (at(e.start) >= last7) trackedLast7 += minutes
    }
  }
  const accuracy: Accuracy[] = projects
    .filter((p) => !p.deletedAt)
    .map((p) => {
      const rows = completed.filter(
        (t) => t.projectId === p.id && t.estimateMinutes !== null && t.timeEntries.length > 0,
      )
      return {
        id: p.id,
        name: p.name,
        estimate: rows.reduce((sum, t) => sum + (t.estimateMinutes ?? 0), 0),
        actual: rows.reduce((sum, t) => sum + t.timeEntries.reduce((x, e) => x + entryMinutes(e, now), 0), 0),
      }
    })
    .filter((a) => a.actual > 0)
    .sort((a, b) => b.actual - a.actual)
    .slice(0, 8)

  return {
    trackedLast7,
    weeklyTracked,
    accuracy,
    open: open.length,
    overdue: open.filter((t) => dueKey(t) === 'overdue').length,
    completedTotal: completed.length,
    completedLast7: completed.filter((t) => at(t.completedAt) >= last7).length,
    createdLast7: live.filter((t) => at(t.createdAt) >= last7).length,
    openMinutes: open.reduce((s, t) => s + minutesOfTask(t), 0),
    unestimated: open.filter((t) => t.estimateMinutes === null).length,
    completionRate: live.length ? Math.round((completed.length / live.length) * 100) : 0,
    avgCompletionDays: durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : null,
    weekly,
    byStatus: tally(statuses, (t) => t.status),
    byPriority: tally(priorities, (t) => t.priority),
    dueBuckets: tally(['overdue', 'today', 'week', 'later', 'none'], dueKey),
    projects: projectRows,
    sprints: sprintRows,
  }
}

/** Minuti della settimana per tipo di evento (slot rifiutati esclusi). */
export function minutesByType(events: CalendarEvent[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const e of events) {
    if (e.declined || e.display === 'background') continue
    const minutes = (new Date(e.end).getTime() - new Date(e.start).getTime()) / 60_000
    if (minutes > 0) out[e.type] = (out[e.type] ?? 0) + minutes
  }
  return out
}

/**
 * Burndown di uno sprint: ore residue ideali (linea retta dall'inizio alla scadenza) e reali
 * (totale stimato meno i task completati fino a quel giorno). Giorni futuri: solo l'ideale.
 */
export function burndown(sprint: Sprint, tasks: Task[], now = new Date()): BurndownPoint[] {
  const mine = tasks.filter((t) => !t.deletedAt && t.sprintId === sprint.id && t.status !== 'archived')
  if (!mine.length) return []
  const day = (d: Date) => dateKey(d)
  const firstCreated = mine.map((t) => t.createdAt.slice(0, 10)).sort()[0] ?? day(now)
  const start = new Date(`${sprint.startDate ?? firstCreated}T00:00:00`)
  let end = new Date(`${sprint.dueDate ?? day(new Date(start.getTime() + 13 * DAY_MS))}T00:00:00`)
  if (end < start) end = new Date(start.getTime() + 13 * DAY_MS)
  const days = Math.min(61, Math.round((end.getTime() - start.getTime()) / DAY_MS) + 1)
  const total = mine.reduce((sum, t) => sum + minutesOfTask(t), 0)
  const todayKey = day(now)
  return Array.from({ length: days }, (_, i) => {
    const date = day(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i))
    const doneByThen = mine
      .filter(
        (t) => (t.completed || t.status === 'done') && t.completedAt && day(new Date(t.completedAt)) <= date,
      )
      .reduce((sum, t) => sum + minutesOfTask(t), 0)
    return {
      date,
      ideal: days > 1 ? total * (1 - i / (days - 1)) : 0,
      actual: date <= todayKey ? total - doneByThen : null,
    }
  })
}
