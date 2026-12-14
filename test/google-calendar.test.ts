import { describe, expect, it } from 'vitest'
import {
  gcalEventsInWeek,
  gcalFromToday,
  icalOwnerOf,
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
  it('importa gli eventi singoli ed espande le ricorrenze nella finestra', () => {
    const { events, skipped } = icsToGcalEvents('cal1', parseIcs(ICS), NOW)
    // Stand-up + 52 occorrenze settimanali (dal 10/12/2026 fino a prima della fine della finestra).
    expect(events.filter((e) => e.title === 'Ricorrente')).toHaveLength(52)
    expect(skipped).toBe(0)
    expect(events.find((e) => e.title === 'Stand-up')).toMatchObject({
      title: 'Stand-up',
      type: 'MEETING',
      origin: 'google',
      meetLink: 'https://meet.google.com/abc',
    })
    expect(events.every((e) => e.id.startsWith('gcal-cal1-'))).toBe(true)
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
  it('limita le ricorrenze alla finestra, senza eventi fuori', () => {
    const items = parseIcs(ICS)
    const at = new Date(2028, 0, 1)
    const from = new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime()
    const to = at.getTime() + 365 * 86_400_000
    const { events } = icsToGcalEvents('c', items, at)
    expect(events.length).toBeGreaterThan(0)
    for (const e of events) {
      const t = new Date(e.start).getTime()
      expect(t >= from && t <= to).toBe(true)
    }
  })
})

describe('solo eventi da oggi', () => {
  it('scarta gli eventi di ieri e tiene quelli di oggi', () => {
    const now = new Date(2026, 11, 9, 15, 30)
    const base = {
      title: 'x',
      end: '2026-12-31T23:00:00',
      type: 'MEETING' as const,
      source: 'manual' as const,
      origin: 'google' as const,
    }
    const kept = gcalFromToday(
      [
        { ...base, id: 'ieri', start: '2026-12-08T10:00:00' },
        { ...base, id: 'oggi-mattina', start: '2026-12-09T08:00:00' },
        { ...base, id: 'domani', start: '2026-12-10T09:00:00' },
      ],
      now,
    )
    expect(kept.map((e) => e.id)).toEqual(['oggi-mattina', 'domani'])
  })
})

describe('eventi rifiutati', () => {
  const OWNER = 'mario.rossi@gmail.com'
  const ev = (uid: string, attendee: string, extra: string[] = []) =>
    [
      'BEGIN:VEVENT',
      `UID:${uid}`,
      'DTSTART:20261210T090000',
      'DTEND:20261210T100000',
      `SUMMARY:${uid}`,
      `ATTENDEE;CN=Io;PARTSTAT=${attendee}:mailto:${OWNER}`,
      ...extra,
      'END:VEVENT',
    ].join('\r\n')
  const feed = (...events: string[]) => `BEGIN:VCALENDAR\r\n${events.join('\r\n')}\r\nEND:VCALENDAR`

  it('non importa gli eventi che il proprietario ha rifiutato', () => {
    const items = parseIcs(feed(ev('no', 'DECLINED'), ev('si', 'ACCEPTED')))
    const { events } = icsToGcalEvents('c', items, NOW, OWNER)
    expect(events.map((e) => e.title)).toEqual(['si'])
  })

  it('tiene gli eventi rifiutati da altri invitati', () => {
    const other = [
      'BEGIN:VEVENT',
      'UID:altro',
      'DTSTART:20261210T090000',
      'DTEND:20261210T100000',
      'SUMMARY:altro',
      'ATTENDEE;PARTSTAT=DECLINED:mailto:collega@x.it',
      'END:VEVENT',
    ].join('\r\n')
    const { events } = icsToGcalEvents('c', parseIcs(feed(other)), NOW, OWNER)
    expect(events).toHaveLength(1)
  })

  it('senza indirizzo del proprietario non filtra nulla', () => {
    const { events } = icsToGcalEvents('c', parseIcs(feed(ev('no', 'DECLINED'))), NOW)
    expect(events).toHaveLength(1)
  })

  it('una serie rifiutata non si importa, né le sue occorrenze', () => {
    const series = ev('serie', 'DECLINED', ['RRULE:FREQ=WEEKLY;COUNT=3'])
    const { events } = icsToGcalEvents('c', parseIcs(feed(series)), NOW, OWNER)
    expect(events).toEqual([])
  })

  it('legge l\u2019indirizzo del proprietario dal link iCal', () => {
    expect(
      icalOwnerOf('https://calendar.google.com/calendar/ical/Mario.Rossi%40gmail.com/private-abc/basic.ics'),
    ).toBe('mario.rossi@gmail.com')
    expect(icalOwnerOf('https://calendar.google.com/calendar/ical/cal123/basic.ics')).toBeUndefined()
  })
})
