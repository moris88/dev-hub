/** Cartelle node_modules delle repo salvate in Git, per liberare spazio. */

export interface NodeModulesEntry {
  repoId: string
  name: string
  /** Percorso della cartella node_modules (solo da mostrare). */
  path: string
}

/** Somma delle dimensioni in byte e numero di file; i link simbolici non si seguono. */
export interface FolderSize {
  bytes: number
  files: number
}

/** Ordina per dimensione decrescente; quelle non ancora misurate in fondo, per nome. */
export function sortBySize<T extends { name: string }>(
  items: T[],
  sizes: Record<string, number | undefined>,
  key: (t: T) => string,
): T[] {
  return [...items].sort((a, b) => {
    const sa = sizes[key(a)]
    const sb = sizes[key(b)]
    if (sa !== undefined && sb !== undefined && sa !== sb) return sb - sa
    if (sa === undefined && sb !== undefined) return 1
    if (sb === undefined && sa !== undefined) return -1
    return a.name.localeCompare(b.name)
  })
}

/** Totale dei byte delle cartelle scelte (le non misurate valgono 0). */
export const selectedBytes = (ids: string[], sizes: Record<string, number | undefined>): number =>
  ids.reduce((n, id) => n + (sizes[id] ?? 0), 0)

/** Dimensione leggibile fino ai GB (node_modules supera spesso il gigabyte). */
export function formatSize(n: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let v = n
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return i === 0 ? `${v} B` : `${v.toFixed(1).replace('.', ',')} ${units[i]}`
}
