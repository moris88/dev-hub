/** Schede aperte nell'IDE, ricordate tra una sezione e l'altra (solo percorsi: il contenuto si rilegge da disco). */
export type IdeTabsState = {
  root: string
  /** Percorsi relativi alla cartella, nell'ordine delle schede. */
  paths: string[]
  active: string | null
  /** Posizione del cursore (indice del carattere) per percorso. */
  cursors: Record<string, number>
}

/** Limite di schede ricordate: oltre questo numero le più vecchie non si salvano. */
export const MAX_TABS = 50
/** Limite di lunghezza di un percorso salvato. */
const MAX_PATH = 1000

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** Legge lo stato salvato scartando i campi non validi; `null` se non è utilizzabile. */
export function normalizeIdeTabs(raw: unknown): IdeTabsState | null {
  if (!isRecord(raw) || typeof raw.root !== 'string') return null
  const paths: string[] = []
  if (Array.isArray(raw.paths)) {
    for (const p of raw.paths) {
      if (typeof p === 'string' && p && p.length <= MAX_PATH && !paths.includes(p)) paths.push(p)
      if (paths.length >= MAX_TABS) break
    }
  }
  const cursors: Record<string, number> = {}
  if (isRecord(raw.cursors)) {
    for (const [path, pos] of Object.entries(raw.cursors)) {
      if (paths.includes(path) && typeof pos === 'number' && Number.isInteger(pos) && pos >= 0) {
        cursors[path] = pos
      }
    }
  }
  const active = typeof raw.active === 'string' && paths.includes(raw.active) ? raw.active : null
  return { root: raw.root, paths, active, cursors }
}
