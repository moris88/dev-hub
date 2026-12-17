import { type ChildProcess, spawn } from 'node:child_process'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { stripAnsi } from '@shared/ansi'
import { detectPackageManager, isPackageName, type PmDetection } from '@shared/git-audit'
import {
  isScriptName,
  listDependencies,
  listScripts,
  MAX_PACKAGE_JSON,
  type PackageEntry,
  type PackagesInfo,
  type PackagesRunResult,
  packageArgs,
  parsePackageAction,
  parsePackageJson,
  parseScriptArgs,
} from '@shared/git-packages'
import { repoPath } from './git'
import { emitOutput } from './git-hooks'
import { killTree } from './git-run'

const TIMEOUT = 10 * 60_000

/** Il package.json della radice: un link simbolico non si legge né si scrive. */
export async function packageFile(id: string): Promise<{ root: string; file: string; content: string }> {
  const root = await fs.realpath(await repoPath(id))
  const file = path.join(root, 'package.json')
  const stat = await fs.lstat(file).catch(() => null)
  if (!stat) throw new Error('In questa repo non c’è un package.json.')
  if (!stat.isFile()) throw new Error('package.json non è un file normale (forse un link): non lo apro.')
  if (stat.size > MAX_PACKAGE_JSON) throw new Error('Il package.json è troppo grande.')
  return { root, file, content: await fs.readFile(file, 'utf-8') }
}

/** Dal lockfile; se manca si va per il campo `packageManager`, altrimenti npm. */
export async function detect(root: string, declared: string): Promise<PmDetection> {
  const files = await fs.readdir(root)
  const found = detectPackageManager(files, declared, files.includes('.yarnrc.yml'))
  if (found) return found
  const pm = (/^(pnpm|npm|yarn)@/.exec(declared)?.[1] ?? 'npm') as PmDetection['pm']
  return {
    pm,
    lockfile: '',
    berry: pm === 'yarn' && !/^yarn@1\./.test(declared),
  }
}

async function installedVersion(root: string, name: string): Promise<string | null> {
  // il nome viene dal file: solo un nome vero può diventare un percorso
  if (!isPackageName(name)) return null
  try {
    const text = await fs.readFile(
      path.join(root, 'node_modules', ...name.split('/'), 'package.json'),
      'utf-8',
    )
    const version = (JSON.parse(text) as { version?: unknown }).version
    return typeof version === 'string' ? version : null
  } catch {
    return null
  }
}

/** package.json letto in modo tollerante: se è rotto si deve poter aprire per correggerlo. */
function lenient(content: string): Record<string, unknown> {
  try {
    return parsePackageJson(content)
  } catch {
    return {}
  }
}

const declaredPm = (pkg: Record<string, unknown>): string =>
  typeof pkg.packageManager === 'string' ? pkg.packageManager : ''

export async function packagesInfo(id: string): Promise<PackagesInfo> {
  const { root, content } = await packageFile(id)
  const pkg = lenient(content)
  const d = await detect(root, declaredPm(pkg))
  const packages: PackageEntry[] = await Promise.all(
    listDependencies(pkg).map(async (p) => ({
      ...p,
      installed: await installedVersion(root, p.name),
    })),
  )
  const modules = await fs.stat(path.join(root, 'node_modules')).catch(() => null)
  return {
    pm: d.pm,
    berry: d.berry,
    lockfile: d.lockfile,
    declared: declaredPm(pkg),
    hasNodeModules: !!modules?.isDirectory(),
    packages,
    scripts: listScripts(pkg),
    content,
  }
}

/**
 * Salva il package.json scritto nell'app. `expected` è il testo da cui si è partiti: se nel frattempo
 * il file è cambiato non si sovrascrive. Gli a capo restano quelli del file.
 */
export async function packagesSave(id: string, content: unknown, expected: unknown): Promise<void> {
  if (typeof content !== 'string' || typeof expected !== 'string') throw new Error('Contenuto non valido.')
  parsePackageJson(content)
  const current = await packageFile(id)
  if (current.content !== expected)
    throw new Error('Il package.json è cambiato su disco: ricaricalo prima di salvare.')
  let text = content.replace(/\r\n/g, '\n')
  if (!text.endsWith('\n')) text += '\n'
  if (current.content.includes('\r\n')) text = text.replace(/\n/g, '\r\n')
  const tmp = `${current.file}.devhub-tmp`
  await fs.writeFile(tmp, text, 'utf-8')
  await fs.rename(tmp, current.file)
}

/**
 * Su Windows cmd cerca i programmi prima nella cartella corrente: un `pnpm.cmd` nella repo verrebbe
 * eseguito al posto del gestore vero.
 */
export async function refuseShadow(root: string, pm: string): Promise<void> {
  if (process.platform !== 'win32') return
  const names = ['exe', 'cmd', 'bat', 'com'].map((ext) => `${pm}.${ext}`)
  const shadow = (await fs.readdir(root)).find((f) => names.includes(f.toLowerCase()))
  if (shadow) throw new Error(`Nella repo c’è un file «${shadow}» che verrebbe eseguito al posto di ${pm}.`)
}

/** Cosa lanciare nel terminale per uno script: il nome deve esistere nel package.json salvato. */
export async function scriptCommand(
  id: string,
  rawName: unknown,
  rawArgs: unknown = '',
): Promise<{ cwd: string; parts: string[] }> {
  const name = typeof rawName === 'string' ? rawName : ''
  const args = parseScriptArgs(typeof rawArgs === 'string' ? rawArgs : '')
  const { root, content } = await packageFile(id)
  const pkg = parsePackageJson(content)
  if (!listScripts(pkg).some((s) => s.name === name))
    throw new Error('Questo script non è più nel package.json: ricarica l’elenco.')
  if (!isScriptName(name))
    throw new Error('Il nome dello script contiene caratteri che non posso passare al terminale.')
  const { pm } = await detect(root, declaredPm(pkg))
  await refuseShadow(root, pm)
  return { cwd: root, parts: [pm, 'run', name, ...args] }
}

interface Run {
  child: ChildProcess | null
  stopped: boolean
}
const running = new Map<string, Run>()

export function packagesStop(id: string): void {
  const run = running.get(id)
  if (!run?.child) return
  run.stopped = true
  killTree(run.child)
}

export function stopAllPackageRuns(): void {
  for (const id of [...running.keys()]) packagesStop(id)
}

/** Installa, aggiunge o toglie pacchetti col gestore della repo; l'output arriva in diretta (hookId `packages`). */
export async function packagesRun(
  id: string,
  rawRunId: unknown,
  rawAction: unknown,
): Promise<PackagesRunResult> {
  const action = parsePackageAction(rawAction)
  const runId = typeof rawRunId === 'string' ? rawRunId.slice(0, 80) : ''
  if (running.has(id)) throw new Error('In questa repo c’è già un’operazione sui pacchetti in corso.')
  const run: Run = { child: null, stopped: false }
  running.set(id, run)
  try {
    const { root, content } = await packageFile(id)
    const pkg = parsePackageJson(content)
    const d = await detect(root, declaredPm(pkg))
    const workspace = await fs.readFile(path.join(root, 'pnpm-workspace.yaml'), 'utf-8').catch(() => '')
    const isRoot = d.pm === 'pnpm' ? /^packages\s*:/m.test(workspace) : pkg.workspaces !== undefined
    const args = packageArgs(d, action, isRoot)
    await refuseShadow(root, d.pm)
    const emit = (text: string, stream: 'stdout' | 'stderr') =>
      emitOutput({ repoId: id, runId, hookId: 'packages', stream, text })
    emit(`$ ${d.pm} ${args.join(' ')}\n`, 'stdout')
    const windows = process.platform === 'win32'
    return await new Promise<PackagesRunResult>((resolve) => {
      let tail = ''
      let timedOut = false
      let done = false
      // su Windows sono script .cmd e serve la shell: gli argomenti sono costanti o nomi di pacchetto controllati
      const child = spawn(d.pm, args, {
        cwd: root,
        shell: windows,
        detached: !windows,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        // senza terminale pnpm si fermerebbe a chiedere conferma prima di rifare node_modules
        env: {
          ...process.env,
          NO_COLOR: '1',
          FORCE_COLOR: '0',
          npm_config_confirm_modules_purge: 'false',
        },
      })
      run.child = child
      const timer = setTimeout(() => {
        timedOut = true
        killTree(child)
      }, TIMEOUT)
      for (const [stream, name] of [
        [child.stdout, 'stdout'],
        [child.stderr, 'stderr'],
      ] as const) {
        stream?.setEncoding('utf8')
        stream?.on('data', (chunk: string) => {
          const text = stripAnsi(chunk)
          tail = (tail + text).slice(-20_000)
          emit(text, name)
        })
      }
      const explain = (code: number | null, missing: boolean): string => {
        if (run.stopped) return 'Operazione interrotta: controlla package.json e lockfile.'
        if (timedOut) return 'Tempo massimo superato.'
        if (missing || /not recognized|non è riconosciuto|command not found/i.test(tail))
          return `${d.pm} non è installato o non è nel PATH (prova «corepack enable»).`
        return `${d.pm} è uscito con un errore (codice ${code ?? '?'}): i dettagli sono nell’output.`
      }
      const finish = (code: number | null, missing: boolean) => {
        if (done) return
        done = true
        clearTimeout(timer)
        const ok = code === 0 && !run.stopped && !timedOut
        resolve({
          ok,
          stopped: run.stopped,
          note: ok ? '' : explain(code, missing),
        })
      }
      child.once('error', () => finish(null, true))
      child.once('close', (code) => finish(code, false))
    })
  } finally {
    running.delete(id)
  }
}
