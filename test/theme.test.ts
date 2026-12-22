import { describe, expect, it } from 'vitest'
import {
  accentScale,
  DEFAULT_CUSTOM_BG,
  DEFAULT_THEME,
  isHexColor,
  normalizeTheme,
  resolveDark,
} from '../src/shared/theme'

/** Luminosità percepita (0–255) di un #rrggbb: serve solo per confrontare fondo e testo. */
const luma = (hex: string) => {
  const n = Number.parseInt(hex.slice(1), 16)
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)
}

describe('tema', () => {
  it('normalizza preferenze mancanti o sbagliate', () => {
    expect(normalizeTheme(undefined)).toEqual(DEFAULT_THEME)
    expect(normalizeTheme({ mode: 'blu', accent: 'rosso' })).toEqual(DEFAULT_THEME)
    expect(normalizeTheme({ mode: 'light', accent: '#AABBCC' })).toEqual({
      mode: 'light',
      customBg: '#0b1222',
      accent: '#aabbcc',
      seasonal: true,
    })
  })
  it('normalizza il tema personalizzato', () => {
    expect(normalizeTheme({ mode: 'custom', customBg: '#AABBCC' })).toMatchObject({
      mode: 'custom',
      customBg: '#aabbcc',
    })
    expect(normalizeTheme({ mode: 'custom', customBg: 'rosso' }).customBg).toBe(DEFAULT_CUSTOM_BG)
  })
  it('ricava una palette valida e scura o chiara dal colore di base', async () => {
    const { CUSTOM_BG_PRESETS, customPalette, isDarkBase, CUSTOM_PALETTE_VARS } = await import(
      '../src/shared/theme'
    )
    expect(CUSTOM_BG_PRESETS.length).toBeGreaterThanOrEqual(5)
    expect(CUSTOM_BG_PRESETS.some((p) => isDarkBase(p.hex))).toBe(true)
    expect(CUSTOM_BG_PRESETS.some((p) => !isDarkBase(p.hex))).toBe(true)
    for (const preset of CUSTOM_BG_PRESETS) {
      const palette = customPalette(preset.hex)
      expect(Object.keys(palette).sort()).toEqual([...CUSTOM_PALETTE_VARS].sort())
      for (const value of Object.values(palette)) expect(isHexColor(value)).toBe(true)
      // il testo è più chiaro del fondo nel tema scuro e più scuro nel chiaro
      const bg = palette['--c-bg'] ?? ''
      const text = palette['--c-text'] ?? ''
      expect(luma(text) > luma(bg)).toBe(isDarkBase(preset.hex))
    }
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

describe('colori dei grafici', () => {
  it("il primario è la tinta dell'accent; le altre serie cambiano solo la tonalità", async () => {
    const { chartColors, accentScale, hexToHsl, DEFAULT_THEME } = await import('../src/shared/theme')
    const prefs = { ...DEFAULT_THEME, seasonal: false, accent: '#38bdf8' }
    const date = new Date('2026-06-10T10:00:00')
    for (const dark of [true, false]) {
      const colors = chartColors(prefs, date, dark)
      const [h, s, l] = hexToHsl(accentScale('#38bdf8', dark).shades['400'])
      const [h1, s1, l1] = hexToHsl(colors.primary)
      expect(Math.abs(h1 - h)).toBeLessThan(2)
      for (const hex of [colors.secondary, colors.tertiary]) {
        const [, sx, lx] = hexToHsl(hex)
        expect(Math.abs(sx - s)).toBeLessThan(0.02)
        expect(Math.abs(lx - l)).toBeLessThan(0.02)
      }
      expect(colors.secondary).not.toBe(colors.primary)
      expect(colors.tertiary).not.toBe(colors.secondary)
      expect(Math.abs(s1 - s)).toBeLessThan(0.02)
      expect(Math.abs(l1 - l)).toBeLessThan(0.02)
    }
  })
  it('isDarkPrefs segue la modalità e il colore di base del tema personalizzato', async () => {
    const { isDarkPrefs, DEFAULT_THEME } = await import('../src/shared/theme')
    expect(isDarkPrefs({ ...DEFAULT_THEME, mode: 'light' }, true)).toBe(false)
    expect(isDarkPrefs({ ...DEFAULT_THEME, mode: 'night' }, false)).toBe(true)
    expect(isDarkPrefs({ ...DEFAULT_THEME, mode: 'custom', customBg: '#f7f3e8' }, true)).toBe(false)
  })
})
