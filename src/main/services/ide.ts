import { promises as fs } from 'node:fs'
import path from 'node:path'
import {
  IDE_HIDDEN,
  IDE_MAX_BYTES,
  IDE_MAX_ENTRIES,
  type IdeEntry,
  looksBinary,
  safeIdePath,
  sortEntries,
} from '@shared/ide'
import { checkFolder } from './claude-terminal'

/** Risolve un percorso dentro la radice: niente link simbolici, niente uscite dalla cartella. */
async function resolveInside(rootInput: unknown, relInput: unknown) {
  const root = await fs.realpath(await checkFolder(rootInput))
  const rel = safeIdePath(relInput)
  const full = path.join(root, rel)
  const back = path.relative(root, full)
  if (back.startsWith('..') || path.isAbsolute(back)) throw new Error('Percorso fuori dalla cartella.')
  const stat = await fs.lstat(full).catch(() => null)
  if (stat?.isSymbolicLink()) throw new Error('I link simbolici non si aprono.')
  return { root, rel, full, stat }
}

/** Contenuto di una cartella (un livello: l'albero si carica aprendo i rami). */
export async function ideList(root: unknown, rel: unknown): Promise<IdeEntry[]> {
  const { rel: base, full, stat } = await resolveInside(root, rel)
  if (!stat?.isDirectory()) throw new Error('La cartella non esiste.')
  const items = await fs.readdir(full, { withFileTypes: true })
  const list = items
    .filter((d) => !IDE_HIDDEN.has(d.name) && (d.isDirectory() || d.isFile()))
    .slice(0, IDE_MAX_ENTRIES)
    .map((d) => ({
      name: d.name,
      path: base ? `${base}/${d.name}` : d.name,
      dir: d.isDirectory(),
    }))
  return sortEntries(list)
}

/** Legge un file di testo (max 1 MB, niente binari). */
export async function ideRead(root: unknown, rel: unknown): Promise<string> {
  const { full, stat } = await resolveInside(root, rel)
  if (!stat?.isFile()) throw new Error('Il file non esiste.')
  if (stat.size > IDE_MAX_BYTES) throw new Error('Il file è troppo grande per l’editor (max 1 MB).')
  const bytes = await fs.readFile(full)
  if (looksBinary(bytes)) throw new Error('È un file binario: non si apre nell’editor.')
  return bytes.toString('utf-8')
}

/** Salva solo se il file su disco è ancora `expected`; scrittura atomica che conserva i permessi. */
export async function ideSave(
  root: unknown,
  rel: unknown,
  content: unknown,
  expected: unknown,
): Promise<void> {
  if (typeof content !== 'string' || typeof expected !== 'string') throw new Error('Contenuto non valido.')
  if (Buffer.byteLength(content) > IDE_MAX_BYTES) throw new Error('Il contenuto è troppo grande.')
  const { full, stat } = await resolveInside(root, rel)
  if (!stat?.isFile()) throw new Error('Il file non esiste più.')
  if ((await fs.readFile(full, 'utf-8')) !== expected)
    throw new Error('Il file è cambiato su disco: ricaricalo prima di salvare.')
  const tmp = `${full}.devhub-tmp`
  try {
    await fs.writeFile(tmp, content, {
      encoding: 'utf-8',
      flag: 'wx',
      mode: stat.mode,
    })
    await fs.rename(tmp, full)
  } catch (e) {
    await fs.rm(tmp, { force: true })
    throw e
  }
}
