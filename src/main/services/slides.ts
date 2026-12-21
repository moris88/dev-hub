import { randomUUID } from 'node:crypto'
import { IPC } from '@shared/ipc'
import { isMarkdownName } from '@shared/repo-docs'
import type { SlideSessionState } from '@shared/slides'
import { BrowserWindow, type BrowserWindowConstructorOptions, screen } from 'electron'
import { APP_ICON_PATH, loadRenderer, SECURE_WEB_PREFERENCES } from '../window'
import { checkFolder } from './claude-terminal'

/**
 * Una presentazione aperta: le finestre (pubblico, presentatore, commenti) mostrano tutte la stessa
 * slide. Lo stato sta qui nel main, così una finestra appena aperta la legge subito.
 */
interface Session {
  state: SlideSessionState
  audience: BrowserWindow | null
  presenter: BrowserWindow | null
  comments: BrowserWindow | null
}

const sessions = new Map<string, Session>()
const BACKGROUND = '#080d12'

function sessionOf(id: string): Session {
  const session = sessions.get(id)
  if (!session) throw new Error('La presentazione non è più aperta.')
  return session
}

function allWindows(session: Session): BrowserWindow[] {
  return [session.audience, session.presenter, session.comments].filter(
    (w): w is BrowserWindow => w !== null && !w.isDestroyed(),
  )
}

/** Apre una finestra della sessione. Chiudere pubblico o presentatore chiude l'intera presentazione. */
function openWindow(
  session: Session,
  role: 'audience' | 'presenter' | 'comments',
  options: BrowserWindowConstructorOptions,
): BrowserWindow {
  const win = new BrowserWindow({
    backgroundColor: BACKGROUND,
    icon: APP_ICON_PATH,
    show: false,
    webPreferences: SECURE_WEB_PREFERENCES,
    ...options,
  })
  win.once('ready-to-show', () => win.show())
  win.on('closed', () => {
    if (role !== 'comments') {
      endSlides(session.state.id)
      return
    }
    session.comments = null
    // Una sessione aperta solo per i commenti finisce con la sua finestra.
    if (allWindows(session).length === 0) sessions.delete(session.state.id)
  })
  loadRenderer(win, { mode: role === 'comments' ? 'comments' : 'slides', session: session.state.id, role })
  return win
}

/**
 * Apre la presentazione: pubblico a tutto schermo sullo schermo secondario (se c'è, altrimenti una
 * finestra normale) e presentatore sullo schermo principale.
 */
/** Crea la sessione dopo aver controllato cartella e file (i percorsi arrivano dal renderer). */
async function newSession(root: unknown, rel: unknown, index: number): Promise<Session> {
  const folder = await checkFolder(root)
  const file = typeof rel === 'string' ? rel : ''
  if (!isMarkdownName(file) || file.split(/[\\/]/).includes('..')) throw new Error('Scegli un file Markdown.')
  const id = randomUUID()
  const session: Session = {
    state: { id, root: folder, rel: file, index },
    audience: null,
    presenter: null,
    comments: null,
  }
  sessions.set(id, session)
  return session
}

export async function startSlides(root: unknown, rel: unknown, index: unknown): Promise<SlideSessionState> {
  const session = await newSession(root, rel, Math.max(0, Math.floor(Number(index) || 0)))

  const primary = screen.getPrimaryDisplay()
  const second = screen.getAllDisplays().find((d) => d.id !== primary.id) ?? null

  session.audience = openWindow(
    session,
    'audience',
    second
      ? { x: second.bounds.x, y: second.bounds.y, width: second.bounds.width, height: second.bounds.height }
      : { width: 1280, height: 720, minWidth: 640, minHeight: 360, autoHideMenuBar: true },
  )
  if (second) session.audience.once('ready-to-show', () => session.audience?.setFullScreen(true))

  session.presenter = openWindow(session, 'presenter', {
    x: primary.bounds.x + 80,
    y: primary.bounds.y + 60,
    width: 1200,
    height: 760,
    minWidth: 900,
    minHeight: 560,
    autoHideMenuBar: true,
  })
  return { ...session.state }
}

/** Stato corrente della sessione: le finestre lo leggono all'avvio. */
export function slideState(id: string): SlideSessionState {
  return { ...sessionOf(id).state }
}

/** Sposta tutte le finestre della sessione sulla slide `index`. */
export function goSlide(id: string, index: unknown): void {
  const session = sessionOf(id)
  const next = Number(index)
  if (!Number.isInteger(next) || next < 0) throw new Error('Slide non valida.')
  session.state.index = next
  const payload: SlideSessionState = { ...session.state }
  for (const win of allWindows(session)) win.webContents.send(IPC.events.slidesSync, payload)
}

/** Chiude la presentazione: chiude tutte le sue finestre. */
export function endSlides(id: string): void {
  const session = sessions.get(id)
  if (!session) return
  // Prima si toglie dalla mappa: la chiusura delle finestre richiama questa funzione.
  sessions.delete(id)
  for (const win of allWindows(session)) win.close()
}

/** Finestra dei commenti per un file: una sessione dedicata, senza finestre di presentazione. */
export async function openSlideComments(root: unknown, rel: unknown): Promise<SlideSessionState> {
  const session = await newSession(root, rel, 0)
  session.comments = openWindow(session, 'comments', {
    width: 460,
    height: 760,
    minWidth: 360,
    minHeight: 420,
    autoHideMenuBar: true,
  })
  return { ...session.state }
}
