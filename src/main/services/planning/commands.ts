/** I soli comandi che il Planning può lanciare: script approvati e installazioni confermate. */
import { spawn } from 'node:child_process'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { stripAnsi } from '@shared/ansi'
import type { PmDetection } from '@shared/git-audit'
import { MAX_PACKAGE_JSON, packageArgs, parsePackageJson } from '@shared/git-packages'
import { MAX_CHECK_OUTPUT, scriptSignatures } from '@shared/planning/commands'
import type { ApprovedScript, CheckResult, InstallRequest } from '@shared/planning/types'
import { detect, refuseShadow } from '../git-packages'
import { killTree } from '../git-run'

const CHECK_TIMEOUT = 5 * 60_000
const INSTALL_TIMEOUT = 10 * 60_000

export interface Project {
  pm: PmDetection
  pkg: Record<string, unknown>
}

/** Il package.json della cartella di lavoro; null se non c'è. Un link non si segue. */
export async function readProject(folder: string): Promise<Project | null> {
  const file = path.join(folder, 'package.json')
  const stat = await fs.lstat(file).catch(() => null)
  if (!stat) return null
  if (!stat.isFile() || stat.size > MAX_PACKAGE_JSON)
    throw new Error('package.json non è un file normale o è troppo grande: non lo uso.')
  const pkg = parsePackageJson(await fs.readFile(file, 'utf-8'))
  const declared = typeof pkg.packageManager === 'string' ? pkg.packageManager : ''
  return { pm: await detect(folder, declared), pkg }
}

export interface CommandResult {
  ok: boolean
  output: string
}

async function runPm(
  folder: string,
  pm: string,
  args: string[],
  signal: AbortSignal,
  onOutput: (tail: string) => void,
  timeoutMs: number,
): Promise<CommandResult> {
  await refuseShadow(folder, pm)
  if (signal.aborted) throw new Error('Comando interrotto.')
  const windows = process.platform === 'win32'
  return new Promise((resolve, reject) => {
    let tail = ''
    let sent = 0
    let timedOut = false
    // su Windows sono script .cmd e serve la shell: gli argomenti sono costanti o nomi controllati
    const child = spawn(pm, args, {
      cwd: folder,
      shell: windows,
      detached: !windows,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        // CI: niente modalità interattive o «watch»
        CI: '1',
        NO_COLOR: '1',
        FORCE_COLOR: '0',
        npm_config_confirm_modules_purge: 'false',
        // altrimenti `pnpm run` installerebbe da solo i pacchetti non ancora confermati
        npm_config_verify_deps_before_run: 'false',
        pnpm_config_verify_deps_before_run: 'false',
      },
    })
    const stop = () => killTree(child)
    signal.addEventListener('abort', stop, { once: true })
    const timer = setTimeout(() => {
      timedOut = true
      stop()
    }, timeoutMs)
    for (const stream of [child.stdout, child.stderr]) {
      stream?.setEncoding('utf8')
      stream?.on('data', (chunk: string) => {
        tail = (tail + stripAnsi(chunk)).slice(-MAX_CHECK_OUTPUT)
        if (Date.now() - sent < 120) return
        sent = Date.now()
        onOutput(tail)
      })
    }
    let finished = false
    const finish = (code: number | null, problem = '') => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      signal.removeEventListener('abort', stop)
      if (signal.aborted) return reject(new Error('Comando interrotto.'))
      const why = timedOut
        ? '\nTempo massimo superato: lo script deve terminare da solo.'
        : problem && `\n${problem}`
      resolve({ ok: code === 0 && !timedOut, output: `${tail}${why}`.trim() })
    }
    child.once('error', () => finish(null, `${pm} non è installato o non è nel PATH.`))
    child.once('close', (code) => finish(code))
  })
}

/** Esegue in ordine gli script approvati e si ferma al primo che fallisce. */
export async function runChecks(
  folder: string,
  approved: ApprovedScript[],
  signal: AbortSignal,
  onOutput: (command: string, tail: string) => void,
): Promise<CheckResult[]> {
  const results: CheckResult[] = []
  for (const script of approved) {
    // riletto ogni volta: il package.json può essere appena cambiato
    const project = await readProject(folder)
    const now = project && scriptSignatures(project.pkg).find((s) => s.name === script.name)
    if (!project || now?.signature !== script.signature) {
      results.push({
        name: script.name,
        ok: false,
        output: 'Lo script è cambiato o non c’è più dopo l’approvazione: non l’ho eseguito.',
      })
      break
    }
    const command = `${project.pm.pm} run ${script.name}`
    onOutput(command, '')
    const out = await runPm(
      folder,
      project.pm.pm,
      ['run', script.name],
      signal,
      (tail) => onOutput(command, tail),
      CHECK_TIMEOUT,
    )
    results.push({ name: script.name, ...out })
    if (!out.ok) break
  }
  return results
}

/** Argomenti dell'installazione, sempre senza eseguire gli script di installazione. */
export function installArgs(pm: PmDetection, request: InstallRequest, workspaceRoot: boolean): string[] {
  const spec = request.version ? `${request.name}@${request.version}` : request.name
  const type = request.dev ? 'devDependencies' : 'dependencies'
  const args = packageArgs(pm, { kind: 'add', specs: [spec], type }, workspaceRoot)
  return [...args, pm.pm === 'yarn' && pm.berry ? '--mode=skip-build' : '--ignore-scripts']
}

export async function isWorkspaceRoot(folder: string, project: Project): Promise<boolean> {
  if (project.pm.pm !== 'pnpm') return project.pkg.workspaces !== undefined
  const file = await fs.readFile(path.join(folder, 'pnpm-workspace.yaml'), 'utf-8').catch(() => '')
  return /^packages\s*:/m.test(file)
}

export async function runInstall(
  folder: string,
  request: InstallRequest,
  signal: AbortSignal,
  onOutput: (command: string, tail: string) => void,
): Promise<CommandResult> {
  const project = await readProject(folder)
  if (!project) throw new Error('Manca il package.json: prima serve il task che lo crea.')
  const args = installArgs(project.pm, request, await isWorkspaceRoot(folder, project))
  const command = `${project.pm.pm} ${args.join(' ')}`
  onOutput(command, '')
  return runPm(folder, project.pm.pm, args, signal, (tail) => onOutput(command, tail), INSTALL_TIMEOUT)
}
