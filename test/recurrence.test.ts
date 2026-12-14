import { describe, expect, it } from 'vitest'
import { icsToGcalEvents } from '../src/shared/google-calendar'
import { parseIcs } from '../src/shared/ics'
import { expandRule, parseRrule } from '../src/shared/recurrence'

const FROM = new Date(2026, 0, 1).getTime()
const TO = new Date(2026, 11, 31).getTime()
const _NONE = new Set<string>()

function occurrences(start: string, rrule: string, exdates: string[] = [], to = TO): string[] {
  const rule = parseRrule(rrule)
  if (!rule) throw new Error(`regola non valida: ${rrule}`)
  return expandRule(start, rule, FROM, to, new Set(exdates))
}

describe('parseRrule', () => {
  it('accetta le regole comuni e rifiuta quelle non supportate', () => {
    expect(parseRrule('FREQ=WEEKLY;BYDAY=MO,WE')).toMatchObject({
      freq: 'WEEKLY',
      interval: 1,
      byDay: [{ day: 1 }, { day: 3 }],
    })
    expect(parseRrule('FREQ=DAILY;INTERVAL=2;COUNT=5')).toMatchObject({
      interval: 2,
      count: 5,
    })
    expect(parseRrule('FREQ=HOURLY')).toBeNull()
    expect(parseRrule('FREQ=MONTHLY;BYDAY=1MO')).not.toBeNull()
    expect(parseRrule('FREQ=YEARLY;BYMONTH=3')).not.toBeNull()
    expect(parseRrule('FREQ=WEEKLY;BYDAY=2MO')).toBeNull()
  })
})

describe('regole comuni di Google', () => {
  it('giorni feriali: solo lunedì-venerdì', () => {
    const got = occurrences(
      '2026-01-05T09:00:00',
      'FREQ=DAILY;BYDAY=MO,TU,WE,TH,FR',
      [],
      new Date(2026, 0, 13, 23, 59).getTime(),
    )
    expect(got).toEqual([
      '2026-01-05T09:00:00',
      '2026-01-06T09:00:00',
      '2026-01-07T09:00:00',
      '2026-01-08T09:00:00',
      '2026-01-09T09:00:00',
      '2026-01-12T09:00:00',
      '2026-01-13T09:00:00',
    ])
  })

  it('mensile con posizione nel mese: secondo martedì e ultimo venerdì', () => {
    // 2026-01-13 è il secondo martedì di gennaio; 2026-01-30 è l'ultimo venerdì.
    expect(
      occurrences('2026-01-13T18:00:00', 'FREQ=MONTHLY;BYDAY=2TU', [], new Date(2026, 1, 28).getTime()),
    ).toEqual(['2026-01-13T18:00:00', '2026-02-10T18:00:00'])
    expect(
      occurrences('2026-01-30T18:00:00', 'FREQ=MONTHLY;BYDAY=-1FR', [], new Date(2026, 1, 28).getTime()),
    ).toEqual(['2026-01-30T18:00:00', '2026-02-27T18:00:00'])
  })

  it('annuale con mesi indicati nello stesso giorno', () => {
    expect(
      occurrences('2026-03-15T08:00:00', 'FREQ=YEARLY;BYMONTH=3,9', [], new Date(2026, 11, 31).getTime()),
    ).toEqual(['2026-03-15T08:00:00', '2026-09-15T08:00:00'])
  })

  it('regole non supportate restano fuori: giorni numerati su base settimanale, BYSETPOS', () => {
    expect(parseRrule('FREQ=WEEKLY;BYDAY=2MO')).toBeNull()
    expect(parseRrule('FREQ=MONTHLY;BYSETPOS=-1')).toBeNull()
    expect(parseRrule('FREQ=YEARLY;BYDAY=1MO')).toBeNull()
  })
})

describe('expandRule', () => {
  it('giornaliera con intervallo', () => {
    expect(
      occurrences('2026-01-05T09:00:00', 'FREQ=DAILY;INTERVAL=2', [], new Date(2026, 0, 10).getTime()),
    ).toEqual(['2026-01-05T09:00:00', '2026-01-07T09:00:00', '2026-01-09T09:00:00'])
  })

  it('settimanale nei giorni indicati', () => {
    const got = occurrences(
      '2026-01-05T10:00:00',
      'FREQ=WEEKLY;BYDAY=MO,FR',
      [],
      new Date(2026, 0, 12, 23, 59).getTime(),
    )
    expect(got).toEqual(['2026-01-05T10:00:00', '2026-01-09T10:00:00', '2026-01-12T10:00:00'])
  })

  it('rispetta COUNT contando dalla prima occorrenza', () => {
    expect(occurrences('2026-01-05T10:00:00', 'FREQ=WEEKLY;COUNT=3')).toHaveLength(3)
  })

  it('rispetta UNTIL (anche in UTC)', () => {
    expect(occurrences('2026-01-05T10:00:00', 'FREQ=WEEKLY;UNTIL=20260120', [], TO)).toHaveLength(3)
  })

  it('toglie le date di EXDATE', () => {
    const got = occurrences('2026-01-05T10:00:00', 'FREQ=WEEKLY;COUNT=3', ['2026-01-12T10:00:00'])
    expect(got).toEqual(['2026-01-05T10:00:00', '2026-01-19T10:00:00'])
  })

  it('mensile salta i mesi in cui il giorno non esiste', () => {
    const got = occurrences('2026-01-31T08:00:00', 'FREQ=MONTHLY', [], new Date(2026, 3, 30).getTime())
    expect(got).toEqual(['2026-01-31T08:00:00', '2026-03-31T08:00:00'])
  })

  it('annuale nella stessa data', () => {
    expect(occurrences('2024-02-29T08:00:00', 'FREQ=YEARLY', [], new Date(2026, 11, 31).getTime())).toEqual(
      [],
    )
    expect(occurrences('2026-06-15T08:00:00', 'FREQ=YEARLY')).toEqual(['2026-06-15T08:00:00'])
  })
})

describe('icsToGcalEvents con eccezioni', () => {
  it('l\u2019eccezione sostituisce la sua occorrenza e non duplica la serie', () => {
    const ics = [
      'BEGIN:VEVENT',
      'UID:serie@google.com',
      'DTSTART:20260105T100000',
      'DTEND:20260105T110000',
      'RRULE:FREQ=WEEKLY;COUNT=3',
      'SUMMARY:Serie',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:serie@google.com',
      'RECURRENCE-ID:20260112T100000',
      'DTSTART:20260113T150000',
      'DTEND:20260113T160000',
      'SUMMARY:Spostata',
      'END:VEVENT',
    ].join('\r\n')
    const { events, skipped } = icsToGcalEvents('c', parseIcs(ics), new Date(2026, 0, 1))
    expect(skipped).toBe(0)
    expect(events.map((e) => `${e.title}@${e.start}`).sort()).toEqual([
      'Serie@2026-01-05T10:00:00',
      'Serie@2026-01-19T10:00:00',
      'Spostata@2026-01-13T15:00:00',
    ])
  })

  it('conta come saltate le regole non supportate', () => {
    const ics = [
      'BEGIN:VEVENT',
      'UID:x@google.com',
      'DTSTART:20260105T100000',
      'DTEND:20260105T110000',
      'RRULE:FREQ=MONTHLY;BYSETPOS=-1',
      'SUMMARY:Non supportata',
      'END:VEVENT',
    ].join('\r\n')
    const { events, skipped } = icsToGcalEvents('c', parseIcs(ics), new Date(2026, 0, 1))
    expect(events).toEqual([])
    expect(skipped).toBe(1)
  })
})
