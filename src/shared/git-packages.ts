/** Git → Pacchetti: lettura del package.json e comandi del gestore di pacchetti. Tutto puro. */
import { isPackageName, type PmDetection } from './git-audit'
import type { PackageManager } from './git-scaffold'
import { parsePackageSpec } from './node-packages'

export const DEP_TYPES = [
  'dependencies',
  'devDependencies',
  'peerDependencies',
  'optionalDependencies',
] as const
export type DepType = (typeof DEP_TYPES)[number]

export const DEP_TYPE_LABEL: Record<DepType, string> = {
  dependencies: 'Dipendenze',
  devDependencies: 'Sviluppo (dev)',
  peerDependencies: 'Peer',
  optionalDependencies: 'Opzionali',
}

export const MAX_PACKAGE_JSON = 1024 * 1024
export const MAX_ADD_PACKAGES = 20

export interface PackageEntry {
  name: string
  type: DepType
  /** Quello scritto nel package.json. */
  range: string
  /** Versione in node_modules; null se non installato (o con Yarn PnP). */
  installed: string | null
}

export interface PackageScript {
  name: string
  command: string
}

/** Il nome finisce sulla riga di comando (su Windows passa da cmd): solo caratteri innocui. */
export const isScriptName = (name: string): boolean => name.length <= 100 && /^[\w][\w:.@/-]*$/.test(name)

export const MAX_SCRIPT_ARGS_LENGTH = 300
const SCRIPT_ARG = /^[\w@+=:.,/-]+$/

/**
 * Argomenti da aggiungere dopo lo script (es. `--flag ciao`): separati da spazi, senza virgolette né caratteri di shell,
 * perché finiscono sulla riga di comando (su Windows passano da cmd). Restituisce i singoli argomenti.
 */
export function parseScriptArgs(raw: string): string[] {
  const text = raw.trim()
  if (text.length > MAX_SCRIPT_ARGS_LENGTH) throw new Error('Gli argomenti sono troppo lunghi.')
  if (!text) return []
  const args = text.split(/\s+/)
  const bad = args.find((a) => !SCRIPT_ARG.test(a))
  if (bad)
    throw new Error(
      `Argomento non consentito: «${bad}». Usa solo lettere, numeri e i simboli - _ = . : , / @ +`,
    )
  return args
}

export function listScripts(pkg: Record<string, unknown>): PackageScript[] {
  const scripts = pkg.scripts
  if (!scripts || typeof scripts !== 'object' || Array.isArray(scripts)) return []
  return Object.entries(scripts)
    .filter((e): e is [string, string] => typeof e[1] === 'string')
    .map(([name, command]) => ({ name, command }))
}

export interface PackagesInfo {
  pm: PackageManager
  berry: boolean
  /** Vuoto se non c'è un lockfile: il gestore è allora presunto. */
  lockfile: string
  /** Campo `packageManager` del package.json. */
  declared: string
  hasNodeModules: boolean
  packages: PackageEntry[]
  scripts: PackageScript[]
  /** Il package.json così com'è su disco. */
  content: string
}

export type PackageAction =
  | { kind: 'install' }
  | { kind: 'add'; specs: string[]; type: DepType }
  | { kind: 'remove'; name: string }

export interface PackagesRunResult {
  ok: boolean
  stopped: boolean
  note: string
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v)

/** Controlla il testo prima di salvarlo; restituisce l'oggetto letto. */
export function parsePackageJson(text: string): Record<string, unknown> {
  if (text.length > MAX_PACKAGE_JSON) throw new Error('Il package.json è troppo grande.')
  let value: unknown
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch (e) {
    throw new Error(`JSON non valido: ${e instanceof Error ? e.message : String(e)}`)
  }
  if (!isObject(value)) throw new Error('Il package.json deve essere un oggetto.')
  for (const type of DEP_TYPES) {
    const section = value[type]
    if (
      section !== undefined &&
      (!isObject(section) || Object.values(section).some((v) => typeof v !== 'string'))
    )
      throw new Error(`«${type}» deve essere un elenco di nome e versione.`)
  }
  if (value.scripts !== undefined && !isObject(value.scripts))
    throw new Error('«scripts» deve essere un oggetto.')
  return value
}

export function listDependencies(pkg: Record<string, unknown>): Omit<PackageEntry, 'installed'>[] {
  return DEP_TYPES.flatMap((type) => {
    const section = pkg[type]
    if (!isObject(section)) return []
    return Object.entries(section)
      .map(([name, range]) => ({ name, type, range: String(range) }))
      .sort((a, b) => a.name.localeCompare(b.name))
  })
}

/** Uno o più pacchetti separati da spazi, ognuno con `@versione` o `@tag` facoltativi. */
export function parsePackageList(input: string): string[] {
  const parts = input.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) throw new Error('Scrivi il nome del pacchetto.')
  if (parts.length > MAX_ADD_PACKAGES) throw new Error(`Al massimo ${MAX_ADD_PACKAGES} pacchetti alla volta.`)
  return parts.map(parsePackageSpec)
}

export function parsePackageAction(input: unknown): PackageAction {
  const o = isObject(input) ? input : {}
  if (o.kind === 'install') return { kind: 'install' }
  if (o.kind === 'remove') {
    const name = typeof o.name === 'string' ? o.name : ''
    if (!isPackageName(name)) throw new Error('Nome di pacchetto non valido.')
    return { kind: 'remove', name }
  }
  if (o.kind === 'add') {
    const type = DEP_TYPES.find((t) => t === o.type)
    if (!type) throw new Error('Tipo di dipendenza non valido.')
    const specs = Array.isArray(o.specs) ? o.specs.map(String) : []
    return { kind: 'add', specs: parsePackageList(specs.join(' ')), type }
  }
  throw new Error('Operazione non valida.')
}

const SAVE_FLAGS: Record<DepType, string[]> = {
  dependencies: ['--save-prod'],
  devDependencies: ['--save-dev'],
  peerDependencies: ['--save-peer'],
  optionalDependencies: ['--save-optional'],
}
const YARN_FLAGS: Record<DepType, string[]> = {
  dependencies: [],
  devDependencies: ['--dev'],
  peerDependencies: ['--peer'],
  optionalDependencies: ['--optional'],
}

/**
 * Argomenti del comando. `workspaceRoot`: la repo è la radice di un monorepo, dove pnpm e Yarn 1
 * chiedono di dirlo esplicitamente per aggiungere o togliere pacchetti.
 */
export function packageArgs(
  d: Pick<PmDetection, 'pm' | 'berry'>,
  action: PackageAction,
  workspaceRoot = false,
): string[] {
  if (action.kind === 'install') return ['install']
  const root = !workspaceRoot ? [] : d.pm === 'pnpm' ? ['-w'] : d.pm === 'yarn' && !d.berry ? ['-W'] : []
  if (action.kind === 'remove') return [d.pm === 'npm' ? 'uninstall' : 'remove', ...root, action.name]
  const flags = d.pm === 'yarn' ? YARN_FLAGS : SAVE_FLAGS
  return [d.pm === 'npm' ? 'install' : 'add', ...root, ...flags[action.type], ...action.specs]
}

export const npmPageUrl = (name: string): string =>
  isPackageName(name) ? `https://www.npmjs.com/package/${name}` : 'https://www.npmjs.com/'
