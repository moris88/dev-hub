/** Script approvati, richieste di pacchetti e controlli sul package.json. Codice puro. */
import { isPackageName } from '../git-audit'
import { DEP_TYPES, isScriptName, listScripts, parsePackageJson } from '../git-packages'

export const MAX_CHECK_OUTPUT = 6000

export interface PackageRequest {
  name: string
  version: string
  dev: boolean
}

/** Solo versioni semplici: il testo finisce sulla riga di comando (su Windows passa da cmd). */
const VERSION = /^\d+(\.\d+){0,2}(-[0-9A-Za-z.]+)?$/

export function parsePackageRequests(raw: unknown): PackageRequest[] {
  if (!Array.isArray(raw)) return []
  return raw.slice(0, 20).map((item) => {
    const o = (item ?? {}) as Record<string, unknown>
    const name = typeof o.name === 'string' ? o.name.trim() : ''
    if (!isPackageName(name)) throw new Error(`«${name.slice(0, 60)}» non è un nome di pacchetto npm.`)
    const version = typeof o.version === 'string' ? o.version.trim().replace(/^[\^~v]/, '') : ''
    return { name, version: VERSION.test(version) ? version : '', dev: o.dev === true }
  })
}

/**
 * Ciò che parte davvero con `run <nome>`: lo script e gli eventuali pre/post. È la «firma» che
 * l'utente approva.
 */
export function scriptSignatures(pkg: Record<string, unknown>): { name: string; signature: string }[] {
  const scripts = new Map(listScripts(pkg).map((s) => [s.name, s.command]))
  return [...scripts.keys()].filter(isScriptName).map((name) => ({
    name,
    signature: [`pre${name}`, name, `post${name}`]
      .filter((n) => scripts.has(n))
      .map((n) => `${n}: ${scripts.get(n)}`)
      .join('\n'),
  }))
}

/** Campi che l'AI non può cambiare: decidono cosa si scarica e con quale programma. */
const GUARDED = [...DEP_TYPES, 'packageManager', 'devEngines', 'pnpm', 'overrides', 'resolutions']

/** Perché una nuova versione di un package.json non si accetta; null se va bene. */
export function packageJsonRefusal(before: string | null, after: string): string | null {
  let next: Record<string, unknown>
  try {
    next = parsePackageJson(after)
  } catch (e) {
    return e instanceof Error ? e.message : 'package.json non valido.'
  }
  let previous: Record<string, unknown> = {}
  try {
    if (before !== null) previous = parsePackageJson(before)
  } catch {
    // quello di partenza è rotto: si confronta con uno vuoto
  }
  const plain = (v: unknown) =>
    v === undefined || (v && typeof v === 'object' && !Object.keys(v).length) ? '' : JSON.stringify(v)
  const changed = GUARDED.filter((key) => plain(previous[key]) !== plain(next[key]))
  return changed.length
    ? `non puoi cambiare ${changed.map((c) => `«${c}»`).join(', ')}: i pacchetti si chiedono con «packages».`
    : null
}
