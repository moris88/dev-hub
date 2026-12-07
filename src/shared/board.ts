import type { CalendarEvent } from './planner/scheduler'
import type { MailMessage, Note, Task } from './types'

/** Posizione e misura di un post-it sulla bacheca (pixel). */
export interface BoardRect {
  x: number
  y: number
  w: number
  h: number
}

export type BoardLayout = Record<string, BoardRect>

export const MIN_W = 150
export const MIN_H = 110
export const DEFAULT_W = 220
export const DEFAULT_H = 170
const GAP = 16

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** Tiene dentro la bacheca e sopra le misure minime. */
export function clampRect(r: BoardRect, width: number, height: number): BoardRect {
  const w = Math.min(Math.max(MIN_W, r.w), Math.max(MIN_W, width))
  const h = Math.min(Math.max(MIN_H, r.h), Math.max(MIN_H, height))
  return {
    w,
    h,
    x: Math.min(Math.max(0, r.x), Math.max(0, width - w)),
    y: Math.min(Math.max(0, r.y), Math.max(0, height - h)),
  }
}

/** Posto iniziale in una griglia ordinata: i nuovi post-it non si sovrappongono. */
export function defaultRect(index: number, width: number): BoardRect {
  const perRow = Math.max(1, Math.floor((width - GAP) / (DEFAULT_W + GAP)))
  const col = index % perRow
  const row = Math.floor(index / perRow)
  return { x: GAP + col * (DEFAULT_W + GAP), y: GAP + row * (DEFAULT_H + GAP), w: DEFAULT_W, h: DEFAULT_H }
}

/** Layout salvato (file vecchi o modificati a mano): le voci non valide si scartano. */
export function normalizeLayout(raw: unknown): BoardLayout {
  const out: BoardLayout = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    const r = v as Partial<Record<keyof BoardRect, unknown>> | null
    const x = num(r?.x)
    const y = num(r?.y)
    const w = num(r?.w)
    const h = num(r?.h)
    if (x !== null && y !== null && w !== null && h !== null) out[id] = { x, y, w, h }
  }
  return out
}

/** Sposta di (dx, dy) tenendo il post-it nella bacheca. */
export const moveRect = (r: BoardRect, dx: number, dy: number, width: number, height: number): BoardRect =>
  clampRect({ ...r, x: r.x + dx, y: r.y + dy }, width, height)

/** Ridimensiona dall'angolo in basso a destra. */
export const resizeRect = (
  r: BoardRect,
  dx: number,
  dy: number,
  width: number,
  height: number,
): BoardRect => ({
  ...r,
  w: Math.max(MIN_W, Math.min(r.w + dx, width - r.x)),
  h: Math.max(MIN_H, Math.min(r.h + dy, height - r.y)),
})

/** Dà a ogni post-it un posto: quello salvato (riportato nei limiti) o il primo libero della griglia. */
export function placeNotes(ids: string[], layout: BoardLayout, width: number, height: number): BoardLayout {
  const out: BoardLayout = {}
  let free = 0
  for (const id of ids) {
    const saved = layout[id]
    out[id] = saved ? clampRect(saved, width, height) : clampRect(defaultRect(free++, width), width, height)
  }
  return out
}

const keyOf = (iso: string) => iso.slice(0, 10)

/** Task di oggi e quelli scaduti, i più urgenti prima. */
export function todaysTasks(tasks: Task[], today: string): Task[] {
  return tasks
    .filter(
      (t) =>
        !t.deletedAt && !t.completed && t.status !== 'archived' && t.dueDate && keyOf(t.dueDate) <= today,
    )
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? '') || a.title.localeCompare(b.title))
}

/** Giorno locale ('YYYY-MM-DD') di un istante ISO. */
export function localDayKey(iso: string): string {
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Eventi del calendario di oggi (non rifiutati, senza sfondi), in ordine di orario. `day` = 'YYYY-MM-DD' locale. */
export function todaysEvents(events: CalendarEvent[], day: string): CalendarEvent[] {
  return events
    .filter((e) => !e.declined && e.display !== 'background' && localDayKey(e.start) === day)
    .sort((a, b) => a.start.localeCompare(b.start))
}

/** Email ricevute nel giorno `day` ('YYYY-MM-DD' locale), dalla più recente. Solo posta in arrivo, non nel cestino. */
export function todaysMail(messages: MailMessage[], day: string): MailMessage[] {
  return messages
    .filter((m) => !m.deletedAt && m.direction === 'in' && localDayKey(m.receivedAt) === day)
    .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
}

/** Post-it sulla bacheca: solo quelli con scadenza e non nel cestino, dal più vicino. */
export function boardNotes(notes: Note[]): Note[] {
  return notes
    .filter((n) => !n.deletedAt && n.dueDate)
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
}

export type DueState = 'overdue' | 'today' | 'soon' | 'later'

/** Stato di una scadenza rispetto a oggi: serve a colorare il bordo del post-it. */
export function dueState(due: string, today: string): DueState {
  const d = keyOf(due)
  if (d < today) return 'overdue'
  if (d === today) return 'today'
  const diff = (Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000
  return diff <= 3 ? 'soon' : 'later'
}

/** Eventi di oggi in programma (non ancora finiti) ed effettuati (già finiti) rispetto a `now`. */
export function eventCounts(events: CalendarEvent[], now: Date): { planned: number; done: number } {
  const t = now.getTime()
  let planned = 0
  for (const e of events) {
    if (Date.parse(e.end) >= t) planned++
  }
  return { planned, done: events.length - planned }
}

/** Task con scadenza oggi: chiusi, aperti e, tra gli aperti, quelli da fare (backlog o da fare). */
export function taskCounts(tasks: Task[], day: string): { closed: number; open: number; todo: number } {
  let closed = 0
  let open = 0
  let todo = 0
  for (const t of tasks) {
    if (t.deletedAt || !t.dueDate || keyOf(t.dueDate) !== day) continue
    if (t.completed || t.status === 'done' || t.status === 'archived') {
      closed++
      continue
    }
    open++
    if (t.status === 'todo' || t.status === 'backlog') todo++
  }
  return { closed, open, todo }
}
