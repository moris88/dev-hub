/** Voci del menu del tasto destro e quando sono attive. Codice puro. */

export type ContextAction = 'cut' | 'copy' | 'paste' | 'selectAll' | 'translate' | 'ask' | 'inspect'

export interface ContextState {
  isEditable: boolean
  hasSelection: boolean
  canCut: boolean
  canCopy: boolean
  canPaste: boolean
  canSelectAll: boolean
}

export interface ContextItem {
  action: ContextAction
  label: string
  enabled: boolean
  /** Separatore prima della voce. */
  separator?: boolean
}

/** Taglia e Incolla solo nei campi modificabili; Copia e Traduci solo con una selezione; Chiedi all'AI e Ispeziona sempre. */
export function contextItems(s: ContextState): ContextItem[] {
  const items: ContextItem[] = []
  if (s.isEditable) items.push({ action: 'cut', label: 'Taglia', enabled: s.canCut && s.hasSelection })
  items.push({ action: 'copy', label: 'Copia', enabled: s.canCopy && s.hasSelection })
  if (s.isEditable) items.push({ action: 'paste', label: 'Incolla', enabled: s.canPaste })
  items.push({ action: 'selectAll', label: 'Seleziona tutto', enabled: s.canSelectAll })
  items.push({ action: 'translate', label: 'Traduci…', enabled: s.hasSelection, separator: true })
  items.push({ action: 'ask', label: 'Chiedi all’AI…', enabled: true })
  items.push({ action: 'inspect', label: 'Ispeziona', enabled: true, separator: true })
  return items
}

/** Altezza di una voce e di un separatore nel menu (px), uguali al componente del renderer. */
export const MENU_ITEM_HEIGHT = 34
export const MENU_SEPARATOR_HEIGHT = 9
export const MENU_WIDTH = 240

/** Dimensioni della finestra del menu: voci + separatori + bordo e padding (10 px). */
export function menuSize(items: ContextItem[]): { width: number; height: number } {
  const seps = items.filter((i) => i.separator).length
  return { width: MENU_WIDTH, height: items.length * MENU_ITEM_HEIGHT + seps * MENU_SEPARATOR_HEIGHT + 10 }
}
