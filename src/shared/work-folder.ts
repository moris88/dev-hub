/** Chiave in localStorage della cartella di lavoro scelta dalla barra laterale. */
export const WORK_FOLDER_KEY = 'devhub.workFolder'

/** Nome da mostrare per una cartella: l'ultimo pezzo del percorso (vale per / e \). */
export function folderName(path: string): string {
  const parts = path
    .trim()
    .split(/[\\/]+/)
    .filter(Boolean)
  return parts[parts.length - 1] ?? ''
}

/** Chiave in localStorage delle cartelle di lavoro già aperte (la più recente per prima). */
export const RECENT_FOLDERS_KEY = 'devhub.workFolder.recent'
export const RECENT_FOLDERS_MAX = 8

/** Chiave di confronto: su Windows i percorsi non distinguono le maiuscole. */
const folderKey = (dir: string): string =>
  dir
    .trim()
    .replace(/[\\/]+/g, '/')
    .replace(/\/$/, '')
    .toLowerCase()

/** Legge la cronologia salvata: solo stringhe non vuote, senza doppioni, nel limite. */
export function parseRecentFolders(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of raw) {
    if (typeof item !== 'string' || !item.trim()) continue
    const key = folderKey(item)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(item.trim())
    if (out.length === RECENT_FOLDERS_MAX) break
  }
  return out
}

/** Porta la cartella in cima alla cronologia (senza doppioni) e tiene solo le più recenti. */
export function addRecentFolder(list: string[], dir: string): string[] {
  const key = folderKey(dir)
  return parseRecentFolders([dir, ...list.filter((d) => folderKey(d) !== key)])
}

/** Toglie una cartella dalla cronologia (non tocca la cartella sul disco). */
export function removeRecentFolder(list: string[], dir: string): string[] {
  const key = folderKey(dir)
  return list.filter((d) => folderKey(d) !== key)
}

/** Stessa cartella? Confronto come per la cronologia (su Windows le maiuscole non contano). */
export function sameFolder(a: string, b: string): boolean {
  return folderKey(a) === folderKey(b)
}
