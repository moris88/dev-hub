import { applyMeetingFilters, inRange, rangeOf, weekStart } from '@shared/meeting-date'
import type { MeetingGroup, MeetingRow } from '@shared/meeting-groups'
import { describe, expect, it } from 'vitest'

// 15 dicembre 2026 è un martedì.
const TODAY = '2026-12-15'

const row = (id: string, date: string, pdfs: number): MeetingRow => ({
  id,
  key: 'alfa',
  source: 'manual',
  title: `Riunione ${id}`,
  date,
  transcripts: Array.from({ length: pdfs }, (_, i) => ({
    id: `${id}-${i}`,
    fileName: `file-${i}.pdf`,
  })) as MeetingRow['transcripts'],
  actions: [],
  planned: false,
})

const groups: MeetingGroup[] = [
  {
    key: 'alfa',
    projectId: 'alfa',
    name: 'Progetto Alfa',
    meetings: [
      row('oggi', '2026-12-15', 1),
      row('ieri', '2026-12-14', 0),
      row('lunedi-scorso', '2026-12-07', 2),
      row('domenica-scorsa', '2026-12-06', 1),
      row('novembre', '2026-11-30', 1),
      row('senza-data', '', 1),
    ],
  },
]

const ids = (out: MeetingGroup[]): string[] => out.flatMap((g) => g.meetings.map((m) => m.id))

describe('rangeOf', () => {
  it('senza preimpostazione non filtra', () => {
    expect(rangeOf('any', TODAY)).toBeNull()
  })

  it('oggi e ieri', () => {
    expect(rangeOf('today', TODAY)).toEqual({
      from: '2026-12-15',
      to: '2026-12-15',
    })
    expect(rangeOf('yesterday', TODAY)).toEqual({
      from: '2026-12-14',
      to: '2026-12-14',
    })
  })

  it('questa settimana va da lunedì a domenica', () => {
    expect(rangeOf('thisWeek', TODAY)).toEqual({
      from: '2026-12-14',
      to: '2026-12-20',
    })
  })

  it('settimana scorsa è la settimana intera prima di quella corrente', () => {
    expect(rangeOf('lastWeek', TODAY)).toEqual({
      from: '2026-12-07',
      to: '2026-12-13',
    })
  })

  it('la domenica appartiene alla settimana che inizia il lunedì precedente', () => {
    expect(weekStart('2026-12-20')).toBe('2026-12-14')
    expect(rangeOf('thisWeek', '2026-12-20')).toEqual({
      from: '2026-12-14',
      to: '2026-12-20',
    })
  })

  it('ultimi 30 giorni include oggi', () => {
    expect(rangeOf('last30', TODAY)).toEqual({
      from: '2026-11-16',
      to: '2026-12-15',
    })
  })

  it("mese corrente e mese scorso, anche a cavallo dell'anno", () => {
    expect(rangeOf('thisMonth', TODAY)).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    })
    expect(rangeOf('lastMonth', TODAY)).toEqual({
      from: '2026-11-01',
      to: '2026-11-30',
    })
    expect(rangeOf('lastMonth', '2026-01-10')).toEqual({
      from: '2025-12-01',
      to: '2025-12-31',
    })
  })

  it('data precisa: solo se è una data valida', () => {
    expect(rangeOf('exact', TODAY, '2026-12-03')).toEqual({
      from: '2026-12-03',
      to: '2026-12-03',
    })
    expect(rangeOf('exact', TODAY, '')).toBeNull()
  })
})

describe('inRange', () => {
  it('una data vuota o non ISO non corrisponde mai', () => {
    const range = { from: '2026-01-01', to: '2026-12-31' }
    expect(inRange('', range)).toBe(false)
    expect(inRange('15/12/2026', range)).toBe(false)
  })
})

describe('applyMeetingFilters', () => {
  it('di default mostra solo le riunioni con almeno un PDF', () => {
    expect(ids(applyMeetingFilters(groups, { range: null, pdfOnly: true }))).toEqual([
      'oggi',
      'lunedi-scorso',
      'domenica-scorsa',
      'novembre',
      'senza-data',
    ])
  })

  it('con pdfOnly spento mostra anche le riunioni senza PDF', () => {
    expect(ids(applyMeetingFilters(groups, { range: null, pdfOnly: false }))).toHaveLength(6)
  })

  it('filtra per settimana scorsa e tiene i PDF', () => {
    const range = rangeOf('lastWeek', TODAY)
    expect(ids(applyMeetingFilters(groups, { range, pdfOnly: true }))).toEqual(['lunedi-scorso'])
  })

  it("una riunione senza data non compare quando c'è un filtro di data", () => {
    const range = rangeOf('thisMonth', TODAY)
    expect(ids(applyMeetingFilters(groups, { range, pdfOnly: false }))).not.toContain('senza-data')
  })

  it('toglie i gruppi rimasti senza riunioni', () => {
    const range = rangeOf('yesterday', TODAY)
    expect(applyMeetingFilters(groups, { range, pdfOnly: true })).toEqual([])
  })
})
