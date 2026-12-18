/** Voci del menu del tasto destro e quando sono attive. Codice puro. */

export type ContextAction =
  | 'cut'
  | 'copy'
  | 'paste'
  | 'selectAll'
  | 'sticky'
  | 'captureRegion'
  | 'captureScreen'
  | 'translate'
  | 'ask'
  | 'inspect'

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
  /** Spiegazione breve sotto la voce. */
  hint?: string
}

/** Taglia e Incolla solo nei campi modificabili; Copia e Traduci solo con una selezione; Chiedi all'AI e Ispeziona sempre. */
export function contextItems(s: ContextState): ContextItem[] {
  const items: ContextItem[] = []
  if (s.isEditable)
    items.push({
      action: 'cut',
      label: 'Taglia',
      enabled: s.canCut && s.hasSelection,
      hint: 'Sposta la selezione negli appunti',
    })
  items.push({
    action: 'copy',
    label: 'Copia',
    enabled: s.canCopy && s.hasSelection,
    hint: 'Copia la selezione negli appunti',
  })
  if (s.isEditable)
    items.push({
      action: 'paste',
      label: 'Incolla',
      enabled: s.canPaste,
      hint: 'Inserisce il contenuto degli appunti',
    })
  items.push({
    action: 'selectAll',
    label: 'Seleziona tutto',
    enabled: s.canSelectAll,
    hint: 'Seleziona tutto il testo di questa area',
  })
  items.push({
    action: 'sticky',
    label: 'Crea nota adesiva',
    enabled: true,
    separator: true,
    hint: 'Apre una nota adesiva con la selezione, se c’è',
  })
  items.push({
    action: 'captureRegion',
    label: 'Cattura porzione…',
    enabled: true,
    hint: 'Seleziona una parte dello schermo e la salva negli Allegati',
  })
  items.push({
    action: 'captureScreen',
    label: 'Cattura schermo',
    enabled: true,
    hint: 'Salva tutti gli schermi negli Allegati',
  })
  items.push({
    action: 'translate',
    label: 'Traduci…',
    enabled: s.hasSelection,
    separator: true,
    hint: 'Traduce la selezione nella finestra dell’assistente',
  })
  items.push({
    action: 'ask',
    label: 'Chiedi all’AI…',
    enabled: true,
    hint: 'Invia la selezione all’assistente AI',
  })
  items.push({
    action: 'inspect',
    label: 'Ispeziona',
    enabled: true,
    separator: true,
    hint: 'Apre gli strumenti per sviluppatori su questo elemento',
  })
  return items
}

/** Altezza di una voce e di un separatore nel menu (px), uguali al menu «Altro» (MenuButton). */
export const MENU_ITEM_HEIGHT = 36
export const MENU_SEPARATOR_HEIGHT = 9
export const MENU_WIDTH = 288
/** Riga della spiegazione sotto una voce (px), come `text-xs`. */
export const MENU_HINT_HEIGHT = 16

/** Dimensioni della finestra del menu: voci + separatori + bordo e padding (10 px). */
export function menuSize(items: ContextItem[]): {
  width: number
  height: number
} {
  const seps = items.filter((i) => i.separator).length
  const hints = items.filter((i) => i.hint).length
  return {
    width: MENU_WIDTH,
    height: items.length * MENU_ITEM_HEIGHT + hints * MENU_HINT_HEIGHT + seps * MENU_SEPARATOR_HEIGHT + 10,
  }
}
