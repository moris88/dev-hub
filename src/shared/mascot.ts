// Robottino della barra laterale: impostazioni, instradamento delle notifiche, frasi e attività. Puro, senza Electron.

export { MASCOT_APP_TIPS, MASCOT_PHRASES } from './mascot-text'

export interface MascotSettings {
  /** Il robottino si muove (animazioni e attività). Spento = fermo, con occhi e bocca comunque visibili. */
  motion: boolean
  /** Le notifiche informative dell'app (posta, download, cattura, allarmi, promemoria) sono attive. */
  notifications: boolean
  /** Con l'app in primo piano le notifiche compaiono nel fumetto del robottino invece che di sistema. */
  bubbleInApp: boolean
  /** Il robottino dice ogni tanto una frase nel fumetto. Non prevale sulle notifiche dell'app. */
  talk: boolean
}

export const DEFAULT_MASCOT: MascotSettings = {
  motion: true,
  notifications: true,
  bubbleInApp: false,
  talk: true,
}

/** Un valore non valido (file vecchio o modificato a mano) torna al predefinito del singolo campo. */
export function normalizeMascot(raw: unknown): MascotSettings {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const flag = (key: keyof MascotSettings): boolean =>
    typeof o[key] === 'boolean' ? (o[key] as boolean) : DEFAULT_MASCOT[key]
  return {
    motion: flag('motion'),
    notifications: flag('notifications'),
    bubbleInApp: flag('bubbleInApp'),
    talk: flag('talk'),
  }
}

export type NoticeRoute = 'none' | 'system' | 'bubble'

/** Dove va una notifica: spenta = nulla; app in primo piano e canale del fumetto = fumetto; altrimenti di sistema. */
export function noticeRoute(settings: MascotSettings, appFocused: boolean): NoticeRoute {
  if (!settings.notifications) return 'none'
  return appFocused && settings.bubbleInApp ? 'bubble' : 'system'
}

/** Ogni quanto il robottino dice una frase. */
export const MASCOT_TALK_EVERY_MS = 10 * 60_000

/** Ogni quanto il robottino cambia attività (quando il movimento è acceso). */
export const MASCOT_ACTIVITY_EVERY_MS = 14_000

/** Testo di un fumetto: il titolo è facoltativo (le frasi del robottino non ne hanno). */
export interface MascotBubble {
  title: string
  body: string
}

/** Attività del robottino: ognuna ha la sua animazione nella barra laterale. */
export const MASCOT_ACTIVITIES = [
  'walk',
  'coffee',
  'sandwich',
  'ball',
  'game',
  'stretch',
  'dance',
  'nap',
] as const

export type MascotActivity = (typeof MASCOT_ACTIVITIES)[number]

/** Scelta casuale diversa dall'ultima (se la lista ha più di una voce). `random` è iniettabile per i test. */
export function pickOther<T>(
  list: readonly T[],
  last: T | null,
  random: () => number = Math.random,
): T | undefined {
  if (list.length === 0) return undefined
  const pool = list.length > 1 ? list.filter((p) => p !== last) : list
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))]
}

/** Frase casuale diversa dall'ultima mostrata. */
export function pickPhrase(
  list: readonly string[],
  last: string | null,
  random: () => number = Math.random,
): string {
  return pickOther(list, last, random) ?? ''
}

/** Saluti della schermata di avvio: uno scelto a caso a ogni apertura. */
export const MASCOT_GREETINGS: readonly string[] = [
  'Ciao! Benvenuto in Dev Hub, buon lavoro.',
  'Bip bip! Bentornato, ti stavo aspettando.',
  'Benvenuto! Oggi qualcosa di bello lo costruiamo insieme.',
  'Ciao, sono il robottino: prepariamo la giornata?',
  'Eccoti! Il caffè è pronto? Io sono già carico.',
  'Benvenuto a bordo: task, progetti e codice ti aspettano.',
  'Ciao! Un passo alla volta, si arriva lontano.',
  'Bentornato! Il planner è in ordine, o quasi.',
]

/** Ogni quanto il pannello del robottino (Bacheca, Chat AI) passa a un altro consiglio da solo. */
export const MASCOT_TIP_EVERY_MS = 45_000
