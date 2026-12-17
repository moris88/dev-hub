import {
  type ContextAction,
  type ContextItem,
  contextItems,
  MENU_WIDTH,
  menuSize,
} from '@shared/context-menu'
import { IPC } from '@shared/ipc'
import { app, BrowserWindow, type ContextMenuParams, screen, type WebContents } from 'electron'
import { loadRenderer, SECURE_WEB_PREFERENCES } from '../window'
import { openAssistWindow } from './assist'

/** Finestra senza cornice riusata per il menu (stile del menu «Altro»), creata alla prima apertura. */
let menuWin: BrowserWindow | null = null
let ready: Promise<void> | null = null
let current: { items: ContextItem[]; wc: WebContents; params: ContextMenuParams } | null = null

function ensureMenu(): { win: BrowserWindow; ready: Promise<void> } {
  if (menuWin && !menuWin.isDestroyed() && ready) return { win: menuWin, ready }
  const win = new BrowserWindow({
    width: MENU_WIDTH,
    height: 200,
    show: false,
    frame: false,
    // Trasparente e senza ombra di sistema: colore, bordo e ombra li dà il pannello, come nell'IDE (e nel tema chiaro).
    transparent: true,
    hasShadow: false,
    // Windows 11 disegnerebbe un bordo colorato e gli angoli arrotondati attorno a una finestra senza cornice:
    // li spegniamo, così il menu è quadrato e con lo stesso bordo di quello dell'IDE.
    thickFrame: false,
    roundedCorners: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    webPreferences: SECURE_WEB_PREFERENCES,
  })
  win.on('blur', () => hideMenu())
  win.on('closed', () => {
    menuWin = null
    ready = null
  })
  menuWin = win
  ready = new Promise((resolve) => win.webContents.once('did-finish-load', () => resolve()))
  loadRenderer(win, { mode: 'menu' })
  return { win, ready }
}

function hideMenu(): void {
  if (menuWin && !menuWin.isDestroyed() && menuWin.isVisible()) menuWin.hide()
}

async function showMenu(items: ContextItem[], wc: WebContents, params: ContextMenuParams): Promise<void> {
  current = { items, wc, params }
  const { win, ready: loaded } = ensureMenu()
  await loaded
  const { width, height } = menuSize(items)
  const point = screen.getCursorScreenPoint()
  const { workArea: a } = screen.getDisplayNearestPoint(point)
  const x = point.x + width > a.x + a.width ? point.x - width : point.x
  const y = point.y + height > a.y + a.height ? Math.max(a.y, point.y - height) : point.y
  win.setBounds({ x: Math.max(a.x, x), y, width, height })
  // Le voci viaggiano insieme all'apertura: niente secondo giro IPC prima di disegnare il menu.
  win.webContents.send(IPC.events.contextMenu, items)
  win.show()
  win.focus()
}

/** Voce scelta nel menu: esegue l'azione sulla pagina da cui è partito il clic destro. */
export function contextMenuPick(sender: WebContents, action: unknown): void {
  if (sender !== menuWin?.webContents) return
  hideMenu()
  const c = current
  current = null
  if (!c || c.wc.isDestroyed()) return
  const item = c.items.find((i) => i.action === action && i.enabled)
  if (item) run(item.action, c.wc, c.params)
}

export function contextMenuClose(sender: WebContents): void {
  if (sender === menuWin?.webContents) hideMenu()
}

function run(action: ContextAction, wc: WebContents, params: ContextMenuParams): void {
  if (action === 'translate' || action === 'ask') {
    openAssistWindow(action, params.selectionText)
    return
  }
  if (action === 'inspect') {
    wc.inspectElement(params.x, params.y)
    if (wc.isDevToolsOpened()) wc.devToolsWebContents?.focus()
    return
  }
  wc.focus()
  wc[action]()
}

/** Menu del tasto destro per ogni finestra e scheda del browser: modifica del testo, AI e Ispeziona. */
function attach(wc: WebContents): void {
  wc.on('context-menu', (_event, params) => {
    if (wc === menuWin?.webContents) return
    const f = params.editFlags
    const items = contextItems({
      isEditable: params.isEditable,
      hasSelection: params.selectionText.length > 0,
      canCut: f.canCut,
      canCopy: f.canCopy,
      canPaste: f.canPaste,
      canSelectAll: f.canSelectAll,
    })
    void showMenu(items, wc, params)
  })
}

export function setupContextMenu(): void {
  // La finestra del menu si crea all'avvio: la prima apertura non aspetta il caricamento della pagina.
  app.whenReady().then(() => ensureMenu())
  app.on('web-contents-created', (_e, wc) => {
    // I DevTools stessi hanno già il loro menu.
    if (wc.getType() === 'webview' || wc.getURL().startsWith('devtools://')) return
    attach(wc)
  })
  app.on('will-quit', () => menuWin?.destroy())
}
