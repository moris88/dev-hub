/** Ordine, visibilità e nomi delle sezioni della sidebar (puro). */

/** Sempre in cima, nell'ordine dato, e mai nascoste. */
export const SIDEBAR_FIXED_TOP = ['dashboard', 'board']
/** Sempre in fondo all'elenco, nell'ordine dato, e mai nascoste. */
export const SIDEBAR_FIXED_BOTTOM = ['tools', 'help', 'settings']
/** Lunghezza massima del nome di una sezione. */
export const SIDEBAR_NAME_MAX = 40

export interface SidebarPrefs {
  /** Ordine delle sole sezioni spostabili. */
  order: string[]
  hidden: string[]
  /** Nomi personalizzati delle sezioni, per id; assenti = nome predefinito. */
  labels?: Record<string, string>
}

const isFixed = (id: string) => SIDEBAR_FIXED_TOP.includes(id) || SIDEBAR_FIXED_BOTTOM.includes(id)

/** Sezioni spostabili, nell'ordine predefinito. */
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

/**
 * Rende valide le preferenze lette da disco: tiene solo sezioni note e spostabili, senza doppioni;
 * quelle nuove (assenti dall'ordine salvato) vanno in fondo nell'ordine predefinito.
 */
export function normalizeSidebar(raw: unknown, all: string[]): SidebarPrefs {
  const movable = movableIds(all)
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const list = (v: unknown) =>
    Array.isArray(v)
      ? [...new Set(v.filter((x): x is string => typeof x === 'string' && movable.includes(x)))]
      : []
  const saved = list(obj.order)
  const labels = cleanLabels(obj.labels, (id) => all.includes(id))
  return {
    order: [...saved, ...movable.filter((id) => !saved.includes(id))],
    hidden: list(obj.hidden),
    ...(labels ? { labels } : {}),
  }
}

/**
 * Legge le preferenze salvate senza scartare id sconosciuti: le sezioni dinamiche (siti del browser)
 * arrivano dopo la lettura e vanno conservate. La pulizia la fa `normalizeSidebar` con l'elenco completo.
 */
export function parseSidebarPrefs(raw: unknown): SidebarPrefs {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const list = (v: unknown) =>
    Array.isArray(v)
      ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length <= 100))]
      : []
  const labels = cleanLabels(obj.labels, (id) => id.length <= 100)
  return {
    order: list(obj.order),
    hidden: list(obj.hidden),
    ...(labels ? { labels } : {}),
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
