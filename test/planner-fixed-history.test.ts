import { describe, expect, it } from 'vitest'
import { keepFixedHistory } from '../src/shared/planner/fixed-history'
import { DEFAULT_SETTINGS, type Settings } from '../src/shared/planner/scheduler'
import type { WeekPlannerData } from '../src/shared/types'

// Oggi è mercoledì 9 dicembre 2026: la settimana passata è quella del 30 novembre.
const now = new Date(2026, 11, 9, 10)
const pastKey = '2026-11-30'
const currentKey = '2026-12-07'
const base: Settings = {
  ...DEFAULT_SETTINGS,
  fixedBlocks: [{ id: 'b1', day: 1, start: '09:00', end: '10:00', title: 'Stand-up' }],
}
const week = (): WeekPlannerData => ({
  projects: [],
  events: [],
  declinedFixed: [],
  planAlerts: [],
  retrospective: { nextWeek: '' },
})
const weeks = { [pastKey]: week(), [currentKey]: week() }

describe('storico degli obbligatori ricorrenti', () => {
  it('cambiare il blocco congela l orario nelle settimane passate, non nella corrente', () => {
    const next: Settings = {
      ...base,
      fixedBlocks: [{ ...base.fixedBlocks[0], title: 'Daily', start: '10:00', end: '10:30' }],
    }
    const result = keepFixedHistory(base, next, weeks, now)
    const frozen = result[pastKey]?.fixedEdits ?? {}
    const entry = Object.entries(frozen).find(([id]) => id.startsWith('fixed-b1-'))
    expect(entry?.[1].title).toBe('Stand-up')
    expect(entry?.[1].start.slice(11, 16)).toBe('09:00')
    expect(result[currentKey]?.fixedEdits).toBeUndefined()
  })

  it('aggiungere un blocco non tocca le settimane passate', () => {
    const next: Settings = {
      ...base,
      fixedBlocks: [...base.fixedBlocks, { id: 'b2', day: 2, start: '14:00', end: '15:00', title: 'Nuovo' }],
    }
    expect(keepFixedHistory(base, next, weeks, now)).toBe(weeks)
  })

  it('togliere un blocco lascia la sua storia nelle settimane passate', () => {
    const next: Settings = { ...base, fixedBlocks: [] }
    const result = keepFixedHistory(base, next, weeks, now)
    const titles = Object.values(result[pastKey]?.fixedEdits ?? {}).map((edit) => edit.title)
    expect(titles).toEqual(['Stand-up'])
  })
})
