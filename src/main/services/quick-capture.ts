import { BrowserWindow, globalShortcut, screen } from 'electron'
import { loadRenderer, SECURE_WEB_PREFERENCES } from '../window'

let win: BrowserWindow | null = null
let registered: string | null = null

const WIDTH = 640
const HEIGHT = 240

export function closeQuickWindow(): void {
  if (win && !win.isDestroyed()) win.close()
  win = null
}

/** Mini finestra sempre in primo piano per aggiungere al volo nota, task, documento, codice, richiesta API, email o domanda all'AI. */
export function openQuickWindow(): void {
  if (win && !win.isDestroyed()) {
    win.show()
    win.focus()
    return
  }
  const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  win = new BrowserWindow({
    width: WIDTH,
    height: HEIGHT,
    x: Math.round(workArea.x + (workArea.width - WIDTH) / 2),
    y: Math.round(workArea.y + workArea.height * 0.22),
    frame: false,
    // Squadrata come il resto dell'app: Windows 11 non deve arrotondarne gli angoli.
    roundedCorners: false,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    backgroundColor: '#080d12',
    webPreferences: SECURE_WEB_PREFERENCES,
  })
  win.once('ready-to-show', () => {
    win?.show()
    win?.focus()
  })
  // Come un launcher: perdendo il focus si chiude.
  win.on('blur', () => closeQuickWindow())
  win.on('closed', () => {
    win = null
  })
  loadRenderer(win, { mode: 'quick' })
}

/** (Ri)registra la scorciatoia globale. Restituisce false se non è valida o è già usata da un'altra app. */
export function applyQuickShortcut(enabled: boolean, accelerator: string): boolean {
  if (registered) {
    globalShortcut.unregister(registered)
    registered = null
  }
  if (!enabled) return true
  try {
    const ok = globalShortcut.register(accelerator, openQuickWindow)
    if (ok) registered = accelerator
    return ok
  } catch {
    return false
  }
}

export function disposeQuickCapture(): void {
  globalShortcut.unregisterAll()
  closeQuickWindow()
}
