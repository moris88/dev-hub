import { join } from 'node:path'
import { app, BrowserWindow, type WebPreferences } from 'electron'
import { askCloseAction, isQuitting } from './services/app-lifecycle'
import { openInAppBrowser } from './services/browser'

// L'app ha un solo tema scuro.
const BACKGROUND = '#080d12'

/** Icona dell'app: la stessa per finestra principale, post-it e installer. */
/** Deve coincidere con `appId` in package.json (electron-builder). */
export const APP_USER_MODEL_ID = 'it.maurizio.devhub'
// Su Linux (e macOS) Electron non legge i file .ico: lì si usa il PNG.
export const APP_ICON_PATH = join(
  app.getAppPath(),
  'build',
  process.platform === 'win32' ? 'icon.ico' : 'icon.png',
)

/** Preferenze di sicurezza comuni a tutte le finestre (principale e post-it). */
export const SECURE_WEB_PREFERENCES: WebPreferences = {
  preload: join(__dirname, '../preload/index.js'),
  contextIsolation: true,
  sandbox: true,
  nodeIntegration: false,
}

/**
 * Carica il renderer nella finestra. I parametri (es. mode=sticky&id=...) finiscono nell'URL
 * e permettono al renderer di capire quale vista mostrare.
 */
export function loadRenderer(win: BrowserWindow, query: Record<string, string> = {}): void {
  const devUrl = process.env.ELECTRON_RENDERER_URL
  if (devUrl) {
    const url = new URL(devUrl)
    for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v)
    void win.loadURL(url.toString())
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'), { query })
  }
}

/** Crea la finestra principale con le impostazioni di sicurezza consigliate. */
export function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1000,
    minHeight: 640,
    show: false, // mostra la finestra solo a rendering pronto
    icon: APP_ICON_PATH,
    // Senza cornice di sistema: i pulsanti min/max/chiudi sono nell'app (components/WindowControls.tsx).
    frame: false,
    // Windows 11 arrotonderebbe gli angoli e disegnerebbe un bordo attorno a una finestra senza cornice:
    // li spegniamo, come nei menu, così la finestra è squadrata come il resto dell'app.
    thickFrame: false,
    roundedCorners: false,
    backgroundColor: BACKGROUND,
    autoHideMenuBar: true,
    webPreferences: SECURE_WEB_PREFERENCES,
  })

  win.once('ready-to-show', () => {
    win.show()
    // DevTools solo con `pnpm dev` (l'URL del dev server esiste solo lì), in una finestra a parte.
    if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) win.webContents.openDevTools({ mode: 'detach' })
  })

  // Alla X si chiede: metti in background (tray) oppure chiudi l'app.
  win.on('close', (event) => {
    if (isQuitting()) return
    event.preventDefault()
    void askCloseAction(win)
  })

  // I link esterni si aprono nel browser interno (nuova scheda), non in una finestra Electron.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) openInAppBrowser(win, url)
    return { action: 'deny' }
  })
  // La finestra non deve mai navigare via dall'app.
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(process.env.ELECTRON_RENDERER_URL ?? 'file://')) event.preventDefault()
  })

  loadRenderer(win)
  return win
}
