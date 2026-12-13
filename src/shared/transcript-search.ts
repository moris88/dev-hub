// Ricerca di una parola nel testo di un PDF: logica pura, senza React.

export interface TextPart {
  text: string
  match: boolean
}

/** Divide il testo nei pezzi che corrispondono alla ricerca (senza distinguere maiuscole). */
export function splitMatches(text: string, query: string): { parts: TextPart[]; count: number } {
  const needle = query.trim().toLowerCase()
  if (!needle) return { parts: [{ text, match: false }], count: 0 }
  const haystack = text.toLowerCase()
  const parts: TextPart[] = []
  let count = 0
  let from = 0
  for (;;) {
    const at = haystack.indexOf(needle, from)
    if (at < 0) break
    if (at > from) parts.push({ text: text.slice(from, at), match: false })
    parts.push({ text: text.slice(at, at + needle.length), match: true })
    count += 1
    from = at + needle.length
  }
  if (from < text.length) parts.push({ text: text.slice(from), match: false })
  return { parts, count }
}
