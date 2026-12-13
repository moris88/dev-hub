// Inserimento di un meeting nel Planner: unica logica usata sia dal Calendario sia dalla sezione Riunioni.
// Puro: riceve le settimane e restituisce quelle nuove; chi chiama le salva.

import { normalizeAttendees } from '../attendees'
import { isInvalidMeetLink, normalizeMeetLink } from '../meet-link'
import type { WeekPlannerData } from '../types'
import { displaceCustom, frameEvents, validateManual } from './scheduleEngine'
import {
  addDays,
  atTime,
  type CalendarEvent,
  getMonday,
  isWorkingDay,
  localDateTime,
  type Settings,
  weekKey,
  weekLockTime,
} from './scheduler'

export interface MeetingInput {
  title: string
  /** Progetto dell'app (id di Project) oppure vuoto per un meeting generico. */
  projectId?: string
  /** Data di inizio, AAAA-MM-GG. */
  from: string
  /** Orari HH:MM. */
  start: string
  end: string
  meetLink?: string
  /** Email dei colleghi invitati, dalla rubrica. */
  attendees?: string[]
  /** Ripetizioni settimanali oltre la prima (0 = una sola volta). */
  repeatWeeks?: number
}

export interface MeetingScheduleContext {
  weeks: Record<string, WeekPlannerData>
  settings: Settings
  now: Date
  /** Id dei progetti dell'app non archiviati né eliminati. */
  appProjectIds: string[]
}

export interface MeetingScheduleResult {
  /** Tutte le settimane, con i nuovi eventi già inseriti (uguale all'input se niente è stato aggiunto). */
  weeks: Record<string, WeekPlannerData>
  /** Messaggi per l'utente: esito e motivi degli eventuali giorni saltati. */
  messages: string[]
  /** Id del primo evento inserito, o null se non ne è stato inserito nessuno. */
  eventId: string | null
}

const emptyWeek = (): WeekPlannerData => ({
  projects: [],
  events: [],
  declinedFixed: [],
  planAlerts: [],
  retrospective: { nextWeek: '' },
})

/** Inserisce il meeting in ogni data della serie, saltando i giorni non validi con un motivo. */
export function scheduleMeetingInWeeks(
  input: MeetingInput,
  ctx: MeetingScheduleContext,
): MeetingScheduleResult {
  const { settings, now } = ctx
  const weeks = { ...ctx.weeks }
  const fail = (message: string): MeetingScheduleResult => ({
    weeks: ctx.weeks,
    messages: [message],
    eventId: null,
  })

  const first = new Date(`${input.from}T00:00`)
  if (Number.isNaN(first.getTime())) return fail('Data non valida.')
  if (input.end <= input.start) return fail("L'ora di fine deve essere successiva a quella di inizio.")
  if (input.meetLink && isInvalidMeetLink(input.meetLink)) return fail('Link della call non valido.')

  const currentMonday = getMonday(now)
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const projectId = input.projectId || undefined
  // Il progetto di partenza è quello della settimana della data scelta: nelle altre settimane si ritrova per id o per nome.
  const sourceWeek = weeks[weekKey(getMonday(first))] ?? emptyWeek()
  const sourceProject = sourceWeek.projects.find((item) => item.id === projectId)
  // Progetto dell'app non in priorità: il meeting lo collega direttamente (id del progetto dell'app).
  const appProjectId = sourceProject?.linkedProjectId ?? ctx.appProjectIds.find((id) => id === projectId)

  const messages: string[] = []
  let added = 0
  let eventId: string | null = null
  for (let index = 0; index <= (input.repeatWeeks ?? 0); index += 1) {
    const day = addDays(first, index * 7)
    const label = day.toLocaleDateString('it-IT', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
    })
    if (day < todayStart) {
      messages.push(`${label}: giorno già passato.`)
      continue
    }
    if (!isWorkingDay(settings, day)) {
      messages.push(`${label}: giorno non lavorativo o festivo, saltato.`)
      continue
    }
    const monday = getMonday(day)
    const key = weekKey(monday)
    if (monday <= currentMonday && now >= weekLockTime(settings, currentMonday)) {
      messages.push(`${label}: la settimana è chiusa.`)
      continue
    }
    const data = weeks[key] ?? emptyWeek()
    const linked = sourceProject
      ? (data.projects.find((item) => item.id === sourceProject.id) ??
        data.projects.find(
          (item) => item.name === sourceProject.name && item.priority === sourceProject.priority,
        ))
      : undefined
    if (sourceProject && !linked && !appProjectId)
      messages.push(
        `${label}: il progetto "${sourceProject.name}" non è in questa settimana, meeting generico.`,
      )
    const event: CalendarEvent = {
      id: `meeting-${crypto.randomUUID()}`,
      title: input.title,
      type: 'MEETING',
      source: 'manual',
      projectId: linked?.id ?? appProjectId,
      meetLink: normalizeMeetLink(input.meetLink ?? ''),
      attendees: normalizeAttendees(input.attendees),
      start: localDateTime(atTime(day, input.start)),
      end: localDateTime(atTime(day, input.end)),
    }
    const weekFrame = frameEvents(monday, settings, data.declinedFixed)
    const error = validateManual(event, [...weekFrame, ...data.events], settings)
    if (error) {
      messages.push(`${label}: ${error}`)
      continue
    }
    const result = displaceCustom(event, [...data.events, event], weekFrame, settings, monday, now)
    weeks[key] = { ...data, events: result.events }
    messages.push(...result.messages)
    eventId ??= event.id
    added += 1
  }

  if (!added)
    return {
      weeks: ctx.weeks,
      messages: messages.length ? messages : ['Nessun meeting inserito.'],
      eventId: null,
    }
  return {
    weeks,
    messages: [`Meeting inserito in ${added} ${added === 1 ? 'giorno' : 'giorni'}.`, ...messages],
    eventId,
  }
}
