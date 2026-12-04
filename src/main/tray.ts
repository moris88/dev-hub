import { DEFAULT_TRAY } from '@shared/tray'
import { Menu, nativeImage, Tray } from 'electron'
import { buildTrayMenu } from './tray-menu'
import { APP_ICON_PATH } from './window'

// Il riferimento va tenuto in un modulo: se il Tray viene raccolto dal garbage collector, l'icona sparisce.
let tray: Tray | null = null
let current: { items: string[]; run: (id: string) => void; onQuit: () => void } | null = null

/** Icona nell'area di notifica: il clic riapre l'app, il menu ha le voci scelte in Impostazioni. */
export function createTray(onOpen: () => void, onQuit: () => void, run: (id: string) => void): void {
  tray = new Tray(nativeImage.createFromPath(APP_ICON_PATH))
  tray.setToolTip('Dev Hub')
  current = { items: [...DEFAULT_TRAY.items], run, onQuit }
  applyMenu()
  tray.on('click', onOpen)
}

function applyMenu(): void {
  if (!tray || !current) return
  tray.setContextMenu(Menu.buildFromTemplate(buildTrayMenu(current.items, current.run, current.onQuit)))
}

/** Ricostruisce il menu con le voci salvate nelle impostazioni. */
export function refreshTrayMenu(items: string[]): void {
  if (!current) return
  current = { ...current, items }
  applyMenu()
}
