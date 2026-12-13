import { isPackageName } from './git-audit'
import type { DepType } from './git-packages'

/** Un pacchetto che ha una versione più recente di quella installata. */
export interface OutdatedPackage {
  name: string
  /** Versione installata in node_modules; null se non c’è. */
  current: string | null
  /** La versione più alta che il range del package.json accetta. */
  wanted: string | null
  /** L’ultima versione pubblicata sul registro. */
  latest: string
  deprecated: boolean
  /** Dove sta nel package.json: serve ad aggiornarlo senza cambiarne la sezione; null se non c’è. */
  type: DepType | null
}

export interface PackagesOutdated {
  /** Gestore usato per il controllo (npm o pnpm). */
  pm: string
  packages: OutdatedPackage[]
}

export const MAX_OUTDATED = 500
const MAX_VERSION_LENGTH = 64

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const version = (value: unknown): string | null =>
  typeof value === 'string' && value.length > 0 && value.length <= MAX_VERSION_LENGTH ? value : null

/**
 * Legge l’output di `npm outdated --json` o `pnpm outdated --format json`: stesso formato, pnpm aggiunge
 * `isDeprecated`. Voci con nome non valido o senza versione più recente vengono scartate.
 */
export function parseOutdated(raw: string): OutdatedPackage[] {
  let data: unknown
  try {
    data = raw.trim() ? JSON.parse(raw) : {}
  } catch {
    throw new Error('Il gestore non ha restituito un elenco leggibile.')
  }
  if (!isRecord(data)) throw new Error('Il gestore non ha restituito un elenco leggibile.')
  const found: OutdatedPackage[] = []
  for (const [name, value] of Object.entries(data)) {
    if (!isPackageName(name) || !isRecord(value)) continue
    const latest = version(value.latest)
    if (!latest) continue
    found.push({
      name,
      current: version(value.current),
      wanted: version(value.wanted),
      latest,
      deprecated: value.isDeprecated === true,
      type: null,
    })
  }
  return found.sort((a, b) => a.name.localeCompare(b.name)).slice(0, MAX_OUTDATED)
}

/** Argomenti fissi del controllo. Yarn non ha un comando unico per gli aggiornamenti: non è supportato. */
export function outdatedArgs(pm: string): string[] | null {
  if (pm === 'npm') return ['outdated', '--json']
  if (pm === 'pnpm') return ['outdated', '--format', 'json']
  return null
}
