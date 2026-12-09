/** Cronologia e preferiti del browser interno (puro). */
import { isWebUrl } from './browser'

export interface HistoryEntry {
  id: string
  url: string
  title: string
  /** ISO dell'ultima visita. */
  visitedAt: string
}

/** I preferiti hanno la stessa forma dei siti fissati, ma non vanno nella sidebar. */
export type { BrowserSite as BrowserBookmark } from './browser'

export const HISTORY_MAX = 5000
export const HISTORY_DAYS = 90
const TITLE_MAX = 300

/** Rende valida la cronologia letta da disco: voci ben formate, più recenti prima, entro i limiti. */
export function normalizeHistory(raw: unknown, now = new Date()): HistoryEntry[] {
  const list = Array.isArray(raw) ? raw : []
  const items = list
    .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
    .filter((x) => typeof x.id === 'string' && typeof x.url === 'string' && isWebUrl(x.url))
    .filter((x) => typeof x.visitedAt === 'string' && !Number.isNaN(Date.parse(x.visitedAt)))
    .map((x) => ({
      id: x.id as string,
      url: x.url as string,
      title: typeof x.title === 'string' ? x.title.slice(0, TITLE_MAX) : '',
      visitedAt: x.visitedAt as string,
    }))
  return pruneHistory(items, now)
}

/** Toglie le voci più vecchie di HISTORY_DAYS e oltre HISTORY_MAX; ordina dalla più recente. */
export function pruneHistory(items: HistoryEntry[], now = new Date()): HistoryEntry[] {
  const limit = now.getTime() - HISTORY_DAYS * 86_400_000
  return [...items]
    .filter((e) => Date.parse(e.visitedAt) >= limit)
    .sort((a, b) => b.visitedAt.localeCompare(a.visitedAt))
    .slice(0, HISTORY_MAX)
}

/**
 * Registra una visita. Lo stesso indirizzo visitato di nuovo sale in cima (una sola voce per URL),
 * così la cronologia non si riempie di ricaricamenti.
 */
export function addVisit(
  items: HistoryEntry[],
  visit: { url: string; title: string },
  id: string,
  now = new Date(),
): HistoryEntry[] {
  if (!isWebUrl(visit.url)) return items
  const previous = items.find((e) => e.url === visit.url)
  const entry: HistoryEntry = {
    id: previous?.id ?? id,
    url: visit.url,
    title: (visit.title || previous?.title || '').slice(0, TITLE_MAX),
    visitedAt: now.toISOString(),
  }
  return pruneHistory([entry, ...items.filter((e) => e.url !== visit.url)], now)
}

/** Aggiorna il titolo dell'ultima visita a quell'indirizzo (arriva dopo il caricamento). */
export function setVisitTitle(items: HistoryEntry[], url: string, title: string): HistoryEntry[] {
  const clean = title.trim().slice(0, TITLE_MAX)
  if (!clean) return items
  return items.map((e) => (e.url === url ? { ...e, title: clean } : e))
}

/** Filtra per testo nel titolo o nell'indirizzo (senza distinguere maiuscole). */
export function searchHistory(items: HistoryEntry[], query: string): HistoryEntry[] {
  const q = query.trim().toLowerCase()
  if (!q) return items
  return items.filter((e) => e.title.toLowerCase().includes(q) || e.url.toLowerCase().includes(q))
}

/** Raggruppa per giorno locale (AAAA-MM-GG), nell'ordine dato. */
export function groupByDay(items: HistoryEntry[]): { day: string; items: HistoryEntry[] }[] {
  const groups: { day: string; items: HistoryEntry[] }[] = []
  for (const e of items) {
    const d = new Date(e.visitedAt)
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const last = groups[groups.length - 1]
    if (last?.day === day) last.items.push(e)
    else groups.push({ day, items: [e] })
  }
  return groups
}

/** Il preferito con quell'indirizzo, se c'è. */
export const bookmarkFor = <T extends { url: string }>(bookmarks: T[], url: string): T | undefined =>
  bookmarks.find((b) => b.url === url)
