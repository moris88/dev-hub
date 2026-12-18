import type { CaptureMode } from '@shared/capture'
import {
  type ContextAction,
  type ContextItem,
  contextItems,
  MENU_WIDTH,
  menuSize,
} from '@shared/context-menu'
import { newNote } from '@shared/factories'
import { IPC } from '@shared/ipc'
import { CAPTURES_OWNER } from '@shared/stored-files'
import {
  app,
  BrowserWindow,
  ClipboardItem,
  type ContextMenuParams,
  clipboard,
  screen,
  type WebContents,
} from 'electron'
import { loadRenderer, SECURE_WEB_PREFERENCES } from '../window'
import { getStorage, hasStorage } from './app-config'
import { notifyApp } from './app-notify'
import { openAssistWindow } from './assist'
import { addAttachment } from './attachments'
import { type CapturedFile, capture } from './screen-capture'
import { openStickyWindow } from './sticky-manager'

/** Finestra senza cornice riusata per il menu (stile del menu «Altro»), creata alla prima apertura. */
let menuWin: BrowserWindow | null = null
let ready: Promise<void> | null = null
let current: {
  items: ContextItem[]
  wc: WebContents
  params: ContextMenuParams
} | null = null
/** Ogni apertura ha un numero: una apertura superata non mostra più la finestra. */
let openId = 0
/** Risposta in attesa del renderer con l'altezza misurata (una sola per volta). */
let fitWaiter: ((height: number) => void) | null = null
/** Se il renderer non risponde, si mostra il menu con l'altezza stimata. */
const FIT_TIMEOUT_MS = 400
const MAX_HEIGHT = 2000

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

/** Aspetta l'altezza che il renderer misura dopo aver disegnato le voci (o la stima, se non arriva). */
function awaitFit(fallback: number): Promise<number> {
  return new Promise((resolve) => {
    const done = (height: number) => {
      clearTimeout(timer)
      if (fitWaiter === done) fitWaiter = null
      resolve(height)
    }
    const timer = setTimeout(() => done(fallback), FIT_TIMEOUT_MS)
    fitWaiter = done
  })
}

async function showMenu(items: ContextItem[], wc: WebContents, params: ContextMenuParams): Promise<void> {
  current = { items, wc, params }
  const id = ++openId
  const { win, ready: loaded } = ensureMenu()
  await loaded
  // La finestra si mostra solo quando contiene le voci giuste e ha l'altezza vera: niente menu a metà o sfarfallio.
  const fitted = awaitFit(menuSize(items).height)
  win.webContents.send(IPC.events.contextMenu, items)
  const height = await fitted
  if (id !== openId) return
  const { width } = menuSize(items)
  const point = screen.getCursorScreenPoint()
  const { workArea: a } = screen.getDisplayNearestPoint(point)
  const h = Math.min(height, a.height)
  const x = point.x + width > a.x + a.width ? point.x - width : point.x
  const y = point.y + h > a.y + a.height ? Math.max(a.y, point.y - h) : point.y
  win.setBounds({ x: Math.max(a.x, x), y, width, height: h })
  win.show()
  win.focus()
}

/** Il renderer comunica l'altezza misurata del menu appena disegnato. */
export function contextMenuFit(sender: WebContents, height: unknown): void {
  if (sender !== menuWin?.webContents || typeof height !== 'number' || !Number.isFinite(height)) return
  fitWaiter?.(Math.min(Math.max(Math.ceil(height), 1), MAX_HEIGHT))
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

const broadcastNotes = (): void => {
  for (const win of BrowserWindow.getAllWindows())
    if (!win.isDestroyed()) win.webContents.send(IPC.events.notesChanged)
}

/** Nota adesiva nuova, con il testo selezionato se c'è (come le altre note: resta nel Blocco note). */
async function stickyFromSelection(text: string): Promise<void> {
  if (!hasStorage()) {
    void notifyApp('Nota non creata', 'Scegli prima la cartella dei dati nelle impostazioni.')
    return
  }
  const note = await getStorage().saveNote(newNote({ content: text.slice(0, 20_000) }))
  broadcastNotes()
  openStickyWindow(note.id)
}

/** Cattura dal menu: va negli Allegati e negli appunti, come quella del «+» della barra laterale. */
async function captureFromMenu(mode: CaptureMode): Promise<void> {
  if (!hasStorage()) {
    void notifyApp('Cattura non riuscita', 'Scegli prima la cartella dei dati nelle impostazioni.')
    return
  }
  try {
    const files: CapturedFile[] = await capture(mode)
    if (!files.length) return
    for (const f of files) await addAttachment(CAPTURES_OWNER, f.name, f.png)
    const first = files[0]
    if (first)
      await clipboard
        .write([
          new ClipboardItem({
            'image/png': new Blob([new Uint8Array(first.png)], {
              type: 'image/png',
            }),
          }),
        ])
        .catch(() => undefined)
    void notifyApp(
      'Cattura salvata',
      files.length === 1 ? 'Copiata negli appunti e salvata negli Allegati' : 'Salvate negli Allegati',
    )
  } catch (e) {
    void notifyApp('Cattura non riuscita', e instanceof Error ? e.message : String(e))
  }
}

function run(action: ContextAction, wc: WebContents, params: ContextMenuParams): void {
  if (action === 'translate' || action === 'ask') {
    openAssistWindow(action, params.selectionText)
    return
  }
  if (action === 'sticky') {
    void stickyFromSelection(params.selectionText)
    return
  }
  if (action === 'captureRegion') {
    void captureFromMenu({ kind: 'region' })
    return
  }
  if (action === 'captureScreen') {
    void captureFromMenu({ kind: 'all' })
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
