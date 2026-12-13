import { rememberPath } from '@shared/planning/summary'

/** L'elenco delle cartelle con un planning vale per questo computer. */
const FOLDERS_KEY = 'devhub.planning.dirs'

export const readFolders = (): string[] => {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(FOLDERS_KEY) ?? '[]')
    return Array.isArray(raw) ? raw.filter((f): f is string => typeof f === 'string') : []
  } catch {
    return []
  }
}

const writeFolders = (list: string[]) => {
  try {
    localStorage.setItem(FOLDERS_KEY, JSON.stringify(list))
  } catch {
    // senza memoria locale l'elenco non si conserva
  }
}

/** Ricorda la cartella nell'elenco delle cartelle con un planning (la cartella di lavoro è altrove). */
export const rememberFolder = (folder: string) => {
  writeFolders(rememberPath(readFolders(), folder))
}

/** Toglie la cartella dall'elenco: i file del planning restano nella cartella. */
export const forgetFolder = (folder: string) => {
  const key = folder.toLowerCase()
  writeFolders(readFolders().filter((f) => f.toLowerCase() !== key))
}
