/** Cerca e sostituisci dell'IDE (nel file e nella cartella): logica pura, come in VS Code. */

export interface SearchOptions {
  /** Distingue maiuscole e minuscole. */
  matchCase: boolean
  /** Solo parole intere. */
  wholeWord: boolean
  /** La ricerca è un'espressione regolare. */
  regex: boolean
}

export interface TextMatch {
  /** Riga (da 1) e colonna (da 1) dell'inizio. */
  line: number
  col: number
  start: number
  end: number
  /** Riga intera, tagliata se lunga, per l'elenco dei risultati. */
  preview: string
}

export interface FileMatches {
  path: string
  matches: TextMatch[]
}

export const IDE_SEARCH_MAX_FILES = 10_000
export const IDE_SEARCH_MAX_MATCHES = 2_000
export const IDE_SEARCH_MAX_QUERY = 500
/** Cartelle saltate dalla ricerca globale (pesanti o generate). */
export const IDE_SEARCH_SKIP = new Set(['.git', 'node_modules', 'dist', 'out', 'build', '.next', 'coverage'])
const PREVIEW = 200

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Espressione per la ricerca; `null` se il testo è vuoto. Un'espressione regolare non valida dà un errore leggibile. */
export function buildMatcher(query: string, opts: SearchOptions): RegExp | null {
  if (!query) return null
  if (query.length > IDE_SEARCH_MAX_QUERY) throw new Error('Il testo da cercare è troppo lungo.')
  let source = opts.regex ? query : escapeRegex(query)
  if (opts.wholeWord) source = `\\b(?:${source})\\b`
  try {
    return new RegExp(source, opts.matchCase ? 'gu' : 'giu')
  } catch {
    throw new Error('Espressione regolare non valida.')
  }
}

/** Tutte le corrispondenze nel testo (le vuote, come `^`, si saltano). */
export function findMatches(text: string, re: RegExp, limit = IDE_SEARCH_MAX_MATCHES): TextMatch[] {
  const out: TextMatch[] = []
  const starts = [0]
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') starts.push(i + 1)
  let line = 0
  for (const m of text.matchAll(new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`))) {
    const start = m.index ?? 0
    if (!m[0].length) continue
    while (line + 1 < starts.length && (starts[line + 1] ?? Infinity) <= start) line++
    const from = starts[line] ?? 0
    const to = text.indexOf('\n', from)
    const full = text.slice(from, to < 0 ? undefined : to).replace(/\r$/, '')
    out.push({
      line: line + 1,
      col: start - from + 1,
      start,
      end: start + m[0].length,
      preview: full.slice(0, PREVIEW),
    })
    if (out.length >= limit) break
  }
  return out
}

/** Sostituisce tutte le corrispondenze; con le espressioni regolari valgono `$1`, `$2`… */
export function replaceAll(
  text: string,
  re: RegExp,
  replacement: string,
  opts: SearchOptions,
): { text: string; count: number } {
  let count = 0
  const result = text.replace(
    new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`),
    (...args) => {
      const match = args[0] as string
      if (!match.length) return match
      count++
      if (!opts.regex) return replacement
      const groups = args.slice(1, -2) as (string | undefined)[]
      return replacement.replace(/\$(\d)/g, (_, n: string) => groups[Number(n) - 1] ?? '')
    },
  )
  return { text: result, count }
}

/** Opzioni ricevute via IPC: qualunque altra forma vale come «tutto spento». */
export function parseSearchOptions(raw: unknown): SearchOptions {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  return { matchCase: o.matchCase === true, wholeWord: o.wholeWord === true, regex: o.regex === true }
}
