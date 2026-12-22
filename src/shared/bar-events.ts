import type { BarEdge, Rect } from './bar'
import { type CalendarEvent, isAbsence } from './planner/scheduler'

/** Una riga del menu degli eventi di oggi. */
export interface TodayEvent {
  id: string
  title: string
  /** Orario di inizio e di fine «HH:mm»; vuoto se il dato non ha un orario. */
  start: string
  end: string
  /** Link della call, solo se è un URL https. */
  meetLink: string | null
}

const TIME = /^\d{2}:\d{2}$/

/** Minuti dalla mezzanotte di un orario «HH:mm»; null se non è un orario. */
export function minutesOf(hhmm: string): number | null {
  if (!TIME.test(hhmm)) return null
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

export interface NextEvent {
  title: string
  /** Minuti che mancano all'inizio (0 = adesso). */
  minutes: number
}

/** Il prossimo evento di oggi che non è ancora iniziato, rispetto all'orario `nowMinutes`. */
export function nextEventAfter(events: TodayEvent[], nowMinutes: number): NextEvent | null {
  for (const e of events) {
    const start = minutesOf(e.start)
    if (start !== null && start >= nowMinutes) return { title: e.title, minutes: start - nowMinutes }
  }
  return null
}

/**
 * Gli eventi del giorno, in ordine d'orario, senza quelli rifiutati, in sfondo, di assenza
 * (ferie, permessi, festivi) o importati da Google Calendar: il prossimo evento è solo quello del Planner.
 */
export function todayEvents(events: CalendarEvent[], day: string): TodayEvent[] {
  return events
    .filter(
      (e) =>
        e.start.startsWith(day) &&
        !e.declined &&
        e.display !== 'background' &&
        e.origin !== 'google' &&
        !isAbsence(e.type),
    )
    .sort((a, b) => a.start.localeCompare(b.start))
    .map((e) => {
      const start = e.start.slice(11, 16)
      const end = e.end.slice(11, 16)
      return {
        id: e.id,
        title: e.title.trim() || 'Senza titolo',
        start: TIME.test(start) ? start : '',
        end: TIME.test(end) ? end : '',
        meetLink: e.meetLink && /^https:\/\/\S+$/.test(e.meetLink) ? e.meetLink : null,
      }
    })
}

export const POPOVER_WIDTH = 340
const ROW_HEIGHT = 44
const POPOVER_PADDING = 12
const MIN_HEIGHT = 96
const MAX_HEIGHT = 440

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max)

/** Altezza di un menu adattata al suo contenuto: non sotto il minimo, non oltre il massimo o lo schermo. */
export function fitPopoverHeight(height: number, area: Rect): number {
  return clamp(Math.ceil(height), MIN_HEIGHT, Math.min(MAX_HEIGHT, area.height))
}

/**
 * Posizione del menu accanto alla barra, dal lato in cui sta la barra, dentro l'area utile dello schermo.
 * La riga «Apri il calendario» è sempre presente, quindi `rows` conta solo gli eventi.
 */
export function popoverRect(
  bar: Rect,
  edge: BarEdge,
  area: Rect,
  rows: number,
  pointer?: { x: number; y: number },
): Rect {
  const height = clamp(
    ROW_HEIGHT * (rows + 1) + POPOVER_PADDING,
    MIN_HEIGHT,
    Math.min(MAX_HEIGHT, area.height),
  )
  const width = Math.min(POPOVER_WIDTH, area.width)
  // Con il punto del clic (l'icona) il menu si centra sotto o sopra l'icona, o accanto alla sua altezza.
  const along = (center: number, size: number, start: number, end: number) =>
    center - size / 2 < start ? start : center + size / 2 > end ? end - size : center - size / 2
  // Dal lato della barra; poi si riporta dentro l'area utile (il menu non esce dallo schermo).
  const side =
    edge === 'top'
      ? {
          x: pointer ? along(pointer.x, width, area.x, area.x + area.width) : bar.x,
          y: bar.y + bar.height,
        }
      : edge === 'bottom'
        ? {
            x: pointer ? along(pointer.x, width, area.x, area.x + area.width) : bar.x,
            y: bar.y - height,
          }
        : edge === 'left'
          ? {
              x: bar.x + bar.width,
              y: pointer ? along(pointer.y, height, area.y, area.y + area.height) : bar.y,
            }
          : {
              x: bar.x - width,
              y: pointer ? along(pointer.y, height, area.y, area.y + area.height) : bar.y,
            }
  return {
    x: clamp(side.x, area.x, area.x + area.width - width),
    y: clamp(side.y, area.y, area.y + area.height - height),
    width,
    height,
  }
}
