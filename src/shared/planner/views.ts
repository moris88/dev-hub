// Viste del calendario oltre la settimana (giorno, mese, agenda, ore per tipo): logica pura.
// Gli eventi di un intervallo nascono dalle settimane salvate più gli obbligatori generati dalle impostazioni.

import type { WeekPlannerData } from '../types'
import { frameEvents, occupiedMinutes, occupies } from './scheduleEngine'
import {
  addDays,
  type CalendarEvent,
  dateKey,
  getMonday,
  type KindFilter,
  type Settings,
  TASK_CREATE_TYPES,
  weekKey,
} from './scheduler'

export type CalendarMode = 'week' | 'day' | 'month' | 'agenda' | 'hours'

/** Come si mostra un evento nel filtro attivo: normale, solo come «Occupato», o nascosto. */
export type ViewVisibility = 'show' | 'occupied' | 'hidden'

/** Stessa regola della griglia settimanale: Riunioni nasconde i task; Task mostra le riunioni come occupate. */
export function viewOf(kind: KindFilter, event: CalendarEvent): ViewVisibility {
  if (kind === 'all') return 'show'
  if (kind === 'meetings')
    return TASK_CREATE_TYPES.includes(event.type) ? 'hidden' : event.type === 'CUSTOM' ? 'occupied' : 'show'
  return event.type === 'MEETING' || event.type === 'CUSTOM' ? 'occupied' : 'show'
}

/** Eventi che iniziano tra `from` e `to` (inclusi), con gli obbligatori di ogni settimana toccata. */
export function eventsInRange(
  weeks: Record<string, WeekPlannerData>,
  settings: Settings,
  from: Date,
  to: Date,
): CalendarEvent[] {
  const fromKey = dateKey(from)
  const toKey = dateKey(to)
  const found: CalendarEvent[] = []
  for (let monday = getMonday(from); monday <= to; monday = addDays(monday, 7)) {
    const data = weeks[weekKey(monday)]
    const frame = frameEvents(monday, settings, data?.declinedFixed ?? [], data?.fixedEdits)
    for (const event of [...frame, ...(data?.events ?? [])]) {
      const day = event.start.slice(0, 10)
      if (day >= fromKey && day <= toKey) found.push(event)
    }
  }
  return found
}

/** Intervallo visualizzato dalla vista: giorno, mese, agenda di due settimane, settimana per le ore. */
export function rangeOf(mode: CalendarMode, anchor: Date, weekStart: Date): { from: Date; to: Date } {
  if (mode === 'day') return { from: anchor, to: anchor }
  if (mode === 'month')
    return {
      from: new Date(anchor.getFullYear(), anchor.getMonth(), 1),
      to: new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0),
    }
  if (mode === 'agenda') return { from: anchor, to: addDays(anchor, 13) }
  return { from: weekStart, to: addDays(weekStart, 6) }
}

/** 42 giorni (sei settimane da lunedì) che coprono il mese dell'ancora. */
export function monthGrid(anchor: Date): Date[] {
  const start = getMonday(new Date(anchor.getFullYear(), anchor.getMonth(), 1))
  return Array.from({ length: 42 }, (_, index) => addDays(start, index))
}

/** Eventi visibili di un giorno, senza sfondi (festivi, pause) e senza quelli rifiutati. */
export function dayItems(events: CalendarEvent[], kind: KindFilter, key: string): CalendarEvent[] {
  return events
    .filter(
      (event) =>
        event.start.startsWith(key) && !event.display && !event.declined && viewOf(kind, event) !== 'hidden',
    )
    .sort((a, b) => a.start.localeCompare(b.start))
}

/** Riepilogo di un giorno per la vista mese: ore occupate, riunioni e task. */
export function daySummary(events: CalendarEvent[], kind: KindFilter, settings: Settings, day: Date) {
  const key = dateKey(day)
  const items = dayItems(events, kind, key)
  const occupying = items.filter(occupies)
  return {
    minutes: occupiedMinutes(occupying, settings),
    meetings: occupying.filter((event) => event.type === 'MEETING').length,
    tasks: occupying.filter((event) => TASK_CREATE_TYPES.includes(event.type)).length,
  }
}

/** Giorni consecutivi con i loro eventi visibili, per l'agenda. */
export function agendaDays(events: CalendarEvent[], kind: KindFilter, from: Date, count: number) {
  return Array.from({ length: count }, (_, index) => {
    const day = addDays(from, index)
    const key = dateKey(day)
    return { day, key, items: dayItems(events, kind, key) }
  })
}
