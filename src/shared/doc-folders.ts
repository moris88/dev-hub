import type { Doc, DocFolder } from './types'

/** Lunghezza massima del nome di una cartella di documenti. */
export const DOC_FOLDER_NAME_MAX = 60

/** Filtro dell'elenco: tutti i documenti, oppure quelli di una cartella (id). */
export type DocFolderFilter = 'all' | string

/** Nome pulito: spazi compressi, ai bordi tolti, lunghezza massima. */
export function cleanFolderName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, DOC_FOLDER_NAME_MAX).trim()
}

/** Messaggio di errore sul nome (null se valido): vuoto, o uguale a un'altra cartella ignorando le maiuscole. */
export function folderNameError(
  name: string,
  folders: Pick<DocFolder, 'id' | 'name'>[],
  exceptId: string | null = null,
): string | null {
  const clean = cleanFolderName(name)
  if (!clean) return 'Il nome della cartella è vuoto.'
  const taken = folders.some((f) => f.id !== exceptId && f.name.toLowerCase() === clean.toLowerCase())
  return taken ? 'Esiste già una cartella con questo nome.' : null
}

/** Il documento appartiene al filtro scelto nell'elenco. */
export function docMatchesFolder(doc: Pick<Doc, 'folderId'>, filter: DocFolderFilter): boolean {
  return filter === 'all' || doc.folderId === filter
}
