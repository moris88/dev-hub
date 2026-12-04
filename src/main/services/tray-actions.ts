import type { BrowserWindow } from 'electron'
import { openQuickWindow } from './quick-capture'

/** Cosa fa ogni voce del menu dell'icona nell'area di notifica. */
export function createTrayRunner(showMainWindow: () => BrowserWindow): (id: string) => void {
  return (id) => {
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
