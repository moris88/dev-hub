/** Ordine, visibilità e nomi delle sezioni della sidebar (puro). */

/** Sempre in cima, nell'ordine dato, e mai nascoste. */
export const SIDEBAR_FIXED_TOP = ['dashboard', 'board']
/** Sempre in fondo all'elenco, nell'ordine dato, e mai nascoste. */
export const SIDEBAR_FIXED_BOTTOM = ['tools', 'help', 'settings']
/** Lunghezza massima del nome di una sezione. */
export const SIDEBAR_NAME_MAX = 40

/** Prefisso degli id di sidebar per gli strumenti (`tool:json`, `tool:regex`…). */
export const TOOL_NAV_PREFIX = 'tool:'

export const toolNavId = (toolId: string): string => `${TOOL_NAV_PREFIX}${toolId}`
export const isToolNavId = (id: string): boolean => id.startsWith(TOOL_NAV_PREFIX)
/** Id dello strumento dato un id di sidebar (`tool:json` → `json`). */
export const toolIdOf = (navId: string): string => navId.slice(TOOL_NAV_PREFIX.length)

/** Dove sta uno strumento: nella barra laterale o nel menu di Strumenti. */
export type ToolPlacement = 'sidebar' | 'tools'

export interface SidebarPrefs {
  /** Ordine delle sole sezioni spostabili (anche gli strumenti spostati in sidebar). */
  order: string[]
  hidden: string[]
  /** Nomi personalizzati delle sezioni, per id; assenti = nome predefinito. */
  labels?: Record<string, string>
  /** Strumenti spostati nella barra laterale (id `tool:<id>`). Gli altri stanno in Strumenti. */
  toolsInSidebar?: string[]
  /** Ordine degli strumenti dentro Strumenti (id `tool:<id>`). Assenti = ordine predefinito. */
  toolOrder?: string[]
}

const isFixed = (id: string) => SIDEBAR_FIXED_TOP.includes(id) || SIDEBAR_FIXED_BOTTOM.includes(id)

/** Sezioni spostabili, nell'ordine predefinito. Gli strumenti ci sono solo se spostati in sidebar. */
export const movableIds = (all: string[]): string[] => all.filter((id) => !isFixed(id))

/** Nome di sezione pulito: spazi compressi, massimo `SIDEBAR_NAME_MAX` caratteri; vuoto = nome predefinito. */
export function cleanSectionName(raw: unknown): string {
  return typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, SIDEBAR_NAME_MAX) : ''
}

const cleanLabels = (raw: unknown, keep: (id: string) => boolean): Record<string, string> | undefined => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const out: Record<string, string> = {}
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    const name = cleanSectionName(value)
    if (keep(id) && name) out[id] = name
  }
  return Object.keys(out).length > 0 ? out : undefined
}

/** Lista di stringhe senza doppioni, tenuta solo se passa `keep`. */
const uniqueList = (v: unknown, keep: (x: string) => boolean): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && keep(x)))] : []

/**
 * Rende valide le preferenze lette da disco: tiene solo sezioni note e spostabili, senza doppioni;
 * gli strumenti compaiono nella sidebar solo se spostati lì; quelle nuove vanno in fondo.
 */
export function normalizeSidebar(raw: unknown, all: string[]): SidebarPrefs {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const toolIds = all.filter(isToolNavId)
  const toolsInSidebar = uniqueList(obj.toolsInSidebar, (x) => toolIds.includes(x))
  const movable = movableIds(all).filter((id) => !isToolNavId(id) || toolsInSidebar.includes(id))
  const saved = uniqueList(obj.order, (x) => movable.includes(x))
  const labels = cleanLabels(obj.labels, (id) => all.includes(id))
  const toolOrder = uniqueList(obj.toolOrder, (x) => toolIds.includes(x))
  return {
    order: [...saved, ...movable.filter((id) => !saved.includes(id))],
    hidden: uniqueList(obj.hidden, (x) => movable.includes(x)),
    ...(labels ? { labels } : {}),
    ...(toolsInSidebar.length > 0 ? { toolsInSidebar } : {}),
    ...(toolOrder.length > 0 ? { toolOrder } : {}),
  }
}

/**
 * Legge le preferenze salvate senza scartare id sconosciuti: le sezioni dinamiche (siti del browser)
 * arrivano dopo la lettura e vanno conservate. La pulizia la fa `normalizeSidebar` con l'elenco completo.
 */
export function parseSidebarPrefs(raw: unknown): SidebarPrefs {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const keep = (x: string) => x.length <= 100
  const labels = cleanLabels(obj.labels, (id) => id.length <= 100)
  const toolsInSidebar = uniqueList(obj.toolsInSidebar, keep)
  const toolOrder = uniqueList(obj.toolOrder, keep)
  return {
    order: uniqueList(obj.order, keep),
    hidden: uniqueList(obj.hidden, keep),
    ...(labels ? { labels } : {}),
    ...(toolsInSidebar.length > 0 ? { toolsInSidebar } : {}),
    ...(toolOrder.length > 0 ? { toolOrder } : {}),
  }
}

/** Nome da mostrare per una sezione: quello personalizzato o il predefinito. */
export function sectionLabel(prefs: SidebarPrefs, id: string, fallback: string): string {
  return prefs.labels?.[id] ?? fallback
}

/** Imposta il nome di una sezione; un nome vuoto (dopo la pulizia) ripristina quello predefinito. */
export function renameSection(prefs: SidebarPrefs, id: string, name: string): SidebarPrefs {
  // Le sezioni fisse (in alto e in fondo) non si rinominano.
  if (isFixed(id)) return prefs
  const clean = cleanSectionName(name)
  const labels: Record<string, string> = { ...prefs.labels }
  if (clean) labels[id] = clean
  else delete labels[id]
  return {
    ...prefs,
    labels: Object.keys(labels).length > 0 ? labels : undefined,
  }
}

/** Sezioni da mostrare, in ordine: fisse in cima, spostabili visibili, fisse in fondo. */
export function sidebarOrder(prefs: SidebarPrefs, all: string[]): string[] {
  const p = normalizeSidebar(prefs, all)
  return [
    ...SIDEBAR_FIXED_TOP.filter((id) => all.includes(id)),
    ...p.order.filter((id) => !p.hidden.includes(id)),
    ...SIDEBAR_FIXED_BOTTOM.filter((id) => all.includes(id)),
  ]
}

/** Sposta una sezione di una posizione (su = -1, giù = 1); fuori dai limiti non cambia nulla. */
export function moveSection(prefs: SidebarPrefs, id: string, by: -1 | 1): SidebarPrefs {
  const order = [...prefs.order]
  const i = order.indexOf(id)
  const j = i + by
  if (i < 0 || j < 0 || j >= order.length) return prefs
  ;[order[i], order[j]] = [order[j] as string, order[i] as string]
  return { ...prefs, order }
}

/** Mostra o nasconde una sezione spostabile. */
export function toggleHidden(prefs: SidebarPrefs, id: string): SidebarPrefs {
  if (isFixed(id)) return prefs
  const hidden = prefs.hidden.includes(id) ? prefs.hidden.filter((h) => h !== id) : [...prefs.hidden, id]
  return { ...prefs, hidden }
}

/**
 * Sposta uno strumento nella barra laterale o di nuovo in Strumenti. In sidebar entra in fondo
 * all'ordine; uscendone toglie anche la voce dall'ordine. Chi chiama passa preferenze già normalizzate.
 */
export function setToolPlacement(prefs: SidebarPrefs, navId: string, where: ToolPlacement): SidebarPrefs {
  if (!isToolNavId(navId)) return prefs
  const others = (prefs.toolsInSidebar ?? []).filter((id) => id !== navId)
  const order = prefs.order.filter((id) => id !== navId)
  if (where === 'tools') {
    return { ...prefs, toolsInSidebar: others, order }
  }
  return { ...prefs, toolsInSidebar: [...others, navId], order: [...order, navId] }
}

/** Strumenti dentro Strumenti, nell'ordine da mostrare: quelli salvati prima, poi gli altri del catalogo. */
export function toolsInTools(prefs: SidebarPrefs, all: string[]): string[] {
  const inSidebar = prefs.toolsInSidebar ?? []
  const catalog = all.filter((id) => isToolNavId(id) && !inSidebar.includes(id))
  const saved = (prefs.toolOrder ?? []).filter((id) => catalog.includes(id))
  return [...saved, ...catalog.filter((id) => !saved.includes(id))]
}

/** Sposta uno strumento dentro Strumenti (su = -1, giù = 1); fuori dai limiti non cambia nulla. */
export function moveTool(prefs: SidebarPrefs, navId: string, by: -1 | 1, all: string[]): SidebarPrefs {
  const list = toolsInTools(prefs, all)
  const i = list.indexOf(navId)
  const j = i + by
  if (i < 0 || j < 0 || j >= list.length) return prefs
  ;[list[i], list[j]] = [list[j] as string, list[i] as string]
  return { ...prefs, toolOrder: list }
}
