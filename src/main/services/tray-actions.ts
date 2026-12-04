import { newDoc, newNote } from '@shared/factories'
import { IPC } from '@shared/ipc'
import { TRAY_SECTIONS } from '@shared/tray'
import { BrowserWindow } from 'electron'
import { getStorage, hasStorage } from './app-config'
import { openQuickWindow } from './quick-capture'
import { openStickyWindow } from './sticky-manager'

const broadcast = (channel: string) => {
  for (const win of BrowserWindow.getAllWindows()) if (!win.isDestroyed()) win.webContents.send(channel)
}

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
    showMainWindow().webContents.send(IPC.events.quickOpen, { view: 'docs', id: doc.id })
  }

  return (id) => {
    const view = sections.get(id)
    if (view) {
      showMainWindow().webContents.send(IPC.events.quickOpen, { view })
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
      case 'new-doc':
        void newDocument().catch(() => undefined)
        return
      default:
        return
    }
  }
}
