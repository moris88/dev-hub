import { dayKey } from '@shared/alarms'
import type { BarEdge, Rect } from '@shared/bar'
import { popoverRect, type TodayEvent, todayEvents } from '@shared/bar-events'
import { type BarSection, mascotPatchFor, type NotifyRoute, notifyRouteOf } from '@shared/bar-popovers'
import { IPC } from '@shared/ipc'
import { normalizeMascot } from '@shared/mascot'
import { weekKeyOf } from '@shared/remote'
import { BrowserWindow } from 'electron'
import { loadRenderer, SECURE_WEB_PREFERENCES } from '../window'
import { getStorage, hasStorage } from './app-config'
import { openInAppBrowser } from './browser'
import { listClips } from './clipboard-history'
import { gcalEvents } from './google-calendar'

const BACKGROUND = '#080d12'

/** Il menu degli eventi aperto accanto alla barra (uno alla volta). */
let popover: BrowserWindow | null = null
let opening = false

/** Eventi di oggi: quelli del calendario di Dev Hub e quelli importati da Google Calendar. */
export async function listTodayEvents(now = new Date()): Promise<TodayEvent[]> {
  if (!hasStorage()) return []
  const day = dayKey(now)
  const key = weekKeyOf(day)
  const weeks = await getStorage().listWeeks()
  const local = key ? (weeks[key]?.events ?? []) : []
  return todayEvents([...local, ...(await gcalEvents())], day)
}

export function closeEventsPopover(): void {
  if (popover && !popover.isDestroyed()) popover.close()
  popover = null
}

/** Ancoraggio del menu: la barra e il punto del clic sulla sua icona. */
export interface BarAnchor {
  bar: Rect
  edge: BarEdge
  area: Rect
  pointer?: { x: number; y: number }
}

type PopoverMode = 'barevents' | 'barclips' | 'bargit' | 'barnotify'

/** Altezza del menu Git in righe: messaggio di commit, pulsante Commit, la riga dei tre pulsanti e «Apri Git». */
const GIT_POPOVER_ROWS = 6

/** Righe del menu Notifiche: una per percorso (spente, di sistema, nel robottino). Il tasto «Apri» si aggiunge da solo. */
const NOTIFY_POPOVER_ROWS = 3

/** Menu Notifiche della barra: il robottino, con il percorso delle notifiche scelto con un clic. */
export function toggleNotifyPopover(anchor: BarAnchor): Promise<void> {
  return togglePopover('barnotify', anchor, async () => NOTIFY_POPOVER_ROWS)
}

/** Percorso attuale delle notifiche del robottino, per il menu. */
export async function readNotifyRoute(): Promise<NotifyRoute> {
  if (!hasStorage()) return 'system'
  const settings = await getStorage().readSettings()
  return notifyRouteOf(normalizeMascot(settings.mascot))
}

/** Imposta il percorso delle notifiche: cambia solo i due interruttori del robottino. */
export async function writeNotifyRoute(route: NotifyRoute): Promise<void> {
  const current = await getStorage().readSettings()
  await getStorage().patchSettings({
    mascot: { ...normalizeMascot(current.mascot), ...mascotPatchFor(route) },
  })
}

/**
 * Apre una sezione dell'app dal tasto di un menu della barra: chiude il menu, porta in primo piano
 * la finestra principale e la mostra. È lo stesso canale della cattura rapida e del menu dell'icona.
 */
export function openBarSection(section: BarSection, showMain: () => BrowserWindow): void {
  closeEventsPopover()
  showMain().webContents.send(IPC.events.quickOpen, { view: section })
}

export function toggleEventsPopover(anchor: BarAnchor): Promise<void> {
  return togglePopover('barevents', anchor, async () => (await listTodayEvents()).length)
}

/** Menu Git della barra: messaggio di commit, commit, fetch, pull e push sul repo più usato. */
export function toggleGitPopover(anchor: BarAnchor): Promise<void> {
  return togglePopover('bargit', anchor, async () => GIT_POPOVER_ROWS)
}

/** Menu della cronologia appunti: copia ed elimina direttamente dalla barra. */
export function toggleClipsPopover(anchor: BarAnchor): Promise<void> {
  return togglePopover('barclips', anchor, async () => (await listClips()).entries.length)
}

async function togglePopover(
  mode: PopoverMode,
  anchor: BarAnchor,
  count: () => Promise<number>,
): Promise<void> {
  if (popover && !popover.isDestroyed()) {
    closeEventsPopover()
    return
  }
  if (opening) return
  opening = true
  try {
    const rows = await count()
    const rect = popoverRect(anchor.bar, anchor.edge, anchor.area, rows, anchor.pointer)
    const created = new BrowserWindow({
      ...rect,
      frame: false,
      resizable: false,
      minimizable: false,
      maximizable: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      show: false,
      backgroundColor: BACKGROUND,
      webPreferences: SECURE_WEB_PREFERENCES,
    })
    popover = created
    created.once('ready-to-show', () => {
      created.show()
      created.focus()
    })
    // Come un menu: perso il fuoco, si chiude.
    created.on('blur', () => {
      if (!created.isDestroyed()) created.close()
    })
    created.on('closed', () => {
      if (popover === created) popover = null
    })
    loadRenderer(created, { mode })
  } finally {
    opening = false
  }
}

/**
 * Clic su una riga del menu. `calendar` apre il calendario; un evento con link Meet apre il link
 * nel browser interno, altrimenti porta al calendario. Gli eventi si rileggono dal disco: il renderer
 * manda solo l'id.
 */
export async function actOnEvent(id: string, showMain: () => BrowserWindow): Promise<void> {
  closeEventsPopover()
  const main = showMain()
  if (id !== 'calendar') {
    const event = (await listTodayEvents()).find((e) => e.id === id)
    if (event?.meetLink) {
      openInAppBrowser(main, event.meetLink)
      return
    }
  }
  main.webContents.send(IPC.events.quickOpen, { view: 'planner' })
}
