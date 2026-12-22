import { describe, expect, it } from 'vitest'
import { workWindow } from '../src/shared/planner/scheduleEngine'
import { DEFAULT_SETTINGS, dayEnd, dayStart } from '../src/shared/planner/scheduler'

describe('inizio giornata ritardato per giorno', () => {
  const monday = new Date(2026, 11, 7)

  it("senza inizio ritardato resta l'inizio generale", () => {
    expect(dayStart(DEFAULT_SETTINGS, 0)).toBe(DEFAULT_SETTINGS.workStart)
  })

  it("il giorno con inizio ritardato parte da quell'orario, gli altri no", () => {
    const settings = { ...DEFAULT_SETTINGS, setupMinutes: 0, lateStartDays: { '0': '10:30' } }
    expect(dayStart(settings, 0)).toBe('10:30')
    expect(dayStart(settings, 1)).toBe(DEFAULT_SETTINGS.workStart)
    const [first] = workWindow(settings, monday)
    expect(first?.start.getHours()).toBe(10)
    expect(first?.start.getMinutes()).toBe(30)
  })

  it("un giorno senza fine ridotta usa la fine generale, come l'inizio senza inizio ritardato", () => {
    expect(dayEnd(DEFAULT_SETTINGS, 0)).toBe(DEFAULT_SETTINGS.workEnd)
    expect(dayStart({ ...DEFAULT_SETTINGS, lateStartDays: {} }, 3)).toBe(DEFAULT_SETTINGS.workStart)
  })
})
