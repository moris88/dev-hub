// Partecipanti di un meeting: email dei colleghi scelti dalla rubrica. Logica pura, senza React.

/** Quanti partecipanti al massimo per meeting. */
export const MAX_ATTENDEES = 50

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Email pulite e senza doppioni (minuscole); scarta ciò che non è un indirizzo. */
export function normalizeAttendees(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of raw) {
    if (typeof item !== 'string') continue
    const email = item.trim().toLowerCase()
    if (!EMAIL.test(email) || seen.has(email)) continue
    seen.add(email)
    out.push(email)
    if (out.length >= MAX_ATTENDEES) break
  }
  return out
}
