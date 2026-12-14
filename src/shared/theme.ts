import { seasonOn } from './seasons'

/** Tema dell'interfaccia: modalità scura/chiara e colore primario (accent). Funzioni pure, testabili. */
/** `dark` = scuro tendente al blu, `night` = Notte, quasi nero. */
export type ThemeMode = 'dark' | 'night' | 'light' | 'system'

export interface ThemePrefs {
  mode: ThemeMode
  /** Colore primario in formato #rrggbb. */
  accent: string
  /** Durante i periodi di festa il primario cambia col tema stagionale (vedi `shared/seasons.ts`). */
  seasonal: boolean
}

export const DEFAULT_ACCENT = '#34d399'
export const DEFAULT_THEME: ThemePrefs = {
  mode: 'system',
  accent: DEFAULT_ACCENT,
  seasonal: true,
}
export const THEME_STORAGE_KEY = 'devhub.theme'

export const ACCENT_PRESETS: { id: string; label: string; hex: string }[] = [
  { id: 'emerald', label: 'Smeraldo', hex: '#34d399' },
  { id: 'sky', label: 'Azzurro', hex: '#38bdf8' },
  { id: 'indigo', label: 'Indaco', hex: '#818cf8' },
  { id: 'violet', label: 'Viola', hex: '#a78bfa' },
  { id: 'rose', label: 'Rosa', hex: '#fb7185' },
  { id: 'orange', label: 'Arancio', hex: '#fb923c' },
  { id: 'amber', label: 'Ambra', hex: '#fbbf24' },
]

/** Colori della barra del titolo di Windows (sfondo e simboli) per ciascun tema. */
export const TITLE_BAR = {
  dark: { color: '#070b18', symbols: '#e2e8f0' },
  night: { color: '#000000', symbols: '#e5e5e5' },
  light: { color: '#f1f5f9', symbols: '#1e293b' },
} as const

export const isHexColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)

export function normalizeTheme(raw: unknown): ThemePrefs {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<ThemePrefs>
  return {
    mode:
      r.mode === 'dark' || r.mode === 'night' || r.mode === 'light' || r.mode === 'system'
        ? r.mode
        : DEFAULT_THEME.mode,
    accent: isHexColor(r.accent) ? r.accent.toLowerCase() : DEFAULT_ACCENT,
    seasonal: typeof r.seasonal === 'boolean' ? r.seasonal : DEFAULT_THEME.seasonal,
  }
}

/** Colore primario da usare adesso: quello di stagione se il tema stagionale è attivo, altrimenti il tuo. */
export function effectiveAccent(prefs: ThemePrefs, date: Date): string {
  const season = prefs.seasonal ? seasonOn(date) : null
  return season ? season.accent : prefs.accent
}

export const resolveDark = (mode: ThemeMode, systemDark: boolean): boolean =>
  mode === 'system' ? systemDark : mode === 'dark' || mode === 'night'

function hexToHsl(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16)
  const r = ((n >> 16) & 255) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, s, l]
}

function hslToHex(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16)
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * (ch[0] ?? 0) + 0.7152 * (ch[1] ?? 0) + 0.0722 * (ch[2] ?? 0)
}

export interface TagColors {
  /** Testo e bordo dei tag sui fondi dell'app (chiari o scuri secondo il tema). */
  fg: string
  /** Testo scuro dei tag sui post-it, che hanno sempre un fondo pastello. */
  ink: string
}

/** Quanto ruotare la tonalità del primario per ottenere il colore dei tag (gradi). */
export const TAG_HUE_SHIFT = 45

/**
 * Colore dei tag: stessa famiglia del primario ma con tonalità ruotata, così non si confonde con i
 * bottoni primari. Un primario quasi grigio riceve comunque un po' di saturazione.
 */
export function tagColors(accent: string, dark: boolean): TagColors {
  const [h, s] = hexToHsl(isHexColor(accent) ? accent : DEFAULT_ACCENT)
  const hue = (h + TAG_HUE_SHIFT) % 360
  const sat = clamp(s, 0.45, 0.8)
  return {
    fg: hslToHex(hue, sat, dark ? 0.74 : 0.34),
    ink: hslToHex(hue, sat, 0.26),
  }
}

export interface AccentScale {
  /** Sostituiscono la scala `emerald` di Tailwind (le classi dell'app usano quella come accent). */
  shades: Record<'200' | '300' | '400' | '500' | '600' | '700' | '900' | '950', string>
  /** Colore del testo da mettere sopra un fondo accent (bottoni pieni). */
  onAccent: string
}

/**
 * Costruisce la scala dell'accent a partire da un colore. Nel tema scuro 300/200 sono più chiari
 * (testi sull'accent), nel chiaro più scuri; 400 è il colore dei bottoni e, nel chiaro, viene
 * scurito se troppo luminoso per avere un contrasto leggibile.
 */
export function accentScale(accent: string, dark: boolean): AccentScale {
  const [h, s, l] = hexToHsl(isHexColor(accent) ? accent : DEFAULT_ACCENT)
  const at = (light: number, sat = s) => hslToHex(h, clamp(sat, 0, 1), clamp(light, 0, 1))
  const base = dark ? at(clamp(l, 0.45, 0.78)) : at(clamp(l, 0.3, 0.42))
  const shades = dark
    ? {
        '200': at(0.85),
        '300': at(0.74),
        '400': base,
        '500': at(clamp(l, 0.45, 0.78) - 0.1),
        '600': at(clamp(l, 0.45, 0.78) - 0.2),
        '700': at(0.28, s * 0.8),
        '900': at(0.17, s * 0.7),
        '950': at(0.1, s * 0.6),
      }
    : {
        '200': at(0.22),
        '300': at(0.3),
        '400': base,
        '500': at(clamp(l, 0.3, 0.42) + 0.06),
        '600': at(0.5),
        '700': at(0.68, s * 0.8),
        '900': at(0.86, s * 0.7),
        '950': at(0.94, s * 0.6),
      }
  // 0.179 è il punto in cui testo scuro e bianco hanno lo stesso contrasto sul fondo.
  return { shades, onAccent: luminance(base) > 0.179 ? '#020618' : '#ffffff' }
}
