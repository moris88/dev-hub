import { IPC } from '@shared/ipc'
import { TRAY_SECTIONS } from '@shared/tray'
import type { BrowserWindow } from 'electron'
import { openQuickWindow } from './quick-capture'

/** Cosa fa ogni voce del menu dell'icona nell'area di notifica. */
export function createTrayRunner(showMainWindow: () => BrowserWindow): (id: string) => void {
  const sections = new Map<string, string>(TRAY_SECTIONS.map((s) => [s.id, s.view]))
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
      default:
        return
    }
  }
}
