/**
 * Barra di sistema (puro): una striscia sottile sempre in primo piano, ancorata a un bordo
 * dell'area utile dello schermo (sopra la barra delle applicazioni), con i comandi scelti dall'utente.
 */

export const BAR_EDGES = ['top', 'bottom', 'left', 'right'] as const
export type BarEdge = (typeof BAR_EDGES)[number]

/** Spessore della barra in pixel per ogni dimensione. */
export const BAR_SIZES = { thin: 36, normal: 48, large: 64 } as const
export type BarSize = keyof typeof BAR_SIZES

/**
 * Moduli disponibili. Quelli di sezione e di creazione sono le voci del menu dell'icona (`TRAY_ITEMS`),
 * eseguite dallo stesso servizio; il contagocce e la musica hanno il loro percorso.
 */
export const BAR_MODULES = [
  { id: 'quick', label: 'Menu veloce' },
  { id: 'capture-region', label: 'Cattura una porzione dello schermo' },
  { id: 'capture-all', label: 'Cattura tutti gli schermi' },
  { id: 'clipboard', label: 'Cronologia appunti' },
  { id: 'events', label: 'Eventi di oggi' },
  { id: 'clock', label: 'Orologio: eventi di oggi' },
  { id: 'notifications', label: 'Notifiche del robottino' },
  { id: 'color-picker', label: 'Contagocce: copia il colore' },
  { id: 'music-previous', label: 'Musica: brano precedente' },
  { id: 'music-toggle', label: 'Musica: riproduci o pausa' },
  { id: 'music-next', label: 'Musica: brano successivo' },
  { id: 'new-note', label: 'Nuova nota adesiva' },
  { id: 'open-git', label: 'Git: commit, fetch, pull e push' },
  { id: 'open-settings', label: 'Apri impostazioni' },
  { id: 'capture', label: 'Cattura: porzione, tutti gli schermi o le catture' },
  { id: 'music', label: 'Musica: brano in riproduzione e comandi' },
  { id: 'timer', label: 'Timer rapido: countdown con i tempi pronti' },
] as const

export type BarModuleId = (typeof BAR_MODULES)[number]['id']

export interface BarSettings {
  /** La barra è visibile solo se attiva. */
  enabled: boolean
  edge: BarEdge
  size: BarSize
  /** Id dello schermo (Electron); null = schermo principale. Ignorato se `allDisplays` è attivo. */
  displayId: number | null
  /** Una barra su ogni schermo collegato. */
  allDisplays: boolean
  /** Moduli mostrati, nell'ordine della barra. */
  modules: BarModuleId[]
}

const MAX_MODULES = 20

export const DEFAULT_BAR: BarSettings = {
  enabled: false,
  edge: 'top',
  size: 'normal',
  displayId: null,
  allDisplays: false,
  modules: [
    'quick',
    'capture-region',
    'color-picker',
    'music-previous',
    'music-toggle',
    'music-next',
    'new-note',
    'clipboard',
    'events',
    'open-settings',
  ],
}

const isModuleId = (id: unknown): id is BarModuleId => BAR_MODULES.some((m) => m.id === id)

/** Sceglie il valore ammesso, o quello di riserva se non è tra quelli. */
function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.find((a) => a === value) ?? fallback
}

/** Rende valide le impostazioni lette da disco: moduli sconosciuti e doppioni vengono scartati. */
export function normalizeBar(raw: unknown): BarSettings {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const seen = new Set<BarModuleId>()
  const modules: BarModuleId[] = []
  if (Array.isArray(obj.modules)) {
    for (const id of obj.modules) {
      if (isModuleId(id) && !seen.has(id) && modules.length < MAX_MODULES) {
        seen.add(id)
        modules.push(id)
      }
    }
  }
  return {
    enabled: obj.enabled === true,
    edge: pick(obj.edge, BAR_EDGES, DEFAULT_BAR.edge),
    size: pick(obj.size, Object.keys(BAR_SIZES) as BarSize[], DEFAULT_BAR.size),
    displayId: typeof obj.displayId === 'number' && Number.isInteger(obj.displayId) ? obj.displayId : null,
    allDisplays: obj.allDisplays === true,
    modules: Array.isArray(obj.modules) ? modules : [...DEFAULT_BAR.modules],
  }
}

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** Rettangolo della barra dentro l'area utile dello schermo (che esclude la barra delle applicazioni). */
export function barRect(area: Rect, edge: BarEdge, size: BarSize): Rect {
  const t = BAR_SIZES[size]
  switch (edge) {
    case 'top':
      return { x: area.x, y: area.y, width: area.width, height: t }
    case 'bottom':
      return {
        x: area.x,
        y: area.y + area.height - t,
        width: area.width,
        height: t,
      }
    case 'left':
      return { x: area.x, y: area.y, width: t, height: area.height }
    case 'right':
      return {
        x: area.x + area.width - t,
        y: area.y,
        width: t,
        height: area.height,
      }
  }
}

export const isVerticalEdge = (edge: BarEdge): boolean => edge === 'left' || edge === 'right'

export const barModuleLabel = (id: BarModuleId): string => BAR_MODULES.find((m) => m.id === id)?.label ?? id
