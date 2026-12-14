import { describe, expect, it } from 'vitest'
import { accentScale, DEFAULT_THEME, isHexColor, normalizeTheme, resolveDark } from '../src/shared/theme'

describe('tema', () => {
  it('normalizza preferenze mancanti o sbagliate', () => {
    expect(normalizeTheme(undefined)).toEqual(DEFAULT_THEME)
    expect(normalizeTheme({ mode: 'blu', accent: 'rosso' })).toEqual(DEFAULT_THEME)
    expect(normalizeTheme({ mode: 'light', accent: '#AABBCC' })).toEqual({
      mode: 'light',
      accent: '#aabbcc',
      seasonal: true,
    })
  })
  it('risolve la modalità di sistema', () => {
    expect(resolveDark('system', false)).toBe(false)
    expect(resolveDark('system', true)).toBe(true)
    expect(resolveDark('dark', false)).toBe(true)
    expect(resolveDark('night', false)).toBe(true)
    expect(normalizeTheme({ mode: 'night', accent: '#aabbcc' }).mode).toBe('night')
    expect(resolveDark('light', true)).toBe(false)
  })
  it('genera una scala valida per ogni accent, scura e chiara', () => {
    for (const accent of ['#34d399', '#ffffff', '#000000', '#fbbf24', '#818cf8']) {
      for (const dark of [true, false]) {
        const { shades, onAccent } = accentScale(accent, dark)
        for (const v of [...Object.values(shades), onAccent]) expect(isHexColor(v)).toBe(true)
      }
    }
  })
  it('nel tema chiaro i testi accent sono più scuri dei fondi e il testo sul bottone resta leggibile', () => {
    const light = accentScale('#fbbf24', false)
    expect(light.shades['300'] < light.shades['950']).toBe(true)
    expect(accentScale('#4f46e5', false).onAccent).toBe('#ffffff') // fondo scuro: testo bianco
    expect(accentScale('#fbbf24', true).onAccent).toBe('#020618') // fondo chiaro: testo scuro
  })
})

describe('colore dei tag', () => {
  it('ha tonalità diversa dal primario e resta leggibile', async () => {
    const { tagColors, accentScale } = await import('../src/shared/theme')
    for (const accent of ['#34d399', '#3b82f6', '#f59e0b', '#808080']) {
      for (const dark of [true, false]) {
        const tag = tagColors(accent, dark)
        const primary = accentScale(accent, dark).shades['400']
        expect(tag.fg).toMatch(/^#[0-9a-f]{6}$/)
        expect(tag.ink).toMatch(/^#[0-9a-f]{6}$/)
        expect(tag.fg).not.toBe(primary)
      }
    }
  })
  it('un accent non valido ripiega sul predefinito', async () => {
    const { tagColors } = await import('../src/shared/theme')
    expect(tagColors('boh', true)).toEqual(tagColors('#34d399', true))
  })
})
