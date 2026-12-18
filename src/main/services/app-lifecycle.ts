import { CLOSE_ANSWER_MS, type CloseAnswer, parseCloseAnswer } from '@shared/close-choice'
import { IPC } from '@shared/ipc'
import { app, type BrowserWindow, dialog, type WebContents } from 'electron'
import { notifyApp } from './app-notify'

// Stato dell'uscita: l'uscita reale avviene solo dopo conferma esplicita dell'utente
// (o quando Windows sta spegnendo/chiudendo la sessione, dove non si può chiedere nulla).
let quitConfirmed = false
let sessionEnding = false

export const markSessionEnding = (): void => {
  sessionEnding = true
}

/** Uscita già decisa (es. riavvio per l'aggiornamento): salta la conferma. */
export const confirmQuit = (): void => {
  quitConfirmed = true
}

export const isQuitting = (): boolean => quitConfirmed || sessionEnding

let backgroundNoticeShown = false

/** Nasconde la dashboard nel tray. La prima volta avvisa l'utente di come riaprirla. */
export function hideToBackground(win: BrowserWindow): void {
  win.hide()
  if (!backgroundNoticeShown) {
    backgroundNoticeShown = true
    void notifyApp(
      'Dev Hub è in background',
      "Per riaprire la dashboard clicca l'icona nel tray (accanto all'orologio) oppure avvia di nuovo l'app.",
    )
  }
}

/** Richiesta alla X in attesa della scelta nel dialogo dell'app (una alla volta). */
let pendingClose: { contents: WebContents; done: (answer: CloseAnswer | null) => void } | null = null

/**
 * Alla X: chiede al renderer il dialogo dell'app con le tre scelte.
 * Se non risponde in tempo (renderer bloccato), ricorre alla finestra nativa.
 */
export async function askCloseAction(win: BrowserWindow): Promise<void> {
  if (pendingClose) return
  const answer = await new Promise<CloseAnswer | null>((resolve) => {
    const finish = (value: CloseAnswer | null) => {
      clearTimeout(timer)
      if (pendingClose?.done === finish) pendingClose = null
      resolve(value)
    }
    const timer = setTimeout(() => finish(null), CLOSE_ANSWER_MS)
    pendingClose = { contents: win.webContents, done: finish }
    try {
      win.webContents.send(IPC.events.closeRequest)
    } catch {
      finish(null)
    }
  })
  if (answer === null) return askCloseNative(win)
  applyCloseAnswer(win, answer)
}

/** Risposta dal dialogo dell'app: accettata solo dalla finestra che ha chiesto. */
export function answerCloseChoice(sender: WebContents, raw: unknown): void {
  const answer = parseCloseAnswer(raw)
  if (!answer || !pendingClose || pendingClose.contents !== sender) return
  pendingClose.done(answer)
}

function applyCloseAnswer(win: BrowserWindow, answer: CloseAnswer): void {
  if (answer === 'confirm') hideToBackground(win)
  if (answer === 'alt') {
    confirmQuit()
    app.quit()
  }
}

/** Ripiego: la finestra di sistema, quando il dialogo dell'app non risponde. */
async function askCloseNative(win: BrowserWindow): Promise<void> {
  const { response } = await dialog.showMessageBox(win, {
    type: 'question',
    title: 'Dev Hub',
    message: 'Cosa vuoi fare?',
    detail:
      "Metti in background per tenere l'app nel tray: i post-it restano sul desktop. Chiudi per uscire dall'app.",
    buttons: ['Metti in background', 'Chiudi app', 'Annulla'],
    defaultId: 0,
    cancelId: 2,
  })
  applyCloseAnswer(win, response === 0 ? 'confirm' : response === 1 ? 'alt' : 'cancel')
}

/** Mostra il dialog di sistema e, se confermato, chiude l'app (post-it inclusi). */
export async function askToQuit(): Promise<void> {
  const { response } = await dialog.showMessageBox({
    type: 'question',
    title: 'Dev Hub',
    message: 'Vuoi chiudere Dev Hub?',
    detail: "I post-it aperti sul desktop verranno chiusi e riaperti al prossimo avvio dell'app.",
    buttons: ['Chiudi', 'Annulla'],
    defaultId: 1,
    cancelId: 1,
  })
  if (response === 0) {
    quitConfirmed = true
    app.quit()
  }
}
