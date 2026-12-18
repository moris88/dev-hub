import { dayKey } from '@shared/alarms'
import type { BarEdge, Rect } from '@shared/bar'
import { fitPopoverHeight, popoverRect, type TodayEvent, todayEvents } from '@shared/bar-events'
import {
  type BarMusicSnapshot,
  type BarSection,
  mascotPatchFor,
  type NotifyRoute,
  normalizeMusicSnapshot,
  notifyRouteOf,
} from '@shared/bar-popovers'
import { IPC } from '@shared/ipc'
import { normalizeMascot } from '@shared/mascot'
import { weekKeyOf } from '@shared/remote'
import { TIMER_PRESETS } from '@shared/timers'
import { BrowserWindow, screen, type WebContents } from 'electron'
import { loadRenderer, SECURE_WEB_PREFERENCES } from '../window'
import { getStorage, hasStorage } from './app-config'
import { recentNotices } from './app-notify'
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

type PopoverMode =
  'barevents' | 'barclips' | 'bargit' | 'barnotify' | 'barcapture' | 'barmusic' | 'bartimer' | 'barclock'

/** Altezza del menu Git in righe: messaggio di commit, pulsante Commit, la riga dei tre pulsanti e «Apri Git». */
const GIT_POPOVER_ROWS = 6

/** Righe del menu Notifiche: una per percorso (spente, di sistema, nel robottino). Il tasto «Apri» si aggiunge da solo. */
const NOTIFY_POPOVER_ROWS = 3

/** Righe del menu Cattura: porzione dello schermo e tutti gli schermi (il tasto «Apri» si aggiunge da solo). */
/** Righe del menu Orologio: data e prossimo evento (il calendario si aggiunge da solo). */
const CLOCK_POPOVER_ROWS = 2

const CAPTURE_POPOVER_ROWS = 2

/** Righe del menu Musica: titolo e comandi (il tasto «Apri» si aggiunge da solo). */
const MUSIC_POPOVER_ROWS = 2

/** Brano in riproduzione, pubblicato dalla finestra principale (il lettore vive lì). */
let music: BarMusicSnapshot = { title: null, playing: false }

export function getMusicSnapshot(): BarMusicSnapshot {
  return music
}

export function setMusicSnapshot(raw: unknown): void {
  music = normalizeMusicSnapshot(raw)
}

/** Menu Notifiche della barra: il robottino, con il percorso delle notifiche e le ultime notifiche. */
export function toggleNotifyPopover(anchor: BarAnchor): Promise<void> {
  return togglePopover(
    'barnotify',
    anchor,
    async () => NOTIFY_POPOVER_ROWS + Math.max(1, recentNotices().length),
  )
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

/** Orologio della barra: data, ora e prossimo evento di oggi, con il calendario. */
export function toggleClockPopover(anchor: BarAnchor): Promise<void> {
  return togglePopover('barclock', anchor, async () => CLOCK_POPOVER_ROWS)
}

/** Menu Git della barra: messaggio di commit, commit, fetch, pull e push sul repo più usato. */
export function toggleGitPopover(anchor: BarAnchor): Promise<void> {
  return togglePopover('bargit', anchor, async () => GIT_POPOVER_ROWS)
}

/** Menu della cronologia appunti: copia, elimina e cerca direttamente dalla barra (la ricerca è una riga). */
export function toggleClipsPopover(anchor: BarAnchor): Promise<void> {
  return togglePopover('barclips', anchor, async () => (await listClips()).entries.length + 1)
}

/** Menu Cattura della barra: porzione dello schermo, tutti gli schermi, apri le catture. */
export function toggleCapturePopover(anchor: BarAnchor): Promise<void> {
  return togglePopover('barcapture', anchor, async () => CAPTURE_POPOVER_ROWS)
}

/** Menu Musica della barra: brano in riproduzione, comandi e «Apri Musica». */
export function toggleMusicPopover(anchor: BarAnchor): Promise<void> {
  return togglePopover('barmusic', anchor, async () => MUSIC_POPOVER_ROWS)
}

/** Timer rapido: i tempi pronti più i countdown in corso (il tasto «Apri» si aggiunge da solo). */
export function toggleTimerPopover(anchor: BarAnchor): Promise<void> {
  return togglePopover('bartimer', anchor, async () => {
    const running = hasStorage()
      ? (await getStorage().listTimers()).filter((t) => t.state !== 'finished')
      : []
    return TIMER_PRESETS.length + running.length
  })
}

/**
 * Il renderer del menu misura il proprio contenuto e chiede l'altezza giusta: la finestra si adatta
 * (dentro lo schermo), senza scorrimento finché ci sta. Ignora i mittenti che non sono un menu.
 */
export function fitPopover(sender: WebContents, height: number): void {
  const win = BrowserWindow.fromWebContents(sender)
  if (!win || win.isDestroyed() || win !== popover) return
  const bounds = win.getBounds()
  const area = screen.getDisplayMatching(bounds).workArea
  const next = fitPopoverHeight(height, area)
  const y = Math.min(Math.max(bounds.y, area.y), area.y + area.height - next)
  win.setBounds({ x: bounds.x, y, width: bounds.width, height: next })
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
