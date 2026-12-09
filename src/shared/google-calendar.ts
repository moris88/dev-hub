import type { IcsEvent } from './ics'
import type { CalendarEvent } from './planner/scheduler'

/** Sincronizzazione (solo importazione) dei calendari Google tramite il loro indirizzo iCal segreto. */

export const GCAL_INTERVALS = [0, 15, 30, 60] as const
export type GcalInterval = (typeof GCAL_INTERVALS)[number]
export const GCAL_MAX_CALENDARS = 10
export const GCAL_MAX_BYTES = 30 * 1024 * 1024
/** Finestra importata: da 30 giorni fa a un anno avanti (il feed di Google contiene tutto lo storico). */
export const GCAL_PAST_DAYS = 30
export const GCAL_FUTURE_DAYS = 365
export const GCAL_TIMEOUT_MS = 20_000

/** Calendario visto dal renderer: l'URL segreto resta nel main. */
export interface GcalCalendar {
  id: string
  name: string
  enabled: boolean
}

export interface GcalState {
  enabled: boolean
  intervalMinutes: GcalInterval
  calendars: GcalCalendar[]
  lastSyncAt: string | null
  /** Errori dell'ultima sincronizzazione, uno per calendario. */
  lastErrors: string[]
  lastCount: number
  lastSkipped: number
}

export interface GcalCalendarInput {
  /** Assente per un calendario nuovo. */
  id?: string
  name: string
  enabled: boolean
  /** null = tieni l'URL già salvato (solo per un calendario esistente). */
  url: string | null
}

export interface GcalSyncResult {
  count: number
  skipped: number
  errors: string[]
}

export const DEFAULT_GCAL_STATE: GcalState = {
  enabled: false,
  intervalMinutes: 0,
  calendars: [],
  lastSyncAt: null,
  lastErrors: [],
  lastCount: 0,
  lastSkipped: 0,
}

/** null se l'indirizzo è un iCal di Google valido, altrimenti il motivo. */
export function icalUrlError(value: string): string | null {
  let url: URL
  try {
    url = new URL(value.trim())
  } catch {
    return 'Indirizzo non valido.'
  }
  if (url.protocol !== 'https:') return "L'indirizzo deve iniziare con https://."
  if (url.hostname !== 'calendar.google.com') return 'Sono accettati solo indirizzi di calendar.google.com.'
  if (!url.pathname.startsWith('/calendar/ical/') || !url.pathname.endsWith('.ics'))
    return "Usa l'«Indirizzo segreto in formato iCal» dalle impostazioni del calendario Google."
  return null
}

export const isGcalInterval = (value: unknown): value is GcalInterval =>
  GCAL_INTERVALS.includes(value as GcalInterval)

export function normalizeGcalState(raw: unknown): GcalState {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_GCAL_STATE }
  const v = raw as Record<string, unknown>
  const calendars = Array.isArray(v.calendars)
    ? v.calendars.flatMap((item): GcalCalendar[] => {
        if (!item || typeof item !== 'object') return []
        const c = item as Record<string, unknown>
        if (typeof c.id !== 'string' || !c.id) return []
        const name =
          typeof c.name === 'string' && c.name.trim() ? c.name.trim().slice(0, 80) : 'Google Calendar'
        return [{ id: c.id, name, enabled: c.enabled !== false }]
      })
    : []
  const strings = (x: unknown) =>
    Array.isArray(x) ? x.filter((e): e is string => typeof e === 'string') : []
  const count = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0)
  return {
    enabled: v.enabled === true,
    intervalMinutes: isGcalInterval(v.intervalMinutes) ? v.intervalMinutes : 0,
    calendars: calendars.slice(0, GCAL_MAX_CALENDARS),
    lastSyncAt: typeof v.lastSyncAt === 'string' ? v.lastSyncAt : null,
    lastErrors: strings(v.lastErrors),
    lastCount: count(v.lastCount),
    lastSkipped: count(v.lastSkipped),
  }
}

function hash(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0
  return h.toString(36)
}

/** Converte gli eventi letti dal feed in meeting di sola lettura; salta ricorrenti e durate non valide. */
export function icsToGcalEvents(
  calendarId: string,
  items: IcsEvent[],
  now = new Date(),
): { events: CalendarEvent[]; skipped: number } {
  const events: CalendarEvent[] = []
  let skipped = 0
  const from = now.getTime() - GCAL_PAST_DAYS * 86_400_000
  const to = now.getTime() + GCAL_FUTURE_DAYS * 86_400_000
  for (const item of items) {
    // Fuori finestra: non è un errore, semplicemente non serve al Planner.
    const start = new Date(item.start).getTime()
    if (start < from || start > to) continue
    if (item.recurring || item.end <= item.start) {
      skipped++
      continue
    }
    events.push({
      id: `gcal-${calendarId}-${hash(`${item.uid ?? item.title}|${item.start}`)}`,
      title: item.title,
      start: item.start,
      end: item.end,
      type: 'MEETING',
      source: 'manual',
      origin: 'google',
      meetLink: item.meetLink,
    })
  }
  return { events, skipped }
}

export function normalizeGcalEvents(raw: unknown): CalendarEvent[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((item): CalendarEvent[] => {
    if (!item || typeof item !== 'object') return []
    const e = item as Record<string, unknown>
    if (typeof e.id !== 'string' || typeof e.title !== 'string') return []
    if (typeof e.start !== 'string' || typeof e.end !== 'string' || e.end <= e.start) return []
    return [
      {
        id: e.id,
        title: e.title,
        start: e.start,
        end: e.end,
        type: 'MEETING',
        source: 'manual',
        origin: 'google',
        meetLink: typeof e.meetLink === 'string' && /^https?:\/\//.test(e.meetLink) ? e.meetLink : undefined,
      },
    ]
  })
}

/** Eventi Google che iniziano nella settimana [weekStart, weekStart + 7 giorni). */
export function gcalEventsInWeek(events: CalendarEvent[], weekStart: Date): CalendarEvent[] {
  const from = weekStart.getTime()
  const to = from + 7 * 86_400_000
  return events.filter((event) => {
    const start = new Date(event.start).getTime()
    return start >= from && start < to
  })
}
