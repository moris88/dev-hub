import type { CalendarEvent } from './planner/scheduler'
import type { Priority, Sprint, Task } from './types'

/** Durata di un task senza stima (0,5 h), nel piano e nel confronto stima vs reale. */
export const DEFAULT_TASK_MINUTES = 30
/** Un task non viene spezzato in pezzi più piccoli di così (a meno che il pezzo lo completi). */
/** Pezzo minimo di un task in uno slot: 15 minuti, come l'unità minima del calendario. */
export const MIN_CHUNK_MINUTES = 15
/** Un task con scadenza entro questi giorni (o già scaduta) sale di una priorità. */
export const DUE_PROMOTION_DAYS = 3

const PRIORITY_RANK: Record<Priority, number> = { urgent: 0, high: 1, medium: 2, low: 3 }
/** Task che non si possono lavorare ora: non entrano nel piano né nei budget. */
const NOT_WORKABLE = new Set(['blocked', 'paused'])
const PROJECT_TYPES = new Set(['PROJECT_P1', 'PROJECT_P2', 'PROJECT_P3'])

const minutesOf = (e: Pick<CalendarEvent, 'start' | 'end'>) =>
  (new Date(e.end).getTime() - new Date(e.start).getTime()) / 60_000

const DAY_MS = 86_400_000
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

/**
 * Priorità effettiva per l'ordinamento: la scadenza vicina (o superata) promuove di un livello,
 * ma un task non scavalca mai gli urgenti e gli urgenti restano urgenti.
 */
export function effectiveRank(task: Task, now: Date): number {
  const base = PRIORITY_RANK[task.priority]
  if (base === 0 || !task.dueDate) return base
  const due = new Date(`${task.dueDate}T00:00:00`).getTime()
  const daysLeft = Math.round((due - startOfDay(now)) / DAY_MS)
  return daysLeft <= DUE_PROMOTION_DAYS ? Math.max(1, base - 1) : base
}

/** Ordine di lavoro: priorità effettiva, poi task già iniziati, poi scadenza e creazione. */
export function compareTasks(a: Task, b: Task, now: Date): number {
  return (
    effectiveRank(a, now) - effectiveRank(b, now) ||
    Number(b.status === 'progress') - Number(a.status === 'progress') ||
    (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') ||
    a.createdAt.localeCompare(b.createdAt)
  )
}

/** Task ancora da svolgere (non eliminati, non chiusi, non bloccati/in pausa, di uno sprint attivo o senza sprint). */
export function openTasksOf(projectId: string, tasks: Task[], sprints: Sprint[], now = new Date()): Task[] {
  const sprintById = new Map(sprints.map((s) => [s.id, s]))
  return tasks
    .filter((t) => {
      if (t.deletedAt || t.completed || t.status === 'done' || t.status === 'archived') return false
      if (NOT_WORKABLE.has(t.status)) return false
      if (t.projectId !== projectId) return false
      if (!t.sprintId) return true
      const sprint = sprintById.get(t.sprintId)
      return !!sprint && !sprint.deletedAt && sprint.status === 'active'
    })
    .sort((a, b) => compareTasks(a, b, now))
}

/** Minuti ancora da pianificare sui task aperti del progetto (base per il budget settimanale). */
export function remainingMinutes(projectId: string, tasks: Task[], sprints: Sprint[]): number {
  return openTasksOf(projectId, tasks, sprints).reduce(
    (sum, t) => sum + (t.estimateMinutes ?? DEFAULT_TASK_MINUTES),
    0,
  )
}

/** Un tratto di slot dedicato a un task. */
export interface SlotPart {
  task: Task
  /** Inizio in ms. */
  start: number
  minutes: number
  /** true se il task è stato fissato a mano sullo slot. */
  pinned: boolean
}

export interface OverflowTask {
  task: Task
  projectId: string
  /** Minuti che non entrano negli slot della settimana. */
  missingMinutes: number
}

export interface TaskPlan {
  /** id slot → task in ordine cronologico (uno o più). */
  bySlot: Map<string, SlotPart[]>
  /** Task che non entrano (del tutto o in parte) negli slot della settimana, i più prioritari per primi. */
  overflow: OverflowTask[]
}

interface QueueItem {
  task: Task
  left: number
}

/**
 * Distribuisce i task aperti sugli slot di progetto della settimana, senza salvare nulla:
 * - i task seguono l'ordine di priorità (con promozione per scadenza vicina);
 * - un blocco può contenere più task, uno dopo l'altro;
 * - un task lungo prosegue nei blocchi successivi finché non è finito, senza pezzi sotto MIN_CHUNK_MINUTES;
 * - un task fissato a mano (`taskId` sullo slot) occupa tutto lo slot e non viene spostato;
 * - ciò che non entra nella settimana finisce in `overflow`.
 * `projectIds` permette di includere progetti senza slot (tutto il loro lavoro risulta in overflow).
 */
export function planTasks(
  events: CalendarEvent[],
  tasks: Task[],
  sprints: Sprint[],
  options: { now?: Date; projectIds?: string[]; weekTasks?: Record<string, string[]> } = {},
): TaskPlan {
  const now = options.now ?? new Date()
  const bySlot = new Map<string, SlotPart[]>()
  const overflow: OverflowTask[] = []
  const taskById = new Map(tasks.map((t) => [t.id, t]))
  const slots = events
    .filter((e) => PROJECT_TYPES.has(e.type) && !e.declined && e.projectId)
    .sort((a, b) => a.start.localeCompare(b.start))

  const projectIds = new Set<string>([
    ...slots.map((e) => e.projectId as string),
    ...(options.projectIds ?? []),
  ])
  for (const projectId of projectIds) {
    // Con task scelti per la settimana valgono solo quelli, nell'ordine scelto; altrimenti tutti gli aperti.
    const open = openTasksOf(projectId, tasks, sprints, now)
    const picked = options.weekTasks?.[projectId]
    const chosen = picked?.length ? picked.flatMap((id) => open.filter((task) => task.id === id)) : open
    const queue: QueueItem[] = chosen.map((task) => ({
      task,
      left: task.estimateMinutes ?? DEFAULT_TASK_MINUTES,
    }))

    for (const slot of slots.filter((e) => e.projectId === projectId)) {
      const startMs = new Date(slot.start).getTime()
      const total = minutesOf(slot)
      const parts: SlotPart[] = []

      const explicit = slot.taskId ? taskById.get(slot.taskId) : undefined
      if (explicit && !explicit.deletedAt) {
        parts.push({ task: explicit, start: startMs, minutes: total, pinned: true })
        const entry = queue.find((q) => q.task.id === explicit.id)
        if (entry) entry.left -= total
        bySlot.set(slot.id, parts)
        continue
      }

      let used = 0
      while (used < total) {
        const room = total - used
        while (queue.length && (queue[0]?.left ?? 0) <= 0) queue.shift()
        const head = queue[0]
        if (!head) break
        // Il primo task della coda se il pezzo è sensato; altrimenti il primo che entra per intero.
        let pick = head.left <= room || room >= MIN_CHUNK_MINUTES ? head : undefined
        if (!pick) pick = queue.find((q) => q.left > 0 && q.left <= room)
        if (!pick) break
        const chunk = Math.min(pick.left, room)
        parts.push({ task: pick.task, start: startMs + used * 60_000, minutes: chunk, pinned: false })
        pick.left -= chunk
        used += chunk
      }
      if (parts.length) bySlot.set(slot.id, parts)
    }

    for (const q of queue) {
      if (q.left > 0) overflow.push({ task: q.task, projectId, missingMinutes: q.left })
    }
  }

  overflow.sort((a, b) => compareTasks(a.task, b.task, now))
  return { bySlot, overflow }
}
