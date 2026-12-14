/** Elenco delle versioni letto dalla sezione «Novità e versioni» del sito (unica fonte). Codice puro. */

export interface Release {
  version: string
  current: boolean
  /** Data di rilascio come scritta nel sito; vuota per la versione corrente. */
  date: string
  changes: string[]
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  '#39': "'",
  apos: "'",
  nbsp: ' ',
}

/** Toglie i tag e decodifica le entità più comuni. */
const plain = (html: string): string =>
  html
    .replace(/<[^>]*>/g, '')
    .replace(/&(#39|[a-z]+);/g, (m, e: string) => ENTITIES[e] ?? m)
    .replace(/\s+/g, ' ')
    .trim()

export function parseReleases(html: string): Release[] {
  const list = html.match(/<ol\s+class="releases"[^>]*>([\s\S]*?)<\/ol>/)?.[1] ?? ''
  const out: Release[] = []
  for (const m of list.matchAll(
    /<li( class="current")?>\s*<div class="release-head">([\s\S]*?)<\/div>\s*<ul class="changes">([\s\S]*?)<\/ul>/g,
  )) {
    const head = m[2] ?? ''
    const version = plain(head.match(/<h3>([\s\S]*?)<\/h3>/)?.[1] ?? '').replace(/^Versione\s+/i, '')
    if (!version) continue
    out.push({
      version,
      current: Boolean(m[1]),
      date: plain(head.match(/<span class="mist">([\s\S]*?)<\/span>/)?.[1] ?? ''),
      changes: [...(m[3] ?? '').matchAll(/<li>([\s\S]*?)<\/li>/g)]
        .map((c) => plain(c[1] ?? ''))
        .filter(Boolean),
    })
  }
  return out
}
