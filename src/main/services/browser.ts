import { randomUUID } from 'node:crypto'
import {
  type BrowserBounds,
  type BrowserError,
  type BrowserTabState,
  httpError,
  isWebUrl,
  loadErrorMessage,
  type TabAction,
} from '@shared/browser'
import { IPC } from '@shared/ipc'
import { type BrowserWindow, type Session, session, type WebContents, WebContentsView } from 'electron'
import { handleDownload } from './browser-download'
import { recordTitle, recordVisit } from './browser-history'
import { mediaAllowed, requestMedia } from './browser-permissions'

/**
 * Browser interno: ogni scheda è una WebContentsView nella finestra principale, in una partizione
 * persistente separata dalla sessione dell'app (cookie e cache restano tra un avvio e l'altro).
 * Nessun preload dell'app, niente Node, sandbox attiva; solo http/https.
 */
export const BROWSER_PARTITION = 'persist:browser'

const WEB_PREFERENCES = {
  partition: BROWSER_PARTITION,
  contextIsolation: true,
  sandbox: true,
  nodeIntegration: false,
  webviewTag: false,
} as const

/** Permessi concessi ai siti; microfono e webcam (`media`) si chiedono all'utente, tutto il resto è negato. */
const ALLOWED_PERMISSIONS = new Set(['clipboard-sanitized-write', 'fullscreen'])

interface Tab {
  view: WebContentsView
  win: BrowserWindow
  siteId: string | null
  /** Errore dell'ultimo caricamento e indirizzo che non si è caricato. */
  error: BrowserError | null
  failedUrl: string
}

const tabs = new Map<string, Tab>()
let sessionReady = false

function browserSession(): Session {
  const ses = session.fromPartition(BROWSER_PARTITION)
  if (sessionReady) return ses
  sessionReady = true
  ses.setPermissionRequestHandler((wc, permission, callback, details) => {
    if (permission !== 'media') return callback(ALLOWED_PERMISSIONS.has(permission))
    const types = 'mediaTypes' in details ? (details.mediaTypes ?? []) : []
    const win = [...tabs.values()].find((t) => t.view.webContents === wc)?.win
    void requestMedia(win, details.requestingUrl || wc.getURL(), types).then(callback)
  })
  ses.setPermissionCheckHandler((_wc, permission, requestingOrigin) =>
    permission === 'media' ? mediaAllowed(requestingOrigin) : ALLOWED_PERMISSIONS.has(permission),
  )
  // Download: una finestra chiede se metterlo negli Allegati dell'app o in una cartella a scelta.
  ses.on('will-download', (_event, item, wc) => {
    if (!isWebUrl(item.getURL())) return item.cancel()
    const win = [...tabs.values()].find((t) => t.view.webContents === wc)?.win
    handleDownload(item, win)
  })
  return ses
}

function stateOf(id: string, tab: Tab): BrowserTabState {
  const wc = tab.view.webContents
  return {
    id,
    siteId: tab.siteId,
    url: tab.error?.kind === 'network' ? tab.failedUrl || wc.getURL() : wc.getURL(),
    title: wc.getTitle(),
    loading: wc.isLoading(),
    error: tab.error,
    canGoBack: wc.navigationHistory.canGoBack(),
    canGoForward: wc.navigationHistory.canGoForward(),
  }
}

function emit(id: string): void {
  const tab = tabs.get(id)
  if (!tab || tab.win.isDestroyed() || tab.view.webContents.isDestroyed()) return
  tab.win.webContents.send(IPC.events.browserTab, stateOf(id, tab))
}

/** Regole comuni alle schede e ai popup: niente navigazioni fuori da http/https. */
function guard(wc: WebContents): void {
  const block = (event: { preventDefault: () => void }, url: string) => {
    if (!isWebUrl(url)) event.preventDefault()
  }
  wc.on('will-navigate', block)
  wc.on('will-redirect', block)
  wc.on('will-attach-webview', (event) => event.preventDefault())
}

function wire(id: string, tab: Tab): void {
  const wc = tab.view.webContents
  guard(wc)
  for (const name of [
    'did-start-loading',
    'did-stop-loading',
    'did-navigate',
    'did-navigate-in-page',
    'page-title-updated',
  ] as const)
    wc.on(name as 'did-start-loading', () => emit(id))
  wc.on('did-start-navigation', (details) => {
    if (details.isMainFrame && !details.isSameDocument) tab.error = null
  })
  // Senza questo una pagina che non si carica (DNS, certificato, server giù) resta bianca e muta.
  // Risposte 4xx/5xx: al posto di una pagina spesso bianca si mostra la pagina di errore dell'app.
  wc.on('did-navigate', (_event, url, code, statusText) => {
    tab.error = httpError(code, statusText)
    if (tab.error) emit(id)
    else recordVisit(url, wc.getTitle())
  })
  wc.on('did-navigate-in-page', (_event, url, isMainFrame) => {
    if (isMainFrame) recordVisit(url, wc.getTitle())
  })
  wc.on('page-title-updated', (_event, title) => recordTitle(wc.getURL(), title))
  wc.on('did-fail-load', (_event, code, description, url, isMainFrame) => {
    const message = isMainFrame ? loadErrorMessage(code, description) : null
    if (!message) return
    tab.error = message
    tab.failedUrl = url
    emit(id)
  })
  wc.setWindowOpenHandler(({ url, disposition }) => {
    if (!isWebUrl(url)) return { action: 'deny' }
    // Link con target=_blank: nuova scheda nell'app.
    if (disposition === 'foreground-tab' || disposition === 'background-tab') {
      const newId = createTab(tab.win, url, null)
      if (newId) tab.win.webContents.send(IPC.events.browserOpened, newId)
      return { action: 'deny' }
    }
    // window.open (es. accesso OAuth): finestra a parte che tiene `opener`, stessa partizione.
    return {
      action: 'allow',
      overrideBrowserWindowOptions: {
        autoHideMenuBar: true,
        parent: tab.win,
        webPreferences: WEB_PREFERENCES,
      },
    }
  })
  wc.on('did-create-window', (child) => {
    guard(child.webContents)
    child.webContents.setWindowOpenHandler(({ url }) =>
      isWebUrl(url)
        ? {
            action: 'allow',
            overrideBrowserWindowOptions: {
              autoHideMenuBar: true,
              webPreferences: WEB_PREFERENCES,
            },
          }
        : { action: 'deny' },
    )
  })
}

/** Crea una scheda e carica l'indirizzo; null se l'indirizzo non è http/https. */
export function createTab(win: BrowserWindow, url: string, siteId: string | null): string | null {
  if (!isWebUrl(url)) return null
  browserSession()
  const view = new WebContentsView({ webPreferences: WEB_PREFERENCES })
  view.setVisible(false)
  const id = randomUUID()
  const tab: Tab = { view, win, siteId, error: null, failedUrl: '' }
  tabs.set(id, tab)
  win.contentView.addChildView(view)
  wire(id, tab)
  void view.webContents.loadURL(url).catch(() => emit(id))
  win.once('closed', () => closeTab(id))
  emit(id)
  return id
}

/** Scheda della finestra che chiede (le altre finestre non vedono le schede altrui). */
function own(win: BrowserWindow | undefined, id: string): Tab | null {
  const tab = tabs.get(String(id ?? ''))
  return tab && win && tab.win === win ? tab : null
}

/** Mostra una scheda nel rettangolo dato e nasconde le altre; id null nasconde tutto. */
export function showTab(
  win: BrowserWindow | undefined,
  id: string | null,
  bounds: BrowserBounds | null,
): void {
  for (const [tid, tab] of tabs) {
    if (tab.win !== win) continue
    const visible = tid === id && bounds !== null && bounds.width > 0 && bounds.height > 0
    if (visible && bounds) tab.view.setBounds(bounds)
    tab.view.setVisible(visible)
  }
}

/** Apre un link dell'app in una nuova scheda del browser interno (false se non è un indirizzo web). */
export function openInAppBrowser(win: BrowserWindow, url: string): boolean {
  const id = createTab(win, url, null)
  if (!id) return false
  win.webContents.send(IPC.events.browserOpened, id)
  return true
}

export function navigateTab(win: BrowserWindow | undefined, id: string, url: string): boolean {
  const tab = own(win, id)
  if (!tab || !isWebUrl(url)) return false
  void tab.view.webContents.loadURL(url).catch(() => emit(id))
  return true
}

export function controlTab(win: BrowserWindow | undefined, id: string, action: TabAction): void {
  const tab = own(win, id)
  if (!tab) return
  const wc = tab.view.webContents
  if (action === 'back') wc.navigationHistory.goBack()
  else if (action === 'forward') wc.navigationHistory.goForward()
  else if (action === 'reload') {
    // Dopo un errore la pagina «corrente» è vuota: si riprova l'indirizzo che non si è caricato.
    if (tab.error?.kind === 'network' && tab.failedUrl) void wc.loadURL(tab.failedUrl).catch(() => undefined)
    else wc.reload()
  } else if (action === 'stop') wc.stop()
  else wc.openDevTools({ mode: 'detach' })
}

export function closeTab(id: string, win?: BrowserWindow): void {
  const tab = tabs.get(id)
  if (!tab || (win && tab.win !== win)) return
  tabs.delete(id)
  if (!tab.win.isDestroyed()) tab.win.contentView.removeChildView(tab.view)
  if (!tab.view.webContents.isDestroyed()) tab.view.webContents.close()
}

export function listTabs(win: BrowserWindow | undefined): BrowserTabState[] {
  return [...tabs].filter(([, t]) => t.win === win).map(([id, t]) => stateOf(id, t))
}

/** Cancella cookie, cache e dati dei siti del solo browser interno (non quelli dell'app). */
export async function clearBrowserData(): Promise<void> {
  const ses = browserSession()
  await ses.clearStorageData()
  await ses.clearCache()
}

/**
 * Testo visibile della pagina di una scheda di questa finestra, per l'AI. Lo script gira in un
 * mondo isolato: la pagina non può alterare `innerText` né le funzioni usate.
 */
export async function tabPageText(
  win: BrowserWindow | undefined,
  id: string,
): Promise<{ title: string; url: string; text: string }> {
  const tab = own(win, id)
  if (!tab || tab.view.webContents.isDestroyed()) throw new Error('Scheda non trovata.')
  const wc = tab.view.webContents
  if (tab.error) throw new Error('La pagina non si è caricata: niente da leggere.')
  const value: unknown = await wc.executeJavaScriptInIsolatedWorld(1001, [
    { code: 'document.body ? document.body.innerText : ""' },
  ])
  return { title: wc.getTitle(), url: wc.getURL(), text: typeof value === 'string' ? value : '' }
}
