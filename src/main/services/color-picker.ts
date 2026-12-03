import { BrowserWindow, desktopCapturer, screen } from 'electron'
import { loadRenderer, SECURE_WEB_PREFERENCES } from '../window'

/** Overlay aperti (uno per schermo) con la loro istantanea; l'esito si risolve una sola volta. */
const overlays = new Map<number, { win: BrowserWindow; dataUrl: string }>()
let settle: ((hex: string | null) => void) | null = null

function closeAll(): void {
  for (const { win } of overlays.values()) if (!win.isDestroyed()) win.close()
  overlays.clear()
}

function finish(hex: string | null): void {
  closeAll()
  const done = settle
  settle = null
  done?.(hex)
}

/** Istantanea (PNG data URL) di ogni schermo, nell'ordine di `screen.getAllDisplays()`. */
async function captureDisplays(): Promise<string[]> {
  const displays = screen.getAllDisplays()
  const max = displays.reduce(
    (m, d) => ({
      width: Math.max(m.width, Math.round(d.size.width * d.scaleFactor)),
      height: Math.max(m.height, Math.round(d.size.height * d.scaleFactor)),
    }),
    { width: 1, height: 1 },
  )
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: max })
  return displays.map((d, i) => {
    const source = sources.find((s) => s.display_id === String(d.id)) ?? sources[i]
    return source ? source.thumbnail.toDataURL() : ''
  })
}

/**
 * Contagocce a tutto schermo: cattura gli schermi, li mostra in finestre senza cornice con
 * cursore a croce e lente d'ingrandimento, e restituisce il colore cliccato (null se annullato).
 * Sostituisce `EyeDropper` di Chromium, la cui lente e il cui cursore si fermano ai bordi della finestra.
 */
export async function pickScreenColor(): Promise<string | null> {
  if (settle) return null // già in corso
  let shots: string[]
  try {
    shots = await captureDisplays()
  } catch (error) {
    console.error('[color-picker] cattura dello schermo non riuscita', error)
    throw new Error(`cattura dello schermo non riuscita (${error instanceof Error ? error.message : error}).`)
  }
  if (shots.some((s) => !s)) throw new Error("Windows non ha restituito l'immagine di uno schermo.")
  return new Promise<string | null>((resolve) => {
    settle = resolve
    screen.getAllDisplays().forEach((display, i) => {
      const { x, y, width, height } = display.bounds
      const win = new BrowserWindow({
        x,
        y,
        width,
        height,
        frame: false,
        resizable: false,
        movable: false,
        fullscreenable: false,
        skipTaskbar: true,
        hasShadow: false,
        alwaysOnTop: true,
        show: false,
        backgroundColor: '#000000',
        webPreferences: SECURE_WEB_PREFERENCES,
      })
      win.setAlwaysOnTop(true, 'screen-saver')
      overlays.set(win.webContents.id, { win, dataUrl: shots[i] ?? '' })
      win.once('ready-to-show', () => {
        win.show()
        if (i === 0) win.focus()
      })
      // Se un overlay sparisce senza risposta (es. chiuso da Windows) si annulla tutto.
      win.on('closed', () => {
        if (settle) finish(null)
      })
      loadRenderer(win, { mode: 'picker' })
    })
  })
}

/** Istantanea dello schermo dell'overlay che la chiede; null se il mittente non è un overlay. */
export function overlayShot(webContentsId: number): string | null {
  return overlays.get(webContentsId)?.dataUrl ?? null
}

/** Chiamata dall'overlay: colore scelto (`#rrggbb`) o null per annullare. Ignora mittenti estranei. */
export function overlayDone(webContentsId: number, hex: string | null): void {
  if (!overlays.has(webContentsId)) return
  finish(hex && /^#[0-9a-f]{6}$/i.test(hex) ? hex.toLowerCase() : null)
}
