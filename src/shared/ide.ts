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
