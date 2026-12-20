import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pickInstalledVersion, prependPath } from '@shared/node-versions'

/**
 * Cartella di riferimento per npm, pnpm e yarn: la versione predefinita di nvm (macOS/Linux) o quella
 * attiva di nvm-windows, cioè dove punta `NVM_SYMLINK`. Null se non c'è un gestore o la versione manca.
 */
export function referenceNodeBin(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
): string | null {
  if (platform === 'win32') {
    if (!env.NVM_SYMLINK) return null
    try {
      return realpathSync(env.NVM_SYMLINK)
    } catch {
      return null
    }
  }
  const nvmDir = env.NVM_DIR || path.join(os.homedir(), '.nvm')
  const versionsDir = path.join(nvmDir, 'versions', 'node')
  let alias: string
  let installed: string[]
  try {
    alias = readFileSync(path.join(nvmDir, 'alias', 'default'), 'utf8')
    installed = readdirSync(versionsDir)
      .filter((d) => /^v\d/.test(d))
      .map((d) => d.slice(1))
  } catch {
    return null
  }
  const version = pickInstalledVersion(alias, installed)
  return version ? path.join(versionsDir, `v${version}`, 'bin') : null
}

/**
 * Aggiunge la cartella di riferimento in testa al PATH di Dev Hub, così i comandi che l'app avvia
 * (pacchetti, audit, hook di Git, installazioni globali) trovano npm, pnpm e yarn di quella versione.
 * Su Windows la cartella della versione attiva contiene già npm e i suoi strumenti globali.
 */
export function applyNodeBinToPath(): string | null {
  const dir = referenceNodeBin()
  if (!dir || !existsSync(dir)) return null
  process.env.PATH = prependPath(process.env.PATH ?? '', [dir], path.delimiter)
  return dir
}
