import { describe, expect, it } from 'vitest'
import {
  normalizePomodoro,
  POMODORO_DEFAULTS,
  POMODORO_MAX,
  POMODORO_MIN,
  pomodoroSeconds,
} from '../src/shared/pomodoro'

describe('pomodoro', () => {
  it('usa i valori predefiniti 25/5/15 quando mancano le preferenze', () => {
    expect(normalizePomodoro(null)).toEqual(POMODORO_DEFAULTS)
    expect(normalizePomodoro({})).toEqual({ workMin: 25, shortMin: 5, longMin: 15 })
  })
  it('limita le durate tra minimo e massimo e scarta i valori non numerici', () => {
    const s = normalizePomodoro({ workMin: 0, shortMin: 9999, longMin: 'abc' })
    expect(s.workMin).toBe(POMODORO_MIN)
    expect(s.shortMin).toBe(POMODORO_MAX)
    expect(s.longMin).toBe(POMODORO_DEFAULTS.longMin)
  })
  it('arrotonda i minuti interi e accetta le stringhe numeriche', () => {
    expect(normalizePomodoro({ workMin: '30', shortMin: 4.6, longMin: 20 })).toEqual({
      workMin: 30,
      shortMin: 5,
      longMin: 20,
    })
  })
  it('converte la fase scelta in secondi', () => {
    const s = { workMin: 25, shortMin: 5, longMin: 15 }
    expect(pomodoroSeconds(s, 'work')).toBe(1500)
    expect(pomodoroSeconds(s, 'short')).toBe(300)
    expect(pomodoroSeconds(s, 'long')).toBe(900)
  })
})
