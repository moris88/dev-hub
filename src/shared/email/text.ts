/** Testo semplice leggibile da Markdown: serve per la copia semplice e per mailto (che non supporta l'HTML). */
export const markdownToPlainText = (markdown: string): string =>
  markdown
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/(^|\s)_(.+?)_(?=\s|$)/g, '$1$2')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^\s*>\s?/gm, '')
    .trim()

/** Nel Markdown un a capo singolo non va a capo: lo rendiamo un a capo vero, come nella bozza. */
export const preserveLineBreaks = (markdown: string): string =>
  markdown.replace(/([^\n])\n(?=[^\n])/g, '$1  \n')

/** Indirizzi separati da virgola, punto e virgola o spazio; senza doppioni. */
export const parseRecipients = (value: string): string[] => [
  ...new Set(
    value
      .split(/[;,\s]+/)
      .map((r) => r.trim())
      .filter(Boolean),
  ),
]

/** Link mailto (RFC 6068): gli spazi sono %20 e gli a capo CRLF. */
export function buildMailto(input: { to: string[]; cc: string[]; subject: string; body: string }): string {
  const params = [
    `subject=${encodeURIComponent(input.subject)}`,
    `body=${encodeURIComponent(markdownToPlainText(input.body).replace(/\r?\n/g, '\r\n'))}`,
  ]
  if (input.cc.length > 0) params.push(`cc=${encodeURIComponent(input.cc.join(','))}`)
  return `mailto:${input.to.join(',')}?${params.join('&')}`
}
