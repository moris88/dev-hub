import { describe, expect, it } from 'vitest'
import {
  gcalEventsInWeek,
  icalUrlError,
  icsToGcalEvents,
  normalizeGcalEvents,
  normalizeGcalState,
} from '../src/shared/google-calendar'
import { parseIcs } from '../src/shared/ics'

const NOW = new Date(2026, 11, 9)

const ICS = `BEGIN:VCALENDAR
BEGIN:VEVENT
UID:a@google.com
DTSTART:20261209T090000
DTEND:20261209T100000
SUMMARY:Stand-up
URL:https://meet.google.com/abc
END:VEVENT
BEGIN:VEVENT
UID:b@google.com
DTSTART:20261210T090000
DTEND:20261210T093000
RRULE:FREQ=WEEKLY
SUMMARY:Ricorrente
END:VEVENT
BEGIN:VEVENT
UID:c@google.com
DTSTART;VALUE=DATE:20261211
SUMMARY:Giornata intera
END:VEVENT
END:VCALENDAR`

describe('icalUrlError', () => {
  it('accetta solo indirizzi iCal https di calendar.google.com', () => {
    expect(
      icalUrlError('https://calendar.google.com/calendar/ical/x%40gmail.com/private-abc/basic.ics'),
    ).toBeNull()
    expect(icalUrlError('http://calendar.google.com/calendar/ical/x/basic.ics')).not.toBeNull()
    expect(icalUrlError('https://evil.com/calendar/ical/x/basic.ics')).not.toBeNull()
    expect(icalUrlError('https://calendar.google.com/calendar/u/0/r')).not.toBeNull()
    expect(icalUrlError('non un url')).not.toBeNull()
  })
})

describe('icsToGcalEvents', () => {
  it('importa gli eventi singoli e ignora i ricorrenti', () => {
    const { events, skipped } = icsToGcalEvents('cal1', parseIcs(ICS), NOW)
    expect(events).toHaveLength(1)
    expect(skipped).toBe(1)
    expect(events[0]).toMatchObject({
      title: 'Stand-up',
      type: 'MEETING',
      origin: 'google',
      meetLink: 'https://meet.google.com/abc',
    })
    expect(events[0]?.id.startsWith('gcal-cal1-')).toBe(true)
  })

  it('dà id stabili tra due sincronizzazioni', () => {
    const a = icsToGcalEvents('cal1', parseIcs(ICS), NOW).events[0]?.id
    const b = icsToGcalEvents('cal1', parseIcs(ICS), NOW).events[0]?.id
    expect(a).toBe(b)
  })
})

describe('normalizzazione', () => {
  it('scarta valori non validi dello stato', () => {
    const state = normalizeGcalState({
      enabled: true,
      intervalMinutes: 7,
      calendars: [{ id: 'x' }, { name: 'senza id' }],
    })
    expect(state.intervalMinutes).toBe(0)
    expect(state.calendars).toEqual([{ id: 'x', name: 'Google Calendar', enabled: true }])
    expect(normalizeGcalState(null).enabled).toBe(false)
  })

  it('scarta eventi malformati e link non http', () => {
    const events = normalizeGcalEvents([
      {
        id: 'a',
        title: 'ok',
        start: '2026-12-09T09:00:00',
        end: '2026-12-09T10:00:00',
        meetLink: 'javascript:x',
      },
      { id: 'b', title: 'fine prima', start: '2026-12-09T10:00:00', end: '2026-12-09T09:00:00' },
      'rotto',
    ])
    expect(events).toHaveLength(1)
    expect(events[0]?.meetLink).toBeUndefined()
  })
})

describe('gcalEventsInWeek', () => {
  it('tiene solo gli eventi della settimana', () => {
    const events = normalizeGcalEvents([
      { id: 'a', title: 'dentro', start: '2026-12-09T09:00:00', end: '2026-12-09T10:00:00' },
      { id: 'b', title: 'fuori', start: '2026-12-15T09:00:00', end: '2026-12-15T10:00:00' },
    ])
    expect(gcalEventsInWeek(events, new Date(2026, 11, 7)).map((e) => e.id)).toEqual(['a'])
  })
})

describe('finestra temporale', () => {
  it('ignora gli eventi troppo vecchi o troppo lontani', () => {
    const items = parseIcs(ICS)
    expect(icsToGcalEvents('c', items, new Date(2028, 0, 1)).events).toEqual([])
    expect(icsToGcalEvents('c', items, new Date(2025, 0, 1)).events).toEqual([])
  })
})
