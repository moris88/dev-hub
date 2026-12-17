/** IDE minimale: logica pura (percorsi, ordinamento, linguaggio dell'evidenziazione). */

export interface IdeEntry {
  name: string
  /** Percorso relativo alla radice, con `/`. */
  path: string
  dir: boolean
}

export type IdeLanguage = 'javascript' | 'yaml' | 'plain'

/** Massimo che si apre o si salva. */
export const IDE_MAX_BYTES = 1024 * 1024
/** Voci massime in una cartella. */
export const IDE_MAX_ENTRIES = 2000
/** Cartelle mai mostrate. */
export const IDE_HIDDEN = new Set(['.git'])

/**
 * Normalizza un percorso relativo alla radice: `''` = la radice. Rifiuta assoluti, `..`,
 * unità di Windows e flussi alternativi (`:`).
 */
export function safeIdePath(input: unknown): string {
  if (typeof input !== 'string') throw new Error('Percorso non valido.')
  const parts = input
    .replace(/\\/g, '/')
    .split('/')
    .filter((p) => p && p !== '.')
  if (input.startsWith('/') || input.startsWith('\\') || parts.some((p) => p === '..' || p.includes(':')))
    throw new Error('Percorso non valido.')
  return parts.join('/')
}

/** Nome di un file o di una cartella nuova: un solo livello, senza caratteri vietati su Windows e Linux. */
export function ideEntryName(input: unknown): string {
  if (typeof input !== 'string') throw new Error('Nome non valido.')
  const name = input.trim()
  if (!name || name === '.' || name === '..') throw new Error('Inserisci un nome.')
  if (name.length > 255) throw new Error('Il nome è troppo lungo.')
  const hasControl = [...name].some((c) => c.charCodeAt(0) < 32)
  if (/[\\/:*?"<>|]/.test(name) || hasControl)
    throw new Error('Il nome contiene caratteri non ammessi: \\ / : * ? " < > |')
  if (IDE_HIDDEN.has(name)) throw new Error('Questo nome è riservato.')
  return name
}

/** Prima le cartelle, poi i file, in ordine alfabetico senza maiuscole. */
export function sortEntries(list: IdeEntry[]): IdeEntry[] {
  return [...list].sort(
    (a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name, 'it', { sensitivity: 'base' }),
  )
}

const JS_LIKE = /\.(c|m)?(j|t)sx?$|\.(json|jsonc|css|scss|less|java|cs|go|rs|php|c|h|cpp|swift|kt)$/i

/** Evidenziazione da usare per un file: quella JS copre bene i linguaggi a graffe. */
export function ideLanguage(name: string): IdeLanguage {
  if (/\.ya?ml$/i.test(name)) return 'yaml'
  return JS_LIKE.test(name) ? 'javascript' : 'plain'
}

/** Un byte nullo nei primi 8 KB = file binario. */
export function looksBinary(bytes: Uint8Array): boolean {
  return bytes.subarray(0, 8192).includes(0)
}

/** Cartella di un percorso relativo (`''` se la voce sta nella radice). */
export function parentRel(rel: string): string {
  const i = rel.lastIndexOf('/')
  return i < 0 ? '' : rel.slice(0, i)
}

/** Vero se `rel` è `parent` stesso o una voce dentro `parent`. */
export function isInsideRel(rel: string, parent: string): boolean {
  return rel === parent || rel.startsWith(`${parent}/`)
}

/**
 * Percorso di `path` dopo aver rinominato `from` in `to` (o eliminato, con `to` = `null`).
 * Ritorna `null` se il percorso sparisce insieme a `from`.
 */
export function remapPath(path: string, from: string, to: string | null): string | null {
  if (path === from) return to
  if (!path.startsWith(`${from}/`)) return path
  return to === null ? null : `${to}${path.slice(from.length)}`
}

/**
 * Nome per una copia: «nome copia», «nome copia 2»… (prima del punto dell'estensione nei file).
 * `taken` sono i nomi già presenti nella cartella di destinazione, in minuscolo.
 */
export function copyName(name: string, isDir: boolean, taken: Set<string>): string {
  if (!taken.has(name.toLowerCase())) return name
  const dot = isDir ? -1 : name.lastIndexOf('.')
  const base = dot > 0 ? name.slice(0, dot) : name
  const ext = dot > 0 ? name.slice(dot) : ''
  for (let n = 1; ; n++) {
    const candidate = `${base} copia${n > 1 ? ` ${n}` : ''}${ext}`
    if (!taken.has(candidate.toLowerCase())) return candidate
  }
}
