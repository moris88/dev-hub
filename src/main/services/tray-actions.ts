import { newApiRequest, newDoc, newEmail, newNote, newSnippet } from '@shared/factories'
import { IPC } from '@shared/ipc'
import type { MusicCommand } from '@shared/music'
import { CAPTURES_OWNER } from '@shared/stored-files'
import { startTimer } from '@shared/timers'
import { TRAY_MUSIC, TRAY_SECTIONS, TRAY_TIMER_MINUTES, trayTimerId } from '@shared/tray'
import { BrowserWindow, ClipboardItem, clipboard, Notification } from 'electron'
import { getStorage, hasStorage } from './app-config'
import { addAttachment } from './attachments'
import { openQuickWindow } from './quick-capture'
import { type CapturedFile, capture } from './screen-capture'
import { openStickyWindow } from './sticky-manager'
import { refreshTimers } from './timers'

const broadcast = (channel: string, ...args: unknown[]) => {
  for (const win of BrowserWindow.getAllWindows())
    if (!win.isDestroyed()) win.webContents.send(channel, ...args)
}

/** Voci del lettore musicale: il comando va al renderer, dove sta la riproduzione. */
const MUSIC_TRAY = new Map<string, MusicCommand>(TRAY_MUSIC.map((m) => [m.id, m.command]))

/** Cosa fa ogni voce del menu dell'icona nell'area di notifica. */
export function createTrayRunner(showMainWindow: () => BrowserWindow): (id: string) => void {
  const sections = new Map<string, string>(TRAY_SECTIONS.map((s) => [s.id, s.view]))
  const needsData = (): boolean => {
    if (hasStorage()) return true
    showMainWindow()
    return false
  }

  const newStickyNote = async () => {
    if (!needsData()) return
    const note = await getStorage().saveNote(newNote())
    broadcast(IPC.events.notesChanged)
    openStickyWindow(note.id)
  }

  const newDocument = async () => {
    if (!needsData()) return
    const doc = await getStorage().saveDocument(newDoc({ title: 'Nuovo documento' }))
    broadcast(IPC.events.dataDirChanged)
    showMainWindow().webContents.send(IPC.events.quickOpen, {
      view: 'docs',
      id: doc.id,
    })
  }

  /** Cattura dal «+» o dal menu dell'icona: va negli Allegati, negli appunti, e l'app si apre lì. */
  const captureTo = async (kind: 'region' | 'all') => {
    if (!needsData()) return
    const files: CapturedFile[] = await capture({ kind })
    if (!files.length) return
    const saved = []
    for (const f of files) saved.push(await addAttachment(CAPTURES_OWNER, f.name, f.png))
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
    if (Notification.isSupported())
      new Notification({
        title: 'Cattura salvata',
        body:
          files.length === 1 ? 'Copiata negli appunti e salvata negli Allegati' : 'Salvate negli Allegati',
      }).show()
    showMainWindow().webContents.send(IPC.events.quickOpen, {
      view: 'attachments',
      id: saved[0]?.id,
    })
  }
  const timers = new Map<string, number>(TRAY_TIMER_MINUTES.map((m) => [trayTimerId(m), m]))
  const startCountdown = async (minutes: number) => {
    if (!needsData()) return
    await getStorage().saveTimer(startTimer(minutes * 60, '', new Date()))
    await refreshTimers()
    broadcast(IPC.events.alarmsChanged)
    if (Notification.isSupported())
      new Notification({
        title: 'Timer avviato',
        body: `Ti avviso tra ${minutes} minuti.`,
        silent: true,
      }).show()
  }
  const fail = (e: unknown) => {
    if (Notification.isSupported())
      new Notification({
        title: 'Cattura non riuscita',
        body: e instanceof Error ? e.message : String(e),
      }).show()
  }

  /** Crea un elemento vuoto, aggiorna le finestre e apre la sezione su di lui. */
  const createEmpty = async (view: 'code' | 'api' | 'email') => {
    if (!needsData()) return
    const storage = getStorage()
    const saved =
      view === 'code'
        ? await storage.saveSnippet(newSnippet())
        : view === 'api'
          ? await storage.saveRequest(newApiRequest())
          : await storage.saveEmail(newEmail())
    broadcast(IPC.events.dataDirChanged)
    showMainWindow().webContents.send(IPC.events.quickOpen, {
      view,
      id: saved.id,
    })
  }

  return (id) => {
    const musicCommand = MUSIC_TRAY.get(id)
    if (musicCommand) {
      broadcast(IPC.events.musicCommand, musicCommand)
      return
    }
    const view = sections.get(id)
    if (view) {
      showMainWindow().webContents.send(IPC.events.quickOpen, { view })
      return
    }
    const minutes = timers.get(id)
    if (minutes) {
      void startCountdown(minutes).catch(fail)
      return
    }
    switch (id) {
      case 'open-app':
        showMainWindow()
        return
      case 'quick':
        openQuickWindow()
        return
      case 'new-note':
        void newStickyNote().catch(() => undefined)
        return
      case 'new-code':
        void createEmpty('code').catch(() => undefined)
        return
      case 'new-api':
        void createEmpty('api').catch(() => undefined)
        return
      case 'new-email':
        void createEmpty('email').catch(() => undefined)
        return
      case 'new-doc':
        void newDocument().catch(() => undefined)
        return
      case 'capture-region':
        void captureTo('region').catch(fail)
        return
      case 'capture-all':
        void captureTo('all').catch(fail)
        return
      default:
        return
    }
  }
}
