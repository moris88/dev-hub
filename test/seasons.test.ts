import { easterSunday, seasonOn, shroveTuesday } from '@shared/seasons'
import { DEFAULT_ACCENT, effectiveAccent, normalizeTheme, type ThemePrefs } from '@shared/theme'
import { describe, expect, it } from 'vitest'

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12)

describe('date mobili', () => {
  it('calcola la Pasqua', () => {
    expect(easterSunday(2024)).toEqual({ month: 3, day: 31 })
    expect(easterSunday(2025)).toEqual({ month: 4, day: 20 })
    expect(easterSunday(2026)).toEqual({ month: 4, day: 5 })
  })

  it('calcola il Martedì grasso (47 giorni prima di Pasqua)', () => {
    expect(shroveTuesday(2026)).toEqual({ month: 2, day: 17 })
    expect(shroveTuesday(2027)).toEqual({ month: 2, day: 9 })
  })
})

describe('seasonOn', () => {
  it("Natale dall'8 dicembre al 6 gennaio", () => {
    expect(seasonOn(day(2026, 12, 7))?.id).toBeUndefined()
    expect(seasonOn(day(2026, 12, 8))?.id).toBe('natale')
    expect(seasonOn(day(2026, 12, 14))?.id).toBe('natale')
    expect(seasonOn(day(2027, 1, 6))?.id).toBe('natale')
  })

  it('Carnevale dal 7 gennaio al Martedì grasso', () => {
    expect(seasonOn(day(2027, 1, 7))?.id).toBe('carnevale')
    expect(seasonOn(day(2026, 2, 17))?.id).toBe('carnevale')
    expect(seasonOn(day(2026, 2, 18))).toBeNull()
  })

  it('Pasqua dalla Domenica delle Palme a Pasquetta', () => {
    expect(seasonOn(day(2026, 3, 28))).toBeNull()
    expect(seasonOn(day(2026, 3, 29))?.id).toBe('pasqua')
    expect(seasonOn(day(2026, 4, 6))?.id).toBe('pasqua')
    expect(seasonOn(day(2026, 4, 7))).toBeNull()
  })

  it('Halloween dal 1 ottobre al 2 novembre', () => {
    expect(seasonOn(day(2026, 9, 30))).toBeNull()
    expect(seasonOn(day(2026, 10, 1))?.id).toBe('halloween')
    expect(seasonOn(day(2026, 11, 2))?.id).toBe('halloween')
    expect(seasonOn(day(2026, 11, 3))).toBeNull()
  })

  it('Estate dal 1 al 31 agosto', () => {
    expect(seasonOn(day(2026, 7, 31))).toBeNull()
    expect(seasonOn(day(2026, 8, 1))?.id).toBe('estate')
    expect(seasonOn(day(2026, 8, 31))?.id).toBe('estate')
    expect(seasonOn(day(2026, 9, 1))).toBeNull()
  })
})

describe('primario stagionale', () => {
  const mine: ThemePrefs = { mode: 'dark', customBg: '#0b1222', accent: '#0ea5e9', seasonal: true }

  it('usa il colore di stagione quando il tema stagionale è attivo', () => {
    expect(effectiveAccent(mine, day(2026, 12, 14))).toBe('#e11d48')
  })

  it("usa il colore dell'utente fuori dai periodi o se il tema è disattivato", () => {
    expect(effectiveAccent(mine, day(2026, 5, 10))).toBe('#0ea5e9')
    expect(effectiveAccent({ ...mine, seasonal: false }, day(2026, 12, 14))).toBe('#0ea5e9')
  })

  it('normalizza la preferenza mancante come attiva', () => {
    expect(normalizeTheme({ mode: 'light', accent: DEFAULT_ACCENT }).seasonal).toBe(true)
    expect(normalizeTheme({ seasonal: false }).seasonal).toBe(false)
  })
})
