import type { IcsEvent } from './ics'
import type { CalendarEvent } from './planner/scheduler'
import { addLocal, expandRule, parseRrule } from './recurrence'

/** Sincronizzazione (solo importazione) dei calendari Google tramite il loro indirizzo iCal segreto. */

export const GCAL_INTERVALS = [0, 15, 30, 60] as const
export type GcalInterval = (typeof GCAL_INTERVALS)[number]
export const GCAL_MAX_CALENDARS = 10
export const GCAL_MAX_BYTES = 30 * 1024 * 1024
/** Finestra importata: da oggi (mezzanotte) a un anno avanti. Il feed di Google contiene anche lo storico, che non serve. */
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

/**
 * Converte gli eventi letti dal feed in meeting di sola lettura. Le ricorrenze (RRULE) si espandono
 * nelle singole date della finestra; le occorrenze sostituite da un'eccezione (RECURRENCE-ID) si tolgono.
 * Salta solo ciò che non si può espandere (RDATE, regole non supportate, durate non valide).
 */
export function icsToGcalEvents(
  calendarId: string,
  items: IcsEvent[],
  now = new Date(),
  owner?: string,
): { events: CalendarEvent[]; skipped: number } {
  const events: CalendarEvent[] = []
  let skipped = 0
  const from = startOfDayMs(now)
  const to = now.getTime() + GCAL_FUTURE_DAYS * 86_400_000
  // Occorrenze di una serie che un'eccezione sostituisce: la serie non le deve più generare.
  const replaced = new Map<string, Set<string>>()
  for (const item of items) {
    if (!item.recurrenceId) continue
    const key = item.uid ?? item.title
    const set = replaced.get(key) ?? new Set<string>()
    set.add(item.recurrenceId)
    replaced.set(key, set)
  }
  const push = (item: IcsEvent, start: string, durationMs: number) => {
    events.push({
      id: `gcal-${calendarId}-${hash(`${item.uid ?? item.title}|${start}`)}`,
      title: item.title,
      start,
      end: addLocal(start, durationMs),
      type: 'MEETING',
      source: 'manual',
      origin: 'google',
      meetLink: item.meetLink,
    })
  }
  // Gli eventi che il proprietario del calendario ha rifiutato non si importano (né la serie, né le eccezioni).
  const me = owner?.toLowerCase()
  for (const item of items) {
    if (me && item.declinedBy?.includes(me)) continue
    const startMs = new Date(item.start).getTime()
    const durationMs = new Date(item.end).getTime() - startMs
    if (item.rdate || !(durationMs >= 0)) {
      skipped++
      continue
    }
    if (item.rrule) {
      const rule = parseRrule(item.rrule)
      if (!rule) {
        skipped++
        continue
      }
      const excluded = new Set([...(item.exdates ?? []), ...(replaced.get(item.uid ?? item.title) ?? [])])
      for (const start of expandRule(item.start, rule, from, to, excluded)) push(item, start, durationMs)
      continue
    }
    // Evento singolo (o eccezione di una serie): conta solo se cade nella finestra.
    if (startMs < from || startMs > to) continue
    push(item, item.start, durationMs)
  }
  return { events, skipped }
}

/** Indirizzo del proprietario del calendario, letto dal link iCal di Google (…/ical/<indirizzo>/…). */
export function icalOwnerOf(url: string): string | undefined {
  try {
    const segments = new URL(url).pathname.split('/')
    const index = segments.indexOf('ical')
    const raw = index >= 0 ? segments[index + 1] : undefined
    if (!raw) return undefined
    const owner = decodeURIComponent(raw).toLowerCase()
    return owner.includes('@') ? owner : undefined
  } catch {
    return undefined
  }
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

/** Inizio della giornata di `now` (mezzanotte locale), in millisecondi. */
export function startOfDayMs(now = new Date()): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
}

/** Tiene solo gli eventi che iniziano da oggi: quelli passati non si mostrano e non si salvano. */
export function gcalFromToday(events: CalendarEvent[], now = new Date()): CalendarEvent[] {
  const from = startOfDayMs(now)
  return events.filter((event) => new Date(event.start).getTime() >= from)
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
