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
import { barSectionRows } from '@shared/bar-sections'
import { type BarTerminal, normalizeBarTerminals } from '@shared/bar-terminals'
import { IPC } from '@shared/ipc'
import { normalizeMascot } from '@shared/mascot'
import { weekKeyOf } from '@shared/remote'
import { SETTINGS_CATEGORIES, type SettingsCategory } from '@shared/settings-categories'
import { TIMER_PRESETS } from '@shared/timers'
import { BrowserWindow, screen, type WebContents } from 'electron'
import { loadRenderer, SECURE_WEB_PREFERENCES } from '../window'
import { getStorage, hasStorage } from './app-config'
import { recentNotices } from './app-notify'
import { openInAppBrowser } from './browser'
import { listClips } from './clipboard-history'
import { gcalEvents } from './google-calendar'

const BACKGROUND = '#080d12'

/** Il menu aperto accanto alla barra (uno alla volta). */
let popover: BrowserWindow | null = null
/** Una finestra per tipo di menu, creata alla prima apertura e poi riusata: riaprirla è immediato. */
const popovers = new Map<PopoverMode, BrowserWindow>()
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

/** Nasconde il menu aperto: la finestra resta in memoria per la prossima apertura. */
export function closeEventsPopover(): void {
  if (popover && !popover.isDestroyed()) popover.hide()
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
  | 'barevents'
  | 'barclips'
  | 'bargit'
  | 'barnotify'
  | 'barcapture'
  | 'barmusic'
  | 'bartimer'
  | 'barclock'
  | 'barmore'
  | 'barsections'
  | 'barsettings'

/** Menu del tasto «Impostazioni»: una riga per sottosezione. */
export function toggleSettingsPopover(anchor: BarAnchor): Promise<void> {
  return togglePopover('barsettings', anchor, async () => SETTINGS_CATEGORIES.length)
}

/**
 * Apre Impostazioni alla sottosezione scelta: il renderer della finestra principale la mostra
 * subito, con la stessa richiesta di apertura usata dalle altre sezioni della barra.
 */
export function openBarSettings(category: SettingsCategory, showMain: () => BrowserWindow): void {
  closeEventsPopover()
  showMain().webContents.send(IPC.events.quickOpen, { view: 'settings', settingsCategory: category })
}

/** Menu «Altre»: una riga per icona nascosta (il contenuto arriva dal servizio della barra). */
export function toggleMorePopover(anchor: BarAnchor, hiddenCount: number): Promise<void> {
  return togglePopover('barmore', anchor, async () => hiddenCount)
}

/** Menu «Tutte le sezioni»: tutte le sezioni dell'app per categoria. */
export function toggleSectionsPopover(anchor: BarAnchor): Promise<void> {
  return togglePopover('barsections', anchor, async () => barSectionRows())
}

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

/** Il brano si ripubblica ogni 2 s (heartbeat): si avvisa le finestre solo quando cambia davvero. */
export function setMusicSnapshot(raw: unknown): void {
  const next = normalizeMusicSnapshot(raw)
  if (next.title === music.title && next.playing === music.playing) return
  music = next
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(IPC.events.barMusic, music)
  }
}

/** Terminali aperti, pubblicati dalla finestra principale: il menu del robottino e l'icona beige li usano. */
let terminals: BarTerminal[] = []

export function getBarTerminals(): BarTerminal[] {
  return terminals
}

export function setBarTerminals(raw: unknown): void {
  terminals = normalizeBarTerminals(raw)
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(IPC.events.barTerminals, terminals)
  }
}

/** Porta alla sezione del terminale scelto, con la sua sottosezione o repo. */
export function openBarTerminal(raw: unknown, showMain: () => BrowserWindow): void {
  const [terminal] = normalizeBarTerminals([raw])
  if (!terminal) throw new Error('Terminale non valido.')
  closeEventsPopover()
  showMain().webContents.send(IPC.events.quickOpen, {
    view: terminal.view,
    ...(terminal.tool ? { tool: terminal.tool } : {}),
    ...(terminal.repoId ? { repoId: terminal.repoId } : {}),
  })
}

/** Menu Notifiche della barra: il robottino, con il percorso delle notifiche e le ultime notifiche. */
export function toggleNotifyPopover(anchor: BarAnchor): Promise<void> {
  return togglePopover(
    'barnotify',
    anchor,
    async () =>
      NOTIFY_POPOVER_ROWS +
      Math.max(1, recentNotices().length) +
      (terminals.length > 0 ? terminals.length + 1 : 0),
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
    const existing = popovers.get(mode)
    if (!existing || existing.isDestroyed()) {
      // Prima apertura di questo menu: la finestra si mostra quando il renderer è pronto.
      createPopover(mode, rect)
      return
    }
    popover = existing
    existing.setBounds(rect)
    existing.webContents.send(IPC.events.barPopoverOpen)
    existing.show()
    existing.focus()
  } finally {
    opening = false
  }
}

/** Crea la finestra di un menu della barra (senza cornice, sopra le altre) e la carica. */
function createPopover(mode: PopoverMode, rect: Rect): void {
  const win = new BrowserWindow({
    ...rect,
    frame: false,
    // Squadrato come il menu del tasto destro: niente angoli arrotondati di Windows 11.
    roundedCorners: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    backgroundColor: BACKGROUND,
    webPreferences: SECURE_WEB_PREFERENCES,
  })
  popovers.set(mode, win)
  popover = win
  win.once('ready-to-show', () => {
    if (popover !== win || win.isDestroyed()) return
    win.show()
    win.focus()
  })
  // Come un menu: perso il fuoco, si nasconde.
  win.on('blur', () => {
    if (popover === win) closeEventsPopover()
  })
  win.on('closed', () => {
    if (popovers.get(mode) === win) popovers.delete(mode)
    if (popover === win) popover = null
  })
  loadRenderer(win, { mode })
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
