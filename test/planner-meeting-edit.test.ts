import { describe, expect, it } from 'vitest'
import { rescheduleMeeting } from '../src/shared/planner/meeting-schedule'
import {
  type CalendarEvent,
  DEFAULT_SETTINGS,
  getMonday,
  localDateTime,
  weekKey,
} from '../src/shared/planner/scheduler'
import type { WeekPlannerData } from '../src/shared/types'

// Lunedì 7 dicembre 2026; «oggi» è il 1 dicembre, quindi la settimana è corrente e modificabile.
const monday = getMonday(new Date(2026, 11, 7, 12))
const key = weekKey(monday)
const now = new Date(2026, 11, 1, 9)
const at = (day: number, hour: number, minute = 0) => localDateTime(new Date(2026, 11, day, hour, minute))

const meeting: CalendarEvent = {
  id: 'meeting-1',
  title: 'Call cliente',
  type: 'MEETING',
  source: 'manual',
  start: at(8, 10),
  end: at(8, 11),
}

const week = (events: CalendarEvent[]): WeekPlannerData => ({
  projects: [],
  events,
  declinedFixed: [],
  planAlerts: [],
  retrospective: { nextWeek: '' },
})

const input = {
  title: 'Call cliente',
  from: '2026-12-08',
  start: '15:00',
  end: '16:00',
}

describe('modifica di un meeting programmato', () => {
  it('sposta il meeting nel nuovo orario e toglie quello vecchio', () => {
    const result = rescheduleMeeting(
      input,
      { weeks: { [key]: week([meeting]) }, settings: DEFAULT_SETTINGS, now, appProjectIds: [] },
      key,
      meeting.id,
    )
    expect(result.eventId).not.toBeNull()
    const events = result.weeks[key]?.events ?? []
    const meetings = events.filter((event) => event.type === 'MEETING')
    expect(meetings).toHaveLength(1)
    expect(meetings[0]?.start).toBe(at(8, 15))
    expect(meetings[0]?.end).toBe(at(8, 16))
    expect(events.some((event) => event.id === meeting.id)).toBe(false)
    expect(result.messages[0]).toBe('Meeting aggiornato.')
  })

  it('con un orario non valido non cambia nulla', () => {
    const weeks = { [key]: week([meeting]) }
    const result = rescheduleMeeting(
      { ...input, start: '16:00', end: '15:00' },
      { weeks, settings: DEFAULT_SETTINGS, now, appProjectIds: [] },
      key,
      meeting.id,
    )
    expect(result.eventId).toBeNull()
    expect(result.weeks).toBe(weeks)
  })

  it('se il meeting non esiste lo segnala', () => {
    const result = rescheduleMeeting(
      input,
      { weeks: { [key]: week([]) }, settings: DEFAULT_SETTINGS, now, appProjectIds: [] },
      key,
      'inesistente',
    )
    expect(result.eventId).toBeNull()
    expect(result.messages).toEqual(['Meeting non trovato.'])
  })
})
