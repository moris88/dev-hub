/**
 * Menu della barra (puro): sezioni che si possono aprire dai suoi menu e instradamento
 * delle notifiche del robottino scelto dal menu «Notifiche».
 */
import type { MascotSettings } from './mascot'

/** Sezioni dell'app raggiungibili dal tasto «Apri …» dei menu della barra. */
export const BAR_SECTIONS = ['git', 'clipboard', 'planner', 'settings'] as const
export type BarSection = (typeof BAR_SECTIONS)[number]

export const isBarSection = (value: unknown): value is BarSection => BAR_SECTIONS.some((s) => s === value)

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
