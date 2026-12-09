/** Suggerimenti della barra degli indirizzi da preferiti e cronologia (puro). */

export interface Suggestion {
  url: string
  title: string
  source: 'bookmark' | 'history'
}

export const SUGGEST_MAX = 8

const strip = (url: string) =>
  url
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/$/, '')

/**
 * Punteggio di un indirizzo rispetto al testo scritto: inizio del dominio > inizio di una parte
 * dell'indirizzo > dentro l'indirizzo > nel titolo; 0 = nessuna corrispondenza.
 */
export function suggestScore(query: string, url: string, title: string): number {
  const q = query
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
  if (!q) return 0
  const u = strip(url)
  if (u.startsWith(q)) return 4
  if (u.split(/[./?#=&-]/).some((part) => part.startsWith(q))) return 3
  if (u.includes(q)) return 2
  if (title.toLowerCase().includes(q)) return 1
  return 0
}

/**
 * Al massimo `max` suggerimenti: per punteggio, a parità i preferiti e poi le visite più recenti
 * (la cronologia arriva già dalla più recente). Un indirizzo compare una volta sola.
 */
export function suggestUrls(
  query: string,
  bookmarks: { url: string; name: string }[],
  history: { url: string; title: string }[],
  max = SUGGEST_MAX,
): Suggestion[] {
  const all: (Suggestion & { score: number; order: number })[] = [
    ...bookmarks.map((b) => ({
      url: b.url,
      title: b.name,
      source: 'bookmark' as const,
    })),
    ...history.map((h) => ({
      url: h.url,
      title: h.title,
      source: 'history' as const,
    })),
  ].map((s, order) => ({
    ...s,
    order,
    score: suggestScore(query, s.url, s.title),
  }))
  const seen = new Set<string>()
  return all
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .filter((s) => {
      const key = strip(s.url)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, max)
    .map(({ url, title, source }) => ({ url, title, source }))
}
