import {
  type CaptureMode,
  type CaptureScreen,
  captureFileName,
  normalizeRect,
  screenLabel,
} from '@shared/capture'
import { BrowserWindow, type Display, desktopCapturer, type NativeImage, screen } from 'electron'
import { loadRenderer, SECURE_WEB_PREFERENCES } from '../window'

interface Shot {
  display: Display
  image: NativeImage
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
let busy = false

export function listScreens(): CaptureScreen[] {
  const primary = screen.getPrimaryDisplay().id
  return screen.getAllDisplays().map((d, i) => ({
    id: String(d.id),
    label: screenLabel(
      i,
      Math.round(d.size.width * d.scaleFactor),
      Math.round(d.size.height * d.scaleFactor),
      d.id === primary,
    ),
    primary: d.id === primary,
  }))
}

/** Istantanea alla risoluzione reale dello schermo (una richiesta per schermo: ognuno ha la sua scala). */
async function grab(display: Display, index: number): Promise<Shot> {
  const size = {
    width: Math.max(1, Math.round(display.size.width * display.scaleFactor)),
    height: Math.max(1, Math.round(display.size.height * display.scaleFactor)),
  }
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size })
  const source = sources.find((s) => s.display_id === String(display.id)) ?? sources[index]
  if (!source || source.thumbnail.isEmpty())
    throw new Error("Windows non ha restituito l'immagine dello schermo.")
  return { display, image: source.thumbnail }
}

/** Nasconde le finestre di Dev Hub (principale e post-it) per non finire nella cattura, poi le riporta. */
async function withAppHidden<T>(fn: () => Promise<T>): Promise<T> {
  const hidden = BrowserWindow.getAllWindows().filter((w) => !w.isDestroyed() && w.isVisible())
  for (const w of hidden) w.hide()
  await sleep(250) // il tempo che Windows ridisegni lo schermo senza le finestre
  try {
    return await fn()
  } finally {
    for (const w of hidden) if (!w.isDestroyed()) w.show()
  }
}

// ───────── Selezione di una porzione ─────────

let region: { win: BrowserWindow; dataUrl: string; shot: Shot; done: (png: Buffer | null) => void } | null =
  null

function closeRegion(png: Buffer | null): void {
  const current = region
  region = null
  if (!current) return
  if (!current.win.isDestroyed()) current.win.close()
  current.done(png)
}

function selectRegion(shot: Shot): Promise<Buffer | null> {
  return new Promise((resolve) => {
    const { x, y, width, height } = shot.display.bounds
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
    region = { win, dataUrl: shot.image.toDataURL(), shot, done: resolve }
    win.once('ready-to-show', () => {
      win.show()
      win.focus()
    })
    // Se la finestra sparisce senza risposta (chiusa da Windows) si annulla.
    win.on('closed', () => {
      if (region?.win === win) closeRegion(null)
    })
    loadRenderer(win, { mode: 'region' })
  })
}

/** Istantanea per l'overlay che la chiede; null se il mittente non è l'overlay. */
export function regionShot(webContentsId: number): { url: string; width: number; height: number } | null {
  if (!region || region.win.webContents.id !== webContentsId) return null
  const { width, height } = region.shot.image.getSize()
  return { url: region.dataUrl, width, height }
}

/** Esito dell'overlay: rettangolo in pixel dell'immagine o null (annullato). Ignora mittenti estranei. */
export function regionDone(webContentsId: number, rect: unknown): void {
  if (!region || region.win.webContents.id !== webContentsId) return
  const { width, height } = region.shot.image.getSize()
  const r = normalizeRect(rect, width, height)
  closeRegion(r ? region.shot.image.crop(r).toPNG() : null)
}

// ───────── Cattura ─────────

export interface CapturedFile {
  name: string
  png: Buffer
}

/** Cattura secondo la modalità; per la porzione, lista vuota se l'utente annulla. */
export async function capture(mode: CaptureMode): Promise<CapturedFile[]> {
  if (busy) throw new Error('Una cattura è già in corso.')
  busy = true
  try {
    return await withAppHidden(async () => {
      const displays = screen.getAllDisplays()
      const now = new Date()
      if (mode.kind === 'region') {
        const under = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
        const shot = await grab(
          under,
          Math.max(
            0,
            displays.findIndex((d) => d.id === under.id),
          ),
        )
        const png = await selectRegion(shot)
        return png ? [{ name: captureFileName(now, 'porzione'), png }] : []
      }
      const wanted = mode.kind === 'screen' ? displays.filter((d) => String(d.id) === mode.id) : displays
      if (wanted.length === 0) throw new Error('Schermo non trovato: collegamento cambiato?')
      const out: CapturedFile[] = []
      for (const d of wanted) {
        const index = displays.findIndex((x) => x.id === d.id)
        const shot = await grab(d, index)
        out.push({ name: captureFileName(now, `schermo-${index + 1}`), png: shot.image.toPNG() })
      }
      return out
    })
  } finally {
    busy = false
  }
}
