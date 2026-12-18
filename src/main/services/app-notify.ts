import { type BarNotice, NOTICE_HISTORY_MAX } from '@shared/bar-popovers'
import { IPC } from '@shared/ipc'
import {
  DEFAULT_MASCOT,
  type MascotBubble,
  type MascotSettings,
  normalizeMascot,
  noticeRoute,
} from '@shared/mascot'
import { BrowserWindow, Notification } from 'electron'
import { getStorage, hasStorage } from './app-config'

const MAX_TITLE = 120
const MAX_BODY = 500

export interface NoticeOptions {
  onClick?: () => void
  /** Niente suono dalla notifica di sistema. */
  silent?: boolean
  /** Toast Windows personalizzato (la sveglia). Altrove, o se Windows lo rifiuta, ripiega su quello semplice. */
  toastXml?: string
}

/** Ultime notifiche, anche quando il robottino le tiene spente: il menu della barra le mostra. */
const notices: BarNotice[] = []

function recordNotice(title: string, body: string): void {
  notices.unshift({ title, body, at: new Date().toISOString() })
  notices.splice(NOTICE_HISTORY_MAX)
}

/** Notifiche recenti, dalla più nuova. */
export function recentNotices(): BarNotice[] {
  return [...notices]
}

/** Se le impostazioni non si leggono (dati non pronti) la notifica va comunque, con il predefinito. */
async function currentMascot(): Promise<MascotSettings> {
  if (!hasStorage()) return DEFAULT_MASCOT
  try {
    return normalizeMascot((await getStorage().readSettings()).mascot)
  } catch {
    return DEFAULT_MASCOT
  }
}

function showSystem(title: string, body: string, o: NoticeOptions): void {
  const plain = () => {
    const n = new Notification({ title, body, silent: o.silent })
    if (o.onClick) n.on('click', o.onClick)
    n.show()
  }
  if (!o.toastXml || process.platform !== 'win32') {
    plain()
    return
  }
  const n = new Notification({ title, body, toastXml: o.toastXml })
  if (o.onClick) n.on('click', o.onClick)
  n.on('failed', plain)
  n.show()
}

/**
 * Notifica dell'app. Secondo le impostazioni del robottino va di sistema, nel suo fumetto
 * (solo con l'app in primo piano) oppure non va da nessuna parte.
 */
export async function notifyApp(title: string, body: string, options: NoticeOptions = {}): Promise<void> {
  const shortTitle = title.slice(0, MAX_TITLE)
  const shortBody = body.slice(0, MAX_BODY)
  recordNotice(shortTitle, shortBody)
  const focused = BrowserWindow.getFocusedWindow() !== null
  const route = noticeRoute(await currentMascot(), focused)
  if (route === 'none') return
  if (route === 'bubble') {
    const bubble: MascotBubble = { title: shortTitle, body: shortBody }
    for (const win of BrowserWindow.getAllWindows()) win.webContents.send(IPC.events.mascotBubble, bubble)
    return
  }
  if (!Notification.isSupported()) return
  showSystem(shortTitle, shortBody, options)
}
