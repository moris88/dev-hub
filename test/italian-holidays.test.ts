import { easterSunday, italianHolidays, withItalianHolidays } from '@shared/planner/italian-holidays'
import { describe, expect, it } from 'vitest'

describe('easterSunday', () => {
  it('date note di Pasqua', () => {
    expect(easterSunday(2024)).toEqual([3, 31])
    expect(easterSunday(2025)).toEqual([4, 20])
    expect(easterSunday(2026)).toEqual([4, 5])
    expect(easterSunday(2027)).toEqual([3, 28])
    expect(easterSunday(2038)).toEqual([4, 25])
  })
})

describe('italianHolidays', () => {
  it('11 feste, Pasquetta compresa, anche a cavallo di mese', () => {
    const y2024 = italianHolidays(2024)
    expect(y2024).toHaveLength(11)
    expect(y2024).toContain('2024-04-01')
    expect(y2024).toContain('2024-06-02')
    expect(italianHolidays(2026)).toContain('2026-04-06')
  })
})

describe('withItalianHolidays', () => {
  it('unisce senza doppioni e mantiene i festivi personali', () => {
    const merged = withItalianHolidays(['2026-01-01', '2026-03-19'], [2026])
    expect(merged.filter((d) => d === '2026-01-01')).toHaveLength(1)
    expect(merged).toContain('2026-03-19')
    expect(merged).toHaveLength(12)
  })
})
