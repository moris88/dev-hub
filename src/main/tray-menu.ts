import { TRAY_ITEMS } from '@shared/tray'
import type { MenuItemConstructorOptions } from 'electron'

/** Modello del menu: le voci scelte nell'ordine scelto, poi «Esci». Funzione pura, provata senza Electron. */
export function buildTrayMenu(
  items: string[],
  run: (id: string) => void,
  onQuit: () => void,
): MenuItemConstructorOptions[] {
  const label = new Map(TRAY_ITEMS.map((i) => [i.id, i.label]))
  const entries: MenuItemConstructorOptions[] = items
    .filter((id) => label.has(id))
    .map((id) => ({ label: label.get(id) ?? id, click: () => run(id) }))
  if (entries.length) entries.push({ type: 'separator' })
  entries.push({ label: 'Esci', click: onQuit })
  return entries
}
