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
  /** Su Windows il PATH si può ricaricare dal registro («Aggiorna PATH»). */
  windows: boolean
}

/**
 * PATH nuovo per Dev Hub: prima quello di sistema e poi quello dell'utente (dal registro), poi le voci
 * che l'app già aveva. Le variabili `%NOME%` si espandono con `env`; i doppioni (senza maiuscole e
 * senza `\` finale) si tolgono tenendo la prima occorrenza.
 */
export function mergePath(
  current: string,
  machine: string,
  user: string,
  env: Record<string, string | undefined>,
): string {
  const byName = new Map<string, string>()
  for (const [k, v] of Object.entries(env)) if (v !== undefined) byName.set(k.toLowerCase(), v)
  const expand = (value: string) =>
    value.replace(/%([^%]+)%/g, (whole, name: string) => byName.get(name.toLowerCase()) ?? whole)
  const entries = [machine, user, current].flatMap((part) =>
    expand(part)
      .split(';')
      .map((e) => e.trim())
      .filter(Boolean),
  )
  const seen = new Set<string>()
  const out: string[] = []
  for (const e of entries) {
    const key = e.replace(/[\\/]+$/, '').toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(e)
  }
  return out.join(';')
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
  // nvm (unix) e fnm: «in uso» è la versione `default`, quella che si apre nei nuovi terminali.
  // Il «->» di nvm indica invece il Node nel PATH di Dev Hub, che può essere un'altra.
  const fallback = defaultVersion(out)
  if (fallback && seen.has(fallback))
    for (const entry of seen.values()) entry.current = entry.version === fallback
  return [...seen.values()].sort((a, b) => bySemverDesc(a.version, b.version))
}

/** La versione dell'alias `default`: `default -> 20 (-> v20.11.0)` di nvm o `* v20.11.0 default` di fnm. */
export function defaultVersion(out: string): string | null {
  for (const line of cleanLines(out)) {
    const nvm = /^\s*default\s*->.*\(->\s*v?(\d+\.\d+\.\d+)/.exec(line)
    if (nvm?.[1]) return nvm[1]
    const fnm = /^\s*\*?\s*v?(\d+\.\d+\.\d+)\s+.*\bdefault\b/.exec(line)
    if (fnm?.[1]) return fnm[1]
  }
  return null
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
/** Strumenti globali che si installano con npm dentro una versione di Node. Il nome è fisso: mai dall'utente. */
export const NODE_TOOL_SPEC = {
  pnpm: 'pnpm@11',
  yarn: 'yarn@1',
} as const
export type NodeTool = keyof typeof NODE_TOOL_SPEC
export const NODE_TOOLS = Object.keys(NODE_TOOL_SPEC) as NodeTool[]
export const isNodeTool = (v: unknown): v is NodeTool =>
  typeof v === 'string' && (NODE_TOOLS as string[]).includes(v)

/** Argomenti di `npm install -g` per gli strumenti scelti (solo quelli noti, senza doppioni). */
export function globalInstallSpecs(tools: unknown[]): string[] {
  const picked = new Set(tools.filter(isNodeTool))
  return NODE_TOOLS.filter((t) => picked.has(t)).map((t) => NODE_TOOL_SPEC[t])
}

/** Strumenti di cui si controlla e si aggiorna la versione dentro una versione di Node. */
export const NODE_UPDATABLE = ['npm', 'pnpm', 'yarn'] as const
export type NodeUpdatable = (typeof NODE_UPDATABLE)[number]
export const isNodeUpdatable = (v: unknown): v is NodeUpdatable =>
  typeof v === 'string' && (NODE_UPDATABLE as readonly string[]).includes(v)

export interface NodeToolStatus {
  name: NodeUpdatable
  /** Versione installata nella versione di Node scelta (null se manca). */
  installed: string | null
  /** Ultima versione pubblicata con la stessa major di quella installata (null se non si legge il registro). */
  latest: string | null
  /** Aggiornamento proposto: `latest` se è più recente di `installed`. L'utente può saltarlo. */
  update: string | null
}

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/
export const isSemver = (v: unknown): v is string => typeof v === 'string' && SEMVER.test(v)

/** Confronto semver: true se `a` è più recente di `b`. Versioni non valide → false. */
export function isNewerVersion(a: string, b: string): boolean {
  const ma = SEMVER.exec(a)
  const mb = SEMVER.exec(b)
  if (!ma || !mb) return false
  for (let i = 1; i <= 3; i++) {
    const d = Number(ma[i]) - Number(mb[i])
    if (d !== 0) return d > 0
  }
  return false
}

/** Versioni globali da `npm ls -g --depth=0 --json`: { nome: versione }. Output non valido → {}. */
export function parseGlobalVersions(json: string): Record<string, string> {
  try {
    const parsed = JSON.parse(json) as { dependencies?: Record<string, { version?: unknown }> }
    const out: Record<string, string> = {}
    for (const [name, info] of Object.entries(parsed.dependencies ?? {})) {
      if (typeof info?.version === 'string') out[name] = info.version
    }
    return out
  } catch {
    return {}
  }
}

/** La più recente tra quelle pubblicate (output di `npm view <pkg> version --json`, stringa o elenco). */
export function latestVersion(json: string): string | null {
  let list: unknown
  try {
    list = JSON.parse(json)
  } catch {
    return null
  }
  const all = (Array.isArray(list) ? list : [list]).filter(isSemver)
  let best: string | null = null
  for (const v of all) if (!best || isNewerVersion(v, best)) best = v
  return best
}

/**
 * Versione installata che corrisponde all'alias di nvm (`default`, `26`, `26.15.1`…).
 * Alias come `lts/*` o `node` non si risolvono qui: restano null.
 */
export function pickInstalledVersion(alias: string, installed: string[]): string | null {
  const a = alias.trim().replace(/^v/, '')
  if (!a) return null
  if (isSemver(a)) return installed.includes(a) ? a : null
  let best: string | null = null
  for (const v of installed) {
    if (!isSemver(v) || !(v === a || v.startsWith(`${a}.`))) continue
    if (!best || isNewerVersion(v, best)) best = v
  }
  return best
}

/**
 * PATH con queste cartelle in testa, senza doppioni (su Windows senza distinguere le maiuscole).
 * Serve perché pnpm, npm e yarn della versione di riferimento vengano trovati dai comandi che Dev Hub avvia.
 */
export function prependPath(current: string, dirs: string[], sep: string): string {
  const windows = sep === ';'
  const seen = new Set<string>()
  const out: string[] = []
  for (const entry of [...dirs, ...current.split(sep)]) {
    const e = entry.trim()
    if (!e) continue
    const key = (windows ? e.toLowerCase() : e).replace(/[\\/]+$/, '')
    if (seen.has(key)) continue
    seen.add(key)
    out.push(e)
  }
  return out.join(sep)
}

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
