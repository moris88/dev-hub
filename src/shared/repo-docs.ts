import { IDE_HIDDEN } from './ide'
import { IDE_SEARCH_SKIP } from './ide-search'

/** Un file Markdown trovato nella cartella di lavoro (percorso relativo, con `/`). */
export interface RepoDoc {
  path: string
  name: string
  size: number
  modifiedAt: string
}

/** Limiti dell'elenco: una cartella enorme non viene scansionata per intero. */
export const REPO_DOCS_MAX = 1000
export const REPO_DOCS_MAX_DEPTH = 8

export const isMarkdownName = (name: string): boolean => /\.(md|markdown)$/i.test(name)

/** Cartelle che non si scansionano: repo, dipendenze e output di build. */
export const skipRepoDir = (name: string): boolean => IDE_HIDDEN.has(name) || IDE_SEARCH_SKIP.has(name)

/** Filtra per parole (tutte devono comparire nel percorso, senza distinguere le maiuscole). */
export function filterRepoDocs(list: RepoDoc[], query: string): RepoDoc[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return list
  return list.filter((d) => {
    const path = d.path.toLowerCase()
    return words.every((w) => path.includes(w))
  })
}
