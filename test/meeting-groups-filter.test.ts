import { filterMeetingGroups, type MeetingGroup, type MeetingRow } from '@shared/meeting-groups'
import { describe, expect, it } from 'vitest'

const row = (id: string, key: string, title: string, date: string): MeetingRow => ({
  id,
  key,
  source: 'manual',
  title,
  date,
  transcripts: [],
  actions: [],
  planned: false,
})

const groups: MeetingGroup[] = [
  {
    key: 'alfa',
    projectId: 'alfa',
    name: 'Progetto Alfa',
    meetings: [
      row('1', 'alfa', 'Revisione sprint', '2026-12-10'),
      row('2', 'alfa', 'Kick-off', '2026-12-03'),
    ],
  },
  {
    key: 'beta',
    projectId: 'beta',
    name: 'Progetto Beta',
    meetings: [row('3', 'beta', 'Fornitori', '2026-11-27')],
  },
]

describe('filterMeetingGroups', () => {
  it('senza filtri restituisce tutti i gruppi', () => {
    expect(filterMeetingGroups(groups, 'all', '')).toEqual(groups)
  })

  it('filtra per progetto', () => {
    expect(filterMeetingGroups(groups, 'beta', '').map((g) => g.key)).toEqual(['beta'])
  })

  it('cerca per nome della riunione, ignorando maiuscole e spazi', () => {
    const out = filterMeetingGroups(groups, 'all', '  SPRINT ')
    expect(out).toHaveLength(1)
    expect(out[0]?.meetings.map((m) => m.id)).toEqual(['1'])
  })

  it('cerca anche per data', () => {
    expect(filterMeetingGroups(groups, 'all', '2026-11-27').map((g) => g.key)).toEqual(['beta'])
  })

  it('elimina i gruppi senza riunioni corrispondenti', () => {
    expect(filterMeetingGroups(groups, 'all', 'inesistente')).toEqual([])
  })
})
