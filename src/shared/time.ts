import { addDaysToKey, localDateKey } from './dates'
import { newId, nowIso } from './factories'
import type { Recurrence, Task, TimeEntry } from './types'

const MINUTE = 60_000

/** Minuti di un intervallo (cronometro in corso: fino a `now`). */
export const entryMinutes = (e: TimeEntry, now = new Date()): number =>
  Math.max(0, ((e.end ? new Date(e.end) : now).getTime() - new Date(e.start).getTime()) / MINUTE)

export const trackedMinutes = (task: Pick<Task, 'timeEntries'>, now = new Date()): number =>
  task.timeEntries.reduce((sum, e) => sum + entryMinutes(e, now), 0)

/** Da ore decimali scritte dall'utente («1,5», «2.25») a minuti; vuoto o non valido = null. */
export function hoursToMinutes(text: string): number | null {
  const t = text.trim().replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(t)) return null
  return Math.round(Number(t) * 60)
}

/** Da minuti a ore decimali per un campo («1,5»), al massimo due decimali. */
export const minutesToHours = (minutes: number | null): string =>
  minutes === null ? '' : String(Math.round((minutes / 60) * 100) / 100).replace('.', ',')

export const isRunning = (task: Pick<Task, 'timeEntries'>): boolean => task.timeEntries.some((e) => !e.end)

/** Chiude gli intervalli aperti del task. */
export function closeEntries(task: Task, at = nowIso()): Task {
  return isRunning(task)
    ? { ...task, timeEntries: task.timeEntries.map((e) => (e.end ? e : { ...e, end: at })) }
    : task
}

export function startEntry(task: Task, at = nowIso()): Task {
  if (isRunning(task)) return task
  return { ...task, timeEntries: [...task.timeEntries, { id: newId(), start: at, end: null }] }
}

/** "1h20", "45min", "2h". */
export function formatMinutes(minutes: number): string {
  const total = Math.round(minutes)
  const h = Math.floor(total / 60)
  const m = total % 60
  return h ? (m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`) : `${m}min`
}

/** "01:23:45" per il cronometro. */
export function formatClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`
}

const weekday = (key: string) => new Date(`${key}T00:00:00`).getDay()

/** Prossima scadenza della ricorrenza a partire da `base` (YYYY-MM-DD). */
export function nextRecurrenceDate(rule: Recurrence, base: string): string {
  const interval = Math.max(1, Math.round(rule.interval) || 1)
  if (rule.every === 'daily') {
    let next = addDaysToKey(base, interval)
    if (rule.workdaysOnly) while ([0, 6].includes(weekday(next))) next = addDaysToKey(next, 1)
    return next
  }
  if (rule.every === 'weekly') return addDaysToKey(base, 7 * interval)
  const d = new Date(`${base}T00:00:00`)
  const day = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + interval)
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(day, last))
  return localDateKey(d)
}

/**
 * Nuova occorrenza di un task ricorrente appena completato: stessa scheda "pulita"
 * (nessun tempo, commento o allegato) con scadenza successiva, mai nel passato.
 */
export function nextOccurrence(done: Task, today = localDateKey()): Task | null {
  if (!done.recurrence) return null
  let due = nextRecurrenceDate(done.recurrence, done.dueDate ?? today)
  for (let guard = 0; due < today && guard < 400; guard++) due = nextRecurrenceDate(done.recurrence, due)
  return {
    ...done,
    id: newId(),
    completed: false,
    completedAt: null,
    status: 'todo',
    dueDate: due,
    createdAt: nowIso(),
    updatedAt: null,
    subtasks: done.subtasks.map((s) => ({ ...s, id: newId(), completed: false, completedAt: null })),
    comments: [],
    attachments: [],
    timeEntries: [],
    deletedAt: null,
  }
}

export const RECURRENCE_LABEL = (r: Recurrence | null): string => {
  if (!r) return 'Non si ripete'
  const n = Math.max(1, r.interval)
  if (r.every === 'daily')
    return n === 1 ? (r.workdaysOnly ? 'Ogni giorno lavorativo' : 'Ogni giorno') : `Ogni ${n} giorni`
  if (r.every === 'weekly') return n === 1 ? 'Ogni settimana' : `Ogni ${n} settimane`
  return n === 1 ? 'Ogni mese' : `Ogni ${n} mesi`
}
