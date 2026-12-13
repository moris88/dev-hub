import { describe, expect, it } from 'vitest'
import { normalizeAttendees } from '../src/shared/attendees'
import { scheduleMeetingInWeeks } from '../src/shared/planner/meeting-schedule'
import { DEFAULT_SETTINGS } from '../src/shared/planner/scheduler'

describe('partecipanti del meeting', () => {
  it('tiene solo email valide, in minuscolo e senza doppioni', () => {
    expect(
      normalizeAttendees([' Mario@Esempio.IT ', 'mario@esempio.it', 'non-una-email', '', 42, 'laura@x.it']),
    ).toEqual(['mario@esempio.it', 'laura@x.it'])
  })

  it('non accetta valori che non sono una lista', () => {
    expect(normalizeAttendees('mario@esempio.it')).toEqual([])
    expect(normalizeAttendees(undefined)).toEqual([])
  })

  it('salva i partecipanti sull\u2019evento del Planner', () => {
    const result = scheduleMeetingInWeeks(
      {
        title: 'Riunione interna',
        from: '2026-12-14',
        start: '10:00',
        end: '11:00',
        attendees: ['a@x.it', 'B@x.it'],
      },
      { weeks: {}, settings: DEFAULT_SETTINGS, now: new Date('2026-12-01T09:00:00'), appProjectIds: [] },
    )
    const event = Object.values(result.weeks)
      .flatMap((week) => week.events)
      .find((item) => item.id === result.eventId)
    expect(event?.attendees).toEqual(['a@x.it', 'b@x.it'])
  })
})
