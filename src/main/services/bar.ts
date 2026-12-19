import {
  BAR_MODULES,
  type BarEdge,
  type BarModuleId,
  type BarSettings,
  barModuleLabel,
  barRect,
  barSlots,
  DEFAULT_BAR,
  isVerticalEdge,
  type Rect,
  splitBarModules,
} from '@shared/bar'
import { TRAY_MUSIC } from '@shared/tray'
import { BrowserWindow, clipboard, type Display, screen } from 'electron'
import { loadRenderer, SECURE_WEB_PREFERENCES } from '../window'
import { getStorage, hasStorage } from './app-config'
import { notifyApp } from './app-notify'
import { placeWindowNative, releaseBarEdge, reserveBarEdge } from './appbar'
import {
  closeEventsPopover,
  toggleCapturePopover,
  toggleClipsPopover,
  toggleClockPopover,
  toggleEventsPopover,
  toggleGitPopover,
  toggleMorePopover,
  toggleMusicPopover,
  toggleNotifyPopover,
  toggleSectionsPopover,
  toggleSettingsPopover,
  toggleTimerPopover,
} from './bar-events'
import { pickScreenColor } from './color-picker'

const BACKGROUND = '#080d12'

/** Le barre attuali (una per schermo scelto): ricreate a ogni cambio di impostazioni o di schermi. */
let wins: BrowserWindow[] = []
let current: BarSettings = DEFAULT_BAR
let listening = false
/** Esegue le voci del menu dell'icona (sezioni, cattura, nota…): lo fornisce `index.ts`. */
let runTrayAction: ((id: string) => void) | null = null
export function setBarActionRunner(run: (id: string) => void): void {
  runTrayAction = run
}

export async function currentBarSettings(): Promise<BarSettings> {
  if (!hasStorage()) return DEFAULT_BAR
  return (await getStorage().readSettings()).bar
}

/** Schermo scelto; se non c'è più (scollegato) si usa quello principale. */
function displayFor(id: number | null): Display {
  return screen.getAllDisplays().find((d) => d.id === id) ?? screen.getPrimaryDisplay()
}

/** Libera il bordo prenotato prima di distruggere ogni barra: così l'area utile torna intera. */
function destroyBars(): void {
  for (const w of wins) {
    releaseBarEdge(w)
    if (!w.isDestroyed()) w.destroy()
  }
  wins = []
  booked.clear()
}

/** Rettangolo prenotato di ogni barra (DIP) e il suo fattore di scala: serve a rimetterla al suo posto. */
const booked = new Map<BrowserWindow, { rect: Rect; scale: number }>()

function placeBookedBars(): void {
  for (const [win, { rect, scale }] of booked) {
    if (win.isDestroyed()) continue
    placeWindowNative(win, rect, scale)
  }
}

/**
 * Windows può tenere la finestra più spessa dello spazio richiesto: si prenota lo spazio reale, sul bordo
 * scelto, così la parte in più non finisce sotto l'area dell'app.
 */
function fitToActual(rect: Rect, actual: Rect, edge: BarSettings['edge']): Rect {
  if (edge === 'left' || edge === 'right') {
    const x = edge === 'right' ? rect.x + rect.width - actual.width : rect.x
    return { ...rect, x, width: actual.width }
  }
  const y = edge === 'bottom' ? rect.y + rect.height - actual.height : rect.y
  return { ...rect, y, height: actual.height }
}

/**
 * Massimizzando o uscendo dal tutto schermo la finestra principale, Windows può spostare la barra
 * prenotata: la si rimette sul bordo, subito e dopo l'animazione.
 */
export function realignBars(): void {
  placeBookedBars()
  setTimeout(placeBookedBars, 300)
}

/** Schermi su cui va la barra: tutti, oppure quello scelto (o il principale). */
function targetDisplays(settings: BarSettings): Display[] {
  return settings.allDisplays ? screen.getAllDisplays() : [displayFor(settings.displayId)]
}

/** Mostra la barra su ogni schermo scelto (o la nasconde se è disattivata). */
export function applyBar(settings: BarSettings): void {
  current = settings
  destroyBars()
  if (!settings.enabled) return
  for (const display of targetDisplays(settings)) {
    createBar(display, settings)
  }
}

function createBar(display: Display, settings: BarSettings): void {
  // Dai bordi dello schermo, non dall'area utile: la prenotazione la riduce e farebbe scendere la barra a ogni ricreazione.
  const edgeRect = barRect(display.bounds, settings.edge, settings.size)
  const created = new BrowserWindow({
    ...edgeRect,
    frame: false,
    // Su Windows il bordo di ridimensionamento invisibile spostava il contenuto di qualche pixel: senza, la barra è a filo.
    thickFrame: false,
    roundedCorners: false,
    // Con `resizable: false` Electron blocca min e max sull'altezza di creazione: la barra non si poteva più riportare a 36 px.
    // Senza bordo di ridimensionamento (`thickFrame: false`) non si può comunque trascinarla.
    resizable: true,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    // Non sta sopra tutto: così non copre la barra del titolo e i tasti delle finestre, anche a tutto schermo.
    alwaysOnTop: false,
    skipTaskbar: true,
    show: false,
    backgroundColor: BACKGROUND,
    webPreferences: SECURE_WEB_PREFERENCES,
  })
  wins.push(created)
  // Si applica il rettangolo e si prenota lo spazio che Windows concede davvero (può essere più alto di quello chiesto).
  created.setBounds(edgeRect)
  const wanted = fitToActual(edgeRect, created.getBounds(), settings.edge)
  // Su Windows il bordo viene riservato: le finestre massimizzate non coprono più la barra.
  const reserved = reserveBarEdge(created, wanted, settings.edge, display.scaleFactor)
  if (reserved) booked.set(created, { rect: reserved, scale: display.scaleFactor })
  // Senza prenotazione (non Windows, o binding assente) si resta sopra la barra delle applicazioni.
  created.setBounds(reserved ?? barRect(display.workArea, settings.edge, settings.size))
  // Mostrata senza rubare il fuoco: si usa con un clic senza interrompere il lavoro.
  created.once('ready-to-show', () => created.showInactive())
  // Windows sposta la barra prenotata sull'area utile alla visualizzazione: la si rimette sul bordo prenotato.
  created.once('show', placeBookedBars)
  created.on('closed', () => {
    wins = wins.filter((w) => w !== created)
    booked.delete(created)
  })
  loadRenderer(created, { mode: 'bar' })
}

/** All'avvio: applica le impostazioni salvate e segue i cambi di schermo (ricollegare un monitor). */
export async function startBar(): Promise<void> {
  applyBar(await currentBarSettings())
  if (listening) return
  listening = true
  const reapply = () => applyBar(current)
  // Cambia solo l'area utile (la barra prenotata la riduce): non è un cambio di schermo.
  // Ricrearla qui farebbe un ciclo infinito: la barra si riprenota, l'area cambia, di nuovo.
  screen.on('display-metrics-changed', (_event, _display, changed) => {
    if (changed.length > 0 && changed.every((m) => m === 'workArea')) return
    reapply()
  })
  screen.on('display-added', reapply)
  screen.on('display-removed', reapply)
}

export function stopBar(): void {
  closeEventsPopover()
  destroyBars()
}

/** Il contagocce copia il colore negli appunti (così finisce anche nella cronologia). */
async function pickColorToClipboard(): Promise<void> {
  const hex = await pickScreenColor()
  if (!hex) return
  await clipboard.writeText(hex)
  await notifyApp('Colore copiato', `${hex} è negli appunti.`)
}

/**
 * Esegue un modulo della barra. Accetta gli id dell'elenco noto e i comandi del lettore musicale
 * (usati dal menu «Musica», non come moduli della barra).
 */
export async function runBarAction(id: string): Promise<void> {
  const known = BAR_MODULES.some((m) => m.id === id) || TRAY_MUSIC.some((m) => m.id === id)
  if (!known) throw new Error('Voce della barra non valida.')
  if (id === 'color-picker') return pickColorToClipboard()
  if (id === 'events') {
    const anchor = barAnchor()
    if (anchor) await toggleEventsPopover(anchor)
    return
  }
  if (id === 'clock') {
    const anchor = barAnchor()
    if (anchor) await toggleClockPopover(anchor)
    return
  }
  if (id === 'notifications') {
    const anchor = barAnchor()
    if (anchor) await toggleNotifyPopover(anchor)
    return
  }
  if (id === 'capture' || id === 'music' || id === 'timer') {
    // Menu con i comandi del modulo: cattura, musica o timer rapido.
    const anchor = barAnchor()
    if (!anchor) return
    if (id === 'capture') await toggleCapturePopover(anchor)
    else if (id === 'music') await toggleMusicPopover(anchor)
    else await toggleTimerPopover(anchor)
    return
  }
  if (id === 'open-settings') {
    // Le sottosezioni di Impostazioni in un menu accanto alla barra.
    const anchor = barAnchor()
    if (anchor) await toggleSettingsPopover(anchor)
    return
  }
  if (id === 'sections') {
    // Tutte le sezioni dell'app per categoria, in un menu accanto alla barra.
    const anchor = barAnchor()
    if (anchor) await toggleSectionsPopover(anchor)
    return
  }
  if (id === 'clipboard') {
    // Elenco degli appunti in un menu accanto alla barra, con copia ed elimina.
    const anchor = barAnchor()
    if (anchor) await toggleClipsPopover(anchor)
    return
  }
  if (id === 'open-git') {
    // Commit e sincronizzazione del repo più usato, in un menu accanto alla barra.
    const anchor = barAnchor()
    if (anchor) await toggleGitPopover(anchor)
    return
  }
  runTrayAction?.(id)
}

/**
 * Cattura dal menu «Cattura»: il menu si chiude prima, così la schermata non include la finestra
 * della barra. Usa le stesse voci del menu dell'icona.
 */
export async function runCaptureFromBar(mode: 'region' | 'all'): Promise<void> {
  closeEventsPopover()
  await runTrayAction?.(mode === 'region' ? 'capture-region' : 'capture-all')
}

/** Icone che non entrano nell'ultima barra aperta: le mostra il menu «Altre». */
let moreHidden: BarModuleId[] = []

/**
 * Apre il menu «Altre» della barra sotto il cursore, con le icone che non entrano nella sua lunghezza.
 * Il calcolo è lo stesso del renderer (`splitBarModules`), così le icone coincidono.
 */
export async function openBarMore(): Promise<void> {
  const anchor = barAnchor()
  if (!anchor) return
  const length = isVerticalEdge(current.edge) ? anchor.bar.height : anchor.bar.width
  moreHidden = splitBarModules(current.modules, barSlots(length, current.size)).hidden
  if (moreHidden.length === 0) return
  await toggleMorePopover(anchor, moreHidden.length)
}

/** Le icone del menu «Altre», con il nome da mostrare. */
export function barMoreItems(): { id: BarModuleId; label: string }[] {
  return moreHidden.map((id) => ({ id, label: barModuleLabel(id) }))
}

/** Posizione della barra attuale, per ancorarci il menu degli eventi. */
function barAnchor(): {
  bar: Rect
  edge: BarEdge
  area: Rect
  pointer: { x: number; y: number }
} | null {
  // Il clic sull'icona avviene col cursore sopra di lei: si usa la barra sotto il cursore e il suo schermo.
  const pointer = screen.getCursorScreenPoint()
  const win =
    wins.find((w) => {
      if (w.isDestroyed()) return false
      const b = w.getBounds()
      return pointer.x >= b.x && pointer.x < b.x + b.width && pointer.y >= b.y && pointer.y < b.y + b.height
    }) ?? wins.find((w) => !w.isDestroyed())
  if (!win) return null
  return {
    bar: win.getBounds(),
    edge: current.edge,
    area: screen.getDisplayNearestPoint(pointer).workArea,
    pointer,
  }
}

/** Schermi disponibili per la scelta in Impostazioni → Barra. */
export function listBarDisplays(): {
  id: number
  label: string
  primary: boolean
}[] {
  const primary = screen.getPrimaryDisplay().id
  return screen.getAllDisplays().map((d, i) => ({
    id: d.id,
    label: `Schermo ${i + 1} · ${d.bounds.width}×${d.bounds.height}${d.id === primary ? ' (principale)' : ''}`,
    primary: d.id === primary,
  }))
}
