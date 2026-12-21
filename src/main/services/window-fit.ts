import { IPC } from '@shared/ipc'
import { type BrowserWindow, screen } from 'electron'

/**
 * Dimensioni normali della finestra principale, salvate quando è portata a tutta l'area di lavoro.
 * Presenza = la finestra è «massimizzata» da noi.
 */
const normalBounds = new WeakMap<BrowserWindow, Electron.Rectangle>()

/** Dice al renderer se la finestra è massimizzata, così l'icona del pulsante cambia. */
export function notifyMaximized(win: BrowserWindow): void {
  if (!win.isDestroyed()) win.webContents.send(IPC.events.windowMaximized, normalBounds.has(win))
}

/**
 * Massimizza sull'area di lavoro esatta invece del massimizzare nativo: Windows sconfina di qualche pixel
 * le finestre senza bordo e così copre la barra di sistema. Al secondo richiamo ripristina le dimensioni normali.
 */
export function toggleMaximize(win: BrowserWindow): void {
  if (win.isDestroyed()) return
  const saved = normalBounds.get(win)
  if (saved) {
    normalBounds.delete(win)
    win.setBounds(saved)
  } else {
    normalBounds.set(win, win.getBounds())
    win.setBounds(screen.getDisplayMatching(win.getBounds()).workArea)
  }
  notifyMaximized(win)
}

/** Se Windows massimizza comunque (es. Win+Freccia su), si annulla e si usa la stessa logica. */
export function onNativeMaximize(win: BrowserWindow): void {
  if (win.isDestroyed() || win.isFullScreen()) return
  win.unmaximize()
  if (!normalBounds.has(win)) toggleMaximize(win)
}
