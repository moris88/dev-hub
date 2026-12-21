import { describe, expect, it } from 'vitest'
import {
  type CalendarEvent,
  DEFAULT_SETTINGS,
  getMonday,
  localDateTime,
} from '../src/shared/planner/scheduler'
import {
  agendaDays,
  daySummary,
  eventsInRange,
  monthGrid,
  rangeOf,
  viewOf,
} from '../src/shared/planner/views'
import type { WeekPlannerData } from '../src/shared/types'

const at = (day: number, hour: number, minute = 0, month = 11) =>
  localDateTime(new Date(2026, month, day, hour, minute))
const ev = (id: string, type: CalendarEvent['type'], start: string, end: string): CalendarEvent => ({
  id,
  title: id,
  type,
  source: 'manual',
  start,
  end,
})
const week = (events: CalendarEvent[]): WeekPlannerData => ({
  projects: [],
  events,
  declinedFixed: [],
  planAlerts: [],
  retrospective: { nextWeek: '' },
})

describe('viste del calendario', () => {
  it('la vista Riunioni nasconde i task; Task mostra le riunioni come occupate; Tutto mostra tutto', () => {
    const meeting = ev('m', 'MEETING', at(8, 10), at(8, 11))
    const task = ev('t', 'PROJECT_P1', at(8, 12), at(8, 13))
    const other = ev('c', 'CUSTOM', at(8, 14), at(8, 15))
    expect(viewOf('meetings', task)).toBe('hidden')
    expect(viewOf('meetings', meeting)).toBe('show')
    expect(viewOf('meetings', other)).toBe('occupied')
    expect(viewOf('tasks', meeting)).toBe('occupied')
    expect(viewOf('tasks', task)).toBe('show')
    expect(viewOf('all', other)).toBe('show')
  })

  it('il mese copre 42 giorni a partire da un lunedì', () => {
    const grid = monthGrid(new Date(2026, 11, 15))
    expect(grid).toHaveLength(42)
    expect(grid[0]?.getDay()).toBe(1)
    expect(rangeOf('month', new Date(2026, 11, 15), getMonday(new Date(2026, 11, 15))).to.getDate()).toBe(31)
  })

  it('eventsInRange include gli obbligatori anche senza settimana salvata', () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      fixedBlocks: [{ id: 'b1', day: 1, start: '09:00', end: '10:00', title: 'Stand-up' }],
    }
    const from = new Date(2026, 11, 7)
    const to = new Date(2026, 11, 13)
    const found = eventsInRange({}, settings, from, to)
    expect(found.some((event) => event.type === 'FIXED' && event.title === 'Stand-up')).toBe(true)
  })

  it('eventsInRange prende gli eventi salvati nel giorno richiesto e non altri', () => {
    const saved = ev('m', 'MEETING', at(9, 10), at(9, 11))
    const weeks = { '2026-12-07': week([saved]) }
    const found = eventsInRange(weeks, DEFAULT_SETTINGS, new Date(2026, 11, 9), new Date(2026, 11, 9))
    expect(found.map((event) => event.id)).toContain('m')
    expect(
      eventsInRange(weeks, DEFAULT_SETTINGS, new Date(2026, 11, 10), new Date(2026, 11, 10)).map((e) => e.id),
    ).not.toContain('m')
  })

  it('il riepilogo di un giorno conta riunioni e task occupati', () => {
    const events = [ev('m', 'MEETING', at(8, 10), at(8, 11)), ev('t', 'PROJECT_P2', at(8, 12), at(8, 13))]
    const summary = daySummary(events, 'all', DEFAULT_SETTINGS, new Date(2026, 11, 8))
    expect(summary.meetings).toBe(1)
    expect(summary.tasks).toBe(1)
    expect(summary.minutes).toBeGreaterThan(0)
  })

  it("l'agenda raggruppa per giorno e ordina per ora", () => {
    const events = [ev('late', 'MEETING', at(8, 15), at(8, 16)), ev('early', 'MEETING', at(8, 9), at(8, 10))]
    const days = agendaDays(events, 'all', new Date(2026, 11, 8), 2)
    expect(days[0]?.items.map((event) => event.id)).toEqual(['early', 'late'])
    expect(days[1]?.items).toHaveLength(0)
  })
})
