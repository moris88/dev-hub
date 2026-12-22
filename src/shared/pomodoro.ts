/** Cicli Pomodoro: durate di lavoro e di pausa configurabili. Funzioni pure, testabili. */

export interface PomodoroSettings {
  /** Minuti di lavoro. */
  workMin: number
  /** Minuti della pausa breve. */
  shortMin: number
  /** Minuti della pausa lunga. */
  longMin: number
}

export type PomodoroKind = 'work' | 'short' | 'long'

export const POMODORO_DEFAULTS: PomodoroSettings = { workMin: 25, shortMin: 5, longMin: 15 }
export const POMODORO_MIN = 1
export const POMODORO_MAX = 180

/** Etichetta del countdown creato per ciascun tipo di fase. */
export const POMODORO_LABEL: Record<PomodoroKind, string> = {
  work: 'Pomodoro di lavoro',
  short: 'Pausa breve',
  long: 'Pausa lunga',
}

const clampMinutes = (value: unknown, fallback: number): number => {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(POMODORO_MAX, Math.max(POMODORO_MIN, Math.round(n)))
}

/** Riporta a valori validi le preferenze lette da archivio: campi mancanti o non numerici prendono il predefinito. */
export function normalizePomodoro(raw: unknown): PomodoroSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof PomodoroSettings, unknown>>
  return {
    workMin: clampMinutes(r.workMin, POMODORO_DEFAULTS.workMin),
    shortMin: clampMinutes(r.shortMin, POMODORO_DEFAULTS.shortMin),
    longMin: clampMinutes(r.longMin, POMODORO_DEFAULTS.longMin),
  }
}

/** Durata in secondi della fase scelta. */
export const pomodoroSeconds = (settings: PomodoroSettings, kind: PomodoroKind): number =>
  (kind === 'work' ? settings.workMin : kind === 'short' ? settings.shortMin : settings.longMin) * 60
