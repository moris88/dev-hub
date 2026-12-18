/**
 * Menu della barra (puro): sezioni che si possono aprire dai suoi menu e instradamento
 * delle notifiche del robottino scelto dal menu «Notifiche».
 */
import type { MascotSettings } from './mascot'

/** Sezioni dell'app raggiungibili dal tasto «Apri …» dei menu della barra. */
export const BAR_SECTIONS = [
  'git',
  'clipboard',
  'planner',
  'settings',
  'alarms',
  'attachments',
  'music',
] as const
export type BarSection = (typeof BAR_SECTIONS)[number]

export const isBarSection = (value: unknown): value is BarSection => BAR_SECTIONS.some((s) => s === value)

/** Catture dal menu «Cattura»: una porzione dello schermo o tutti gli schermi. */
export const BAR_CAPTURE_KINDS = ['region', 'all'] as const
export type BarCaptureKind = (typeof BAR_CAPTURE_KINDS)[number]

export const isBarCaptureKind = (value: unknown): value is BarCaptureKind =>
  BAR_CAPTURE_KINDS.some((m) => m === value)

/** Stato del brano per il menu «Musica»: il lettore vive nella finestra principale, che lo pubblica qui. */
export interface BarMusicSnapshot {
  title: string | null
  playing: boolean
}

export const MUSIC_TITLE_MAX = 120

/** Dato ricevuto dalla finestra principale: titolo corto o assente, niente altro. */
export function normalizeMusicSnapshot(raw: unknown): BarMusicSnapshot {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const title =
    typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim().slice(0, MUSIC_TITLE_MAX) : null
  return { title, playing: obj.playing === true }
}

/** Quante notifiche recenti si ricordano per il menu del robottino. */
export const NOTICE_HISTORY_MAX = 8

/** Una notifica dell'app ricordata per il menu del robottino. */
export interface BarNotice {
  title: string
  body: string
  /** Istante in formato ISO. */
  at: string
}

/** Dove vanno le notifiche: spente, di sistema, o nel fumetto del robottino con l'app in primo piano. */
export const NOTIFY_ROUTES = ['off', 'system', 'bubble'] as const
export type NotifyRoute = (typeof NOTIFY_ROUTES)[number]

export const isNotifyRoute = (value: unknown): value is NotifyRoute => NOTIFY_ROUTES.some((r) => r === value)

/** Il percorso scelto dai due interruttori del robottino (notifiche e fumetto in primo piano). */
export function notifyRouteOf(mascot: Pick<MascotSettings, 'notifications' | 'bubbleInApp'>): NotifyRoute {
  if (!mascot.notifications) return 'off'
  return mascot.bubbleInApp ? 'bubble' : 'system'
}

/** Gli interruttori del robottino da scrivere per un percorso; il resto delle impostazioni non cambia. */
export function mascotPatchFor(route: NotifyRoute): Pick<MascotSettings, 'notifications' | 'bubbleInApp'> {
  if (route === 'off') return { notifications: false, bubbleInApp: false }
  return { notifications: true, bubbleInApp: route === 'bubble' }
}

/** Etichette dei percorsi nel menu della barra. */
export const NOTIFY_ROUTE_LABELS: Record<NotifyRoute, string> = {
  off: 'Disattive',
  system: 'Di sistema',
  bubble: 'Nel robottino, con l’app in primo piano',
}
