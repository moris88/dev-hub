import { seasonOn } from './seasons'

/** Tema dell'interfaccia: modalità, sfondo personalizzato e colore primario (accent). Funzioni pure, testabili. */
/** `dark` = scuro tendente al blu, `night` = Notte, quasi nero, `custom` = sfondo scelto dall'utente. */
export type ThemeMode = 'dark' | 'night' | 'light' | 'system' | 'custom'

export interface ThemePrefs {
  mode: ThemeMode
  /** Colore di base del tema personalizzato (#rrggbb): da lui si ricavano superfici, bordi e testi. */
  customBg: string
  /** Colore primario in formato #rrggbb. */
  accent: string
  /** Durante i periodi di festa il primario cambia col tema stagionale (vedi `shared/seasons.ts`). */
  seasonal: boolean
}

export const DEFAULT_ACCENT = '#34d399'
export const DEFAULT_CUSTOM_BG = '#0b1222'
export const DEFAULT_THEME: ThemePrefs = {
  mode: 'system',
  customBg: DEFAULT_CUSTOM_BG,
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

/** Sfondi predefiniti del tema personalizzato: alcuni scuri e alcuni chiari. */
export const CUSTOM_BG_PRESETS: { id: string; label: string; hex: string }[] = [
  { id: 'blu', label: 'Blu profondo', hex: '#0b1222' },
  { id: 'ardesia', label: 'Ardesia', hex: '#1e2230' },
  { id: 'bosco', label: 'Bosco', hex: '#0e1f18' },
  { id: 'bordeaux', label: 'Bordeaux', hex: '#22101a' },
  { id: 'ametista', label: 'Ametista', hex: '#1a1429' },
  { id: 'carta', label: 'Carta', hex: '#f7f3e8' },
  { id: 'ghiaccio', label: 'Ghiaccio', hex: '#e9f2f8' },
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
      r.mode === 'dark' ||
      r.mode === 'night' ||
      r.mode === 'light' ||
      r.mode === 'system' ||
      r.mode === 'custom'
        ? r.mode
        : DEFAULT_THEME.mode,
    customBg: isHexColor(r.customBg) ? r.customBg.toLowerCase() : DEFAULT_CUSTOM_BG,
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

export function hexToHsl(hex: string): [number, number, number] {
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

export function hslToHex(h: number, s: number, l: number): string {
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

/** Tema scuro se il colore di base è sotto la metà di luminosità. */
export const isDarkBase = (hex: string): boolean =>
  hexToHsl(isHexColor(hex) ? hex : DEFAULT_CUSTOM_BG)[2] < 0.5

/** Colori delle serie dei grafici: il primario e due tonalità ricavate ruotando solo la tinta. */
export interface ChartColors {
  primary: string
  secondary: string
  tertiary: string
}

/** Gradi di rotazione della tinta per ciascuna serie rispetto al primario. */
export const CHART_HUE_STEPS = { primary: 0, secondary: 150, tertiary: 270 } as const

/**
 * Colori dei grafici: stessa saturazione e luminosità del primario (la scala `400` dell'accent),
 * cambia solo la tonalità. Colori quasi grigi restano grigi: non c'è tinta da ruotare.
 */
export function chartColors(prefs: ThemePrefs, date: Date, dark: boolean): ChartColors {
  const base = accentScale(effectiveAccent(prefs, date), dark).shades['400']
  const [h, s, l] = hexToHsl(base)
  const at = (step: number) => hslToHex((h + step) % 360, s, l)
  return {
    primary: at(CHART_HUE_STEPS.primary),
    secondary: at(CHART_HUE_STEPS.secondary),
    tertiary: at(CHART_HUE_STEPS.tertiary),
  }
}

/** Tema scuro attivo con queste preferenze (anche prima che `applyTheme` le applichi al documento). */
export const isDarkPrefs = (prefs: ThemePrefs, systemDark: boolean): boolean =>
  prefs.mode === 'custom' ? isDarkBase(prefs.customBg) : resolveDark(prefs.mode, systemDark)

const SLATE_STEPS = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'] as const

/**
 * Variabili CSS del tema personalizzato, ricavate dal solo colore di base: stessa tonalità, superfici
 * più chiare del fondo nel tema scuro e più scure (il pannello resta il più chiaro) nel chiaro.
 * La scala slate segue lo stesso schema di index.css, così i componenti restano coerenti.
 */
export function customPalette(base: string): Record<string, string> {
  const [h, s0, l] = hexToHsl(isHexColor(base) ? base : DEFAULT_CUSTOM_BG)
  const dark = l < 0.5
  const s = clamp(s0, 0, 0.5)
  const at = (light: number, sat = s) => hslToHex(h, clamp(sat, 0, 1), clamp(light, 0, 1))
  const panel = dark ? l + 0.035 : Math.min(0.995, l + 0.06)
  const surfaces = dark
    ? {
        '--c-panel': at(panel),
        '--c-surface2': at(l + 0.07),
        '--c-surface3': at(panel),
        '--c-line': at(l + 0.16),
        '--c-line2': at(l + 0.1),
        '--c-grid': at(l + 0.07),
        '--c-thumb': at(l + 0.13),
        '--c-thumb-hover': at(l + 0.25),
        '--c-muted': at(0.58),
        '--c-text': at(0.88),
        '--c-soft': at(0.8),
        '--c-strong': at(0.97),
      }
    : {
        '--c-panel': at(panel),
        '--c-surface2': at(l - 0.06),
        '--c-surface3': at(Math.min(0.995, l + 0.03)),
        '--c-line': at(l - 0.14),
        '--c-line2': at(l - 0.08),
        '--c-grid': at(l - 0.06),
        '--c-thumb': at(l - 0.14),
        '--c-thumb-hover': at(l - 0.3),
        '--c-muted': at(0.42),
        '--c-text': at(0.2),
        '--c-soft': at(0.3),
        '--c-strong': at(0.1),
      }
  // Dal chiaro (50) allo sfondo (950) nel tema scuro; invertita nel chiaro, come in index.css.
  const ramp = dark
    ? [0.98, 0.95, 0.88, 0.8, 0.62, 0.5, 0.4, 0.3, l + 0.1, panel, l]
    : [0.1, 0.13, 0.2, 0.3, 0.4, 0.5, 0.6, 0.78, l - 0.14, panel, l]
  const slate = Object.fromEntries(
    SLATE_STEPS.map((step, i) => [`--color-slate-${step}`, at(ramp[i] ?? l, s * 0.7)]),
  )
  return { '--c-bg': at(l), ...surfaces, ...slate }
}

/** Nomi delle variabili di `customPalette`: servono per toglierle quando si esce dal tema personalizzato. */
export const CUSTOM_PALETTE_VARS = Object.keys(customPalette(DEFAULT_CUSTOM_BG))
