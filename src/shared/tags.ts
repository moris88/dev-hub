/** Tag di documenti, email, snippet e richieste API. */
export const MAX_ITEM_TAGS = 12

/** Elenco di tag ripulito: solo testi, senza `#` iniziali, vuoti o doppioni (ignorando le maiuscole). */
export function cleanTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of raw) {
    if (typeof item !== 'string') continue
    const tag = item.trim().replace(/^#+/, '').trim()
    const key = tag.toLowerCase()
    if (!tag || seen.has(key)) continue
    seen.add(key)
    out.push(tag)
    if (out.length === MAX_ITEM_TAGS) break
  }
  return out
}

/** Tag da una riga "a, b, c". */
export const parseTags = (text: string): string[] => cleanTags(text.split(','))

/** Tutti i tag usati, in ordine alfabetico; le varianti con maiuscole diverse contano una volta. */
export const collectTags = (items: { tags?: string[] }[]): string[] => {
  const map = new Map<string, string>()
  for (const item of items)
    for (const tag of item.tags ?? []) if (!map.has(tag.toLowerCase())) map.set(tag.toLowerCase(), tag)
  return [...map.values()].sort((a, b) => a.localeCompare(b, 'it'))
}

export const hasTag = (tags: string[], wanted: string): boolean =>
  (tags ?? []).some((t) => t.toLowerCase() === wanted.toLowerCase())

/** Ricerca in testi e tag. Con `#` davanti (es. `#cliente`) si cerca solo tra i tag. */
export function matchesSearch(query: string, texts: string[], tags: string[] = []): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  const tagOnly = q.startsWith('#')
  const needle = tagOnly ? q.replace(/^#+/, '') : q
  if (tags.some((t) => t.toLowerCase().includes(needle))) return true
  return !tagOnly && texts.some((t) => t.toLowerCase().includes(q))
}
