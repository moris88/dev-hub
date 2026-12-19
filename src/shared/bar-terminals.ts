/**
 * Terminali aperti da mostrare nel menu del robottino (puro). La finestra principale li pubblica,
 * il main li tiene e la barra li legge: il menu e l'icona beige dipendono da questa lista.
 */
export interface BarTerminal {
  key: number
  title: string
  detail: string
  /** Sezione in cui si ritrova il terminale (stessi nomi del catalogo delle sezioni). */
  view: string
  /** Sottosezione di Strumenti, se il terminale sta lì. */
  tool: string | null
  /** Repo Git a cui il terminale appartiene (script avviati dalla scheda Git). */
  repoId: string | null
}

/** Un limite per non far crescere il messaggio: più di così non serve a nessuno. */
export const MAX_BAR_TERMINALS = 30
const MAX_TEXT = 200

const text = (value: unknown): string => (typeof value === 'string' ? value.slice(0, MAX_TEXT) : '')

/** Tiene solo le voci valide, con testi tagliati e senza doppioni di chiave. */
export function normalizeBarTerminals(raw: unknown): BarTerminal[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<number>()
  const out: BarTerminal[] = []
  for (const item of raw) {
    if (out.length >= MAX_BAR_TERMINALS) break
    const o = item && typeof item === 'object' ? (item as Record<string, unknown>) : {}
    const key = typeof o.key === 'number' && Number.isInteger(o.key) ? o.key : null
    const view = text(o.view)
    if (key === null || view === '' || seen.has(key)) continue
    seen.add(key)
    out.push({
      key,
      title: text(o.title) || 'Terminale',
      detail: text(o.detail),
      view,
      tool: text(o.tool) || null,
      repoId: text(o.repoId) || null,
    })
  }
  return out
}
