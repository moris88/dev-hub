/** Gestori di versioni di Node.js supportati: nvm-windows, nvm (macOS/Linux) e fnm. */
export type NodeManagerId = 'nvm-windows' | 'nvm' | 'fnm'

export const NODE_MANAGER_LABEL: Record<NodeManagerId, string> = {
  'nvm-windows': 'nvm per Windows',
  nvm: 'nvm',
  fnm: 'fnm (Fast Node Manager)',
}

export interface NodeVersionEntry {
  version: string
  /** È quella in uso adesso secondo il gestore. */
  current: boolean
}

export interface NodeManagerState {
  id: NodeManagerId
  label: string
  /** Versione del gestore stesso. */
  managerVersion: string
  installed: NodeVersionEntry[]
}

export interface NodeVersionsState {
  managers: NodeManagerState[]
  /** Versione di Node che risponde a `node --version` nel PATH dell'app (null se non c'è). */
  active: string | null
}

export type NodeVersionAction = 'install' | 'uninstall' | 'use'

const VERSION = /^\d+\.\d+\.\d+$/
export const isNodeVersion = (v: unknown): v is string => typeof v === 'string' && VERSION.test(v)

export const isNodeManager = (v: unknown): v is NodeManagerId =>
  v === 'nvm-windows' || v === 'nvm' || v === 'fnm'

const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g')
const cleanLines = (out: string) => out.replace(ANSI, '').split(/\r?\n/)
const bySemverDesc = (a: string, b: string) => {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pb[i] ?? 0) - (pa[i] ?? 0)
  return 0
}

/**
 * Versioni installate dall'output di `nvm list` (nvm-windows), `nvm ls` (nvm) o `fnm list`.
 * Le righe di alias («default -> 20», «lts/iron -> v20…») si saltano; l'attiva è marcata con «*» o «->».
 */
export function parseInstalled(out: string): NodeVersionEntry[] {
  const seen = new Map<string, NodeVersionEntry>()
  for (const line of cleanLines(out)) {
    const m = /^\s*(->|\*)?\s*v?(\d+\.\d+\.\d+)\b/.exec(line)
    if (!m?.[2]) continue
    const current = !!m[1] || /currently using/i.test(line)
    const prev = seen.get(m[2])
    seen.set(m[2], { version: m[2], current: current || !!prev?.current })
  }
  return [...seen.values()].sort((a, b) => bySemverDesc(a.version, b.version))
}

/**
 * Versioni installabili da `nvm list available` (tabella a colonne separate da «|»), `nvm ls-remote` o `fnm ls-remote`:
 * dal più recente, senza doppioni, al massimo `limit`.
 */
export function parseAvailable(out: string, limit = 60): string[] {
  const found = new Set<string>()
  for (const line of cleanLines(out)) {
    const matches = [...line.matchAll(/v?(\d+\.\d+\.\d+)\b/g)].map((m) => m[1] as string)
    if (line.includes('|')) for (const v of matches) found.add(v)
    else if (matches[0]) found.add(matches[0])
  }
  return [...found].sort(bySemverDesc).slice(0, limit)
}

/** Versione dall'output di `node --version` / `fnm current` («v20.11.0»); null se non è una versione. */
export function parseNodeVersion(out: string): string | null {
  const m = /v?(\d+\.\d+\.\d+)/.exec(out.replace(ANSI, ''))
  return m?.[1] ?? null
}

/** Argomenti da passare al gestore per ogni azione. */
export function managerArgs(id: NodeManagerId, action: NodeVersionAction, version: string): string[] {
  if (!isNodeVersion(version)) throw new Error('Versione non valida: usa il formato 20.11.0.')
  switch (action) {
    case 'install':
      return ['install', version]
    case 'uninstall':
      return ['uninstall', version]
    case 'use':
      // nvm (unix) cambia versione solo nella shell: per renderla stabile si imposta l'alias «default».
      if (id === 'nvm') return ['alias', 'default', version]
      return id === 'fnm' ? ['default', version] : ['use', version]
  }
}
