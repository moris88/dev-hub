/** Etichette dei riferimenti (HEAD, rami, remoti, tag) nella cronologia di Git. Puro e testato. */

export type RefKind = 'head' | 'local' | 'remote' | 'tag'

export interface RefBadgeInfo {
  kind: RefKind
  /** Testo mostrato nell'etichetta. */
  label: string
  /** Nome completo, per il title all'hover. */
  title: string
}

/** Remoti riconosciuti dal prefisso: `git log %D` non distingue un ramo locale `feat/x` da un remoto. */
const REMOTE_PREFIXES = ['origin/', 'upstream/']

const ORDER: Record<RefKind, number> = { head: 0, local: 1, tag: 2, remote: 3 }

export function classifyRef(raw: string, remotes: readonly string[] = []): RefBadgeInfo {
  const name = raw.trim()
  const head = /^HEAD (->|→) /.exec(name)
  if (head) {
    const branch = name.slice(head[0].length)
    return { kind: 'head', label: `HEAD → ${branch}`, title: `HEAD → ${branch} (ramo corrente)` }
  }
  if (name === 'HEAD') return { kind: 'head', label: 'HEAD', title: 'HEAD (staccato)' }
  if (name.startsWith('tag: ')) {
    const tag = name.slice('tag: '.length)
    return { kind: 'tag', label: tag, title: `Tag ${tag}` }
  }
  const prefixes = [...REMOTE_PREFIXES, ...remotes.map((r) => `${r}/`)]
  if (prefixes.some((p) => name.startsWith(p))) {
    return { kind: 'remote', label: name, title: `Ramo remoto ${name}` }
  }
  return { kind: 'local', label: name, title: `Ramo ${name}` }
}

/**
 * Etichette da mostrare in una riga: HEAD, poi rami locali, tag e remoti; oltre `max` le altre
 * finiscono in `hidden` (mostrate come «+N» con l'elenco nel title).
 */
export function refBadges(
  refs: readonly string[],
  max = 2,
  remotes: readonly string[] = [],
): { shown: RefBadgeInfo[]; hidden: RefBadgeInfo[] } {
  const all = refs
    .filter((r) => r.trim() && r.trim() !== 'origin/HEAD')
    .map((r) => classifyRef(r, remotes))
    .sort((a, b) => ORDER[a.kind] - ORDER[b.kind])
  const limit = Math.max(1, max)
  return { shown: all.slice(0, limit), hidden: all.slice(limit) }
}
