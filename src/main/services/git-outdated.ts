import { type ChildProcess, spawn } from 'node:child_process'
import { isPackageName } from '@shared/git-audit'
import { outdatedArgs, type PackagesOutdated, parseOutdated } from '@shared/git-outdated'
import { listDependencies, parsePackageJson } from '@shared/git-packages'
import {
  buildUpdatePrompt,
  parseUpdateAssessment,
  UPDATE_SYSTEM,
  UPDATE_TOOL,
  type UpdateAssessment,
} from '@shared/git-update-ai'
import { callToolWith } from './ai-engine-call'
import { getStorage } from './app-config'
import { findRepo } from './git'
import { findUsages } from './git-audit'
import { detect, packageFile, refuseShadow } from './git-packages'
import { killTree } from './git-run'

const TIMEOUT = 2 * 60_000
const MAX_STDOUT = 5 * 1024 * 1024

/** Esegue il gestore con argomenti fissi e restituisce ciò che ha scritto su stdout. */
function runOutdated(pm: string, args: string[], cwd: string): Promise<string> {
  const windows = process.platform === 'win32'
  return new Promise((resolve, reject) => {
    // su Windows sono script .cmd e serve la shell: gli argomenti sono costanti
    const child: ChildProcess = spawn(pm, args, {
      cwd,
      shell: windows,
      detached: !windows,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
    })
    let out = ''
    let err = ''
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      killTree(child)
    }, TIMEOUT)
    child.stdout?.setEncoding('utf8')
    child.stdout?.on('data', (chunk: string) => {
      if (out.length < MAX_STDOUT) out += chunk
    })
    child.stderr?.setEncoding('utf8')
    child.stderr?.on('data', (chunk: string) => {
      if (err.length < 20_000) err += chunk
    })
    child.once('error', () => {
      clearTimeout(timer)
      reject(new Error(`${pm} non è installato o non è nel PATH.`))
    })
    child.once('close', (code) => {
      clearTimeout(timer)
      if (timedOut) return reject(new Error('Il registro dei pacchetti non ha risposto in tempo.'))
      // npm e pnpm escono con 1 quando trovano aggiornamenti: conta quello che hanno scritto
      if (out.trim() || code === 0) return resolve(out || '{}')
      reject(
        new Error(
          `${pm} non ha risposto (codice ${code ?? '?'}): ${err.trim().slice(-300) || 'nessun dettaglio'}`,
        ),
      )
    })
  })
}

/** Controlla quali pacchetti hanno una versione più recente. Solo lettura: non cambia né package.json né node_modules. */
export async function packagesOutdated(id: string): Promise<PackagesOutdated> {
  const { root, content } = await packageFile(id)
  const pkg = parsePackageJson(content)
  const declared = typeof pkg.packageManager === 'string' ? pkg.packageManager : ''
  const { pm } = await detect(root, declared)
  const args = outdatedArgs(pm)
  if (!args) throw new Error('Il controllo degli aggiornamenti non è disponibile con Yarn: usa npm o pnpm.')
  await refuseShadow(root, pm)
  const types = new Map(listDependencies(pkg).map((dep) => [dep.name, dep.type]))
  const packages = parseOutdated(await runOutdated(pm, args, root)).map((p) => ({
    ...p,
    type: types.get(p.name) ?? null,
  }))
  return { pm, packages }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const short = (value: unknown, max: number): string | null =>
  typeof value === 'string' && value.length > 0 ? value.slice(0, max) : null

/**
 * Valutazione AI di un aggiornamento: impegno, rischi per la repo e passi. Manda all'AI il nome, le versioni
 * e i punti d’uso nel codice (già filtrati dai segreti e dai file esclusi). Rifiuta le repo «Non inviare all’AI».
 */
export async function packageUpdateAssessment(id: string, raw: unknown): Promise<UpdateAssessment> {
  const o = isRecord(raw) ? raw : {}
  const name = typeof o.name === 'string' ? o.name : ''
  if (!isPackageName(name)) throw new Error('Nome di pacchetto non valido.')
  const repo = await findRepo(id)
  if (repo.aiBlocked)
    throw new Error('Questa repo è segnata come «Non inviare all’AI»: puoi cambiarlo in Impostazioni → Git.')
  const { root, content } = await packageFile(id)
  const pkg = parsePackageJson(content)
  const declared = typeof pkg.packageManager === 'string' ? pkg.packageManager : ''
  const { pm } = await detect(root, declared)
  const usages = await findUsages(root, name, repo.aiExclude ?? [])
  const settings = await getStorage().readSettings()
  const { input } = await callToolWith(
    UPDATE_SYSTEM,
    buildUpdatePrompt({
      name,
      current: short(o.current, 64),
      wanted: short(o.wanted, 64),
      latest: short(o.latest, 64) ?? '?',
      section: typeof o.type === 'string' ? o.type : null,
      pm,
      usages,
      language: settings.git.commitLanguage,
    }),
    UPDATE_TOOL,
    4_000,
  )
  return parseUpdateAssessment(input)
}
