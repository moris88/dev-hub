import { BAR_MODULES, type BarEdge, type BarSettings, barRect, DEFAULT_BAR, type Rect } from '@shared/bar'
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
  toggleMusicPopover,
  toggleNotifyPopover,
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
    resizable: false,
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
  // Su Windows il bordo viene riservato: le finestre massimizzate non coprono più la barra.
  const booked = reserveBarEdge(created, edgeRect, settings.edge, display.scaleFactor)
  // Senza prenotazione (non Windows, o binding assente) si resta sopra la barra delle applicazioni.
  created.setBounds(booked ?? barRect(display.workArea, settings.edge, settings.size))
  // Mostrata senza rubare il fuoco: si usa con un clic senza interrompere il lavoro.
  created.once('ready-to-show', () => created.showInactive())
  // Windows sposta la barra prenotata sull'area utile alla visualizzazione: la si rimette sul bordo prenotato.
  created.once('show', () => {
    if (booked) placeWindowNative(created, booked, display.scaleFactor)
  })
  created.on('closed', () => {
    wins = wins.filter((w) => w !== created)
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

/** Esegue un modulo della barra. Accetta solo gli id dell'elenco noto. */
export async function runBarAction(id: string): Promise<void> {
  if (!BAR_MODULES.some((m) => m.id === id)) throw new Error('Voce della barra non valida.')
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
