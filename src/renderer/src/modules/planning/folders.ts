import { rememberPath } from '@shared/planning/summary'

/** L'ultima cartella usata e l'elenco delle cartelle con un planning valgono per questo computer. */
const FOLDER_KEY = 'devhub.planning.dir'
const FOLDERS_KEY = 'devhub.planning.dirs'

export const readFolder = (): string => {
  try {
    return localStorage.getItem(FOLDER_KEY) ?? ''
  } catch {
    return ''
  }
}

export const readFolders = (): string[] => {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(FOLDERS_KEY) ?? '[]')
    const list = Array.isArray(raw) ? raw.filter((f): f is string => typeof f === 'string') : []
    // chi aveva solo l'ultima cartella la ritrova nell'elenco
    const last = readFolder()
    return last && list.length === 0 ? [last] : list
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

export const rememberFolder = (folder: string) => {
  try {
    localStorage.setItem(FOLDER_KEY, folder)
  } catch {
    // senza memoria locale la cartella si reinserisce
  }
  writeFolders(rememberPath(readFolders(), folder))
}

/** Toglie la cartella dall'elenco: i file del planning restano nella cartella. */
export const forgetFolder = (folder: string) => {
  const key = folder.toLowerCase()
  writeFolders(readFolders().filter((f) => f.toLowerCase() !== key))
}
