import { addMonthsToKey, dueDateOfPreset } from '@shared/due-presets'
import { describe, expect, it } from 'vitest'

describe('scadenze rapide', () => {
  const today = '2026-12-10' // giovedì

  it('calcola oggi, domani, fra 3 giorni e fra 2 settimane', () => {
    expect(dueDateOfPreset('today', today)).toBe('2026-12-10')
    expect(dueDateOfPreset('tomorrow', today)).toBe('2026-12-11')
    expect(dueDateOfPreset('in3days', today)).toBe('2026-12-13')
    expect(dueDateOfPreset('in2weeks', today)).toBe('2026-12-24')
  })

  it('prossima settimana è il lunedì successivo', () => {
    expect(dueDateOfPreset('nextWeek', today)).toBe('2026-12-14')
    expect(dueDateOfPreset('nextWeek', '2026-12-14')).toBe('2026-12-21')
  })

  it('fra un mese tiene il giorno o si ferma a fine mese', () => {
    expect(dueDateOfPreset('in1month', today)).toBe('2027-01-10')
    expect(addMonthsToKey('2027-01-31', 1)).toBe('2027-02-28')
    expect(addMonthsToKey('2026-12-31', 2)).toBe('2027-02-28')
  })
})
