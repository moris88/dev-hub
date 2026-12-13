import { parseRecentFolders, RECENT_FOLDERS_KEY, WORK_FOLDER_KEY } from '@shared/work-folder'

/** Cartella di lavoro scelta dalla barra laterale, o stringa vuota se non c'è. */
export function readWorkFolder(): string {
  try {
    return localStorage.getItem(WORK_FOLDER_KEY) ?? ''
  } catch {
    return ''
  }
}

/** Salva la cartella come cartella di lavoro corrente. */
export function writeWorkFolder(dir: string): void {
  try {
    localStorage.setItem(WORK_FOLDER_KEY, dir)
  } catch {
    // senza memoria locale la scelta vale per questa sessione
  }
}

/** Cartelle di lavoro già aperte, la più recente per prima. */
export function readRecentFolders(): string[] {
  try {
    return parseRecentFolders(JSON.parse(localStorage.getItem(RECENT_FOLDERS_KEY) ?? 'null'))
  } catch {
    return []
  }
}

export function writeRecentFolders(list: string[]): void {
  try {
    localStorage.setItem(RECENT_FOLDERS_KEY, JSON.stringify(list))
  } catch {
    // senza memoria locale la cronologia non si ricorda
  }
}
