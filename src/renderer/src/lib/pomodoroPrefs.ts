import { normalizePomodoro, POMODORO_DEFAULTS, type PomodoroSettings } from '@shared/pomodoro'

/** Preferenze del Pomodoro, valide per questo computer (localStorage). */
const KEY = 'devhub.pomodoro'

export function loadPomodoro(): PomodoroSettings {
  try {
    return normalizePomodoro(JSON.parse(window.localStorage.getItem(KEY) ?? 'null'))
  } catch {
    return POMODORO_DEFAULTS
  }
}

export function savePomodoro(settings: PomodoroSettings): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(normalizePomodoro(settings)))
  } catch {
    /* archivio non disponibile: le durate valgono per questa sessione */
  }
}
