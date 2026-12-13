// Link della call (Meet, Teams, Zoom…) degli slot meeting: logica pura, senza moduli Node.

/**
 * Normalizza il link inserito dall'utente. Accetta anche senza «https://» (es. «meet.google.com/abc»).
 * Ritorna undefined se il testo è vuoto o non è un indirizzo web valido.
 */
export function normalizeMeetLink(raw: string): string | undefined {
  const value = raw.trim()
  if (!value) return undefined
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`
  try {
    const url = new URL(withScheme)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined
    if (!url.hostname.includes('.') || /\s/.test(value)) return undefined
    return withScheme
  } catch {
    return undefined
  }
}

/** Vero se è stato scritto qualcosa ma non è un link valido: va segnalato, non scartato in silenzio. */
export function isInvalidMeetLink(raw: string): boolean {
  return raw.trim() !== '' && normalizeMeetLink(raw) === undefined
}
