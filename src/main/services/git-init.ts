import { spawn } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { type InitRequest, type InitResult, parseInitRequest, validateInitRequest } from '@shared/git'
import { formatCommand, installCommands, pmArgs, scaffoldFiles, scaffoldPackages } from '@shared/git-scaffold'
import { addRepo } from './git'
import { emitOutput } from './git-hooks'
import { runGit, runGitOk } from './git-run'

const INSTALL_TIMEOUT = 10 * 60_000

/** Esegue pnpm, npm o yarn (argomenti sempre fissi) con l'output in diretta; su Windows serve la shell perché è uno script .cmd. */
function runPm(
  pm: string,
  cwd: string,
  args: string[],
  onData: (text: string, stream: 'stdout' | 'stderr') => void,
): Promise<{ code: number | null; missing: boolean }> {
  return new Promise((resolve) => {
    const child = spawn(pm, args, {
      cwd,
      shell: process.platform === 'win32',
      windowsHide: true,
      env: { ...process.env, CI: '1' },
    })
    const timer = setTimeout(() => child.kill(), INSTALL_TIMEOUT)
    child.stdout?.on('data', (d: Buffer) => onData(d.toString(), 'stdout'))
    child.stderr?.on('data', (d: Buffer) => onData(d.toString(), 'stderr'))
    child.once('error', () => {
      clearTimeout(timer)
      resolve({ code: null, missing: true })
    })
    child.once('close', (code) => {
      clearTimeout(timer)
      // su Windows la shell risponde 1 se il comando non esiste
      resolve({ code, missing: false })
    })
  })
}

/** Scrive i file del progetto e installa le dipendenze; ogni problema è un avviso, la repo resta creata. */
async function scaffold(dir: string, req: InitRequest): Promise<string[]> {
  const o = req.scaffold
  if (!o) return []
  const emit = (text: string, stream: 'stdout' | 'stderr') =>
    emitOutput({ repoId: '', runId: req.runId, hookId: 'init', stream, text })
  for (const f of scaffoldFiles(req.name, o)) {
    const target = path.join(dir, f.path)
    await fs.mkdir(path.dirname(target), { recursive: true })
    let content = f.content
    if (f.path === 'package.json' && o.husky) {
      // `prepare: husky` fallirebbe prima di installare husky: si rimette alla fine
      const pkg = JSON.parse(content) as { scripts: Record<string, string> }
      delete pkg.scripts.prepare
      content = `${JSON.stringify(pkg, null, 2)}\n`
    }
    await fs.writeFile(target, content, 'utf-8')
    if (f.executable) await fs.chmod(target, 0o755).catch(() => undefined)
  }
  const pm = o.pm
  const run = (args: string[], onData = emit) => runPm(pm, dir, args, onData)
  const huskyCmd = `${pm} ${pmArgs.exec(pm, 'husky').join(' ')}`
  const manual = (why: string) => [
    `${why} Esegui nella cartella: ${installCommands(o).join(' && ')}${o.husky ? ` e poi imposta lo script «prepare»: «husky» in package.json ed esegui ${huskyCmd}` : ''}.`,
  ]
  const version = await run(['--version'], () => undefined)
  if (version.missing || version.code !== 0)
    return manual(
      `${pm} non è installato (prova «corepack enable»), quindi le dipendenze non sono state installate.`,
    )
  const { deps, devDeps } = scaffoldPackages(o)
  for (const args of [...(deps.length ? [pmArgs.add(pm, deps, false)] : []), pmArgs.add(pm, devDeps, true)]) {
    emit(`$ ${pm} ${args.join(' ')}\n`, 'stdout')
    const r = await run(args)
    if (r.code !== 0) return manual('L’installazione delle dipendenze non è riuscita.')
  }
  const fmt = formatCommand(o)
  if (fmt) await run(fmt) // facoltativo: se fallisce restano solo file da riformattare
  if (o.husky) {
    // lo script `prepare` si rimette ora che husky è installato (scrittura diretta: vale per ogni gestore)
    const pkgPath = path.join(dir, 'package.json')
    const pkg = JSON.parse(await fs.readFile(pkgPath, 'utf-8')) as { scripts?: Record<string, string> }
    pkg.scripts = { ...pkg.scripts, prepare: 'husky' }
    await fs.writeFile(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf-8')
    const h = await run(pmArgs.exec(pm, 'husky'))
    if (h.code !== 0)
      return [
        `Le dipendenze sono installate ma husky non si è attivato: esegui «${huskyCmd}» nella cartella.`,
      ]
  }
  return []
}

/** Nome ed email globali di git, per proporli come valori iniziali (vuoti se non impostati). */
export async function globalIdentity(): Promise<{ name: string; email: string }> {
  const get = async (key: string) =>
    (await runGit(os.homedir(), ['config', '--global', '--get', key], { timeoutMs: 10_000 })).stdout.trim()
  return { name: await get('user.name'), email: await get('user.email') }
}

/** Crea `parentDir/name` con `git init`, imposta autore e `origin` solo per questa repo, la aggiunge all'elenco e, se richiesto, crea e installa il progetto con pnpm, npm o yarn. */
export async function initRepo(raw: unknown): Promise<InitResult> {
  const req = parseInitRequest(raw)
  const problem = validateInitRequest(req)
  if (problem) throw new Error(problem)
  const stat = await fs.stat(req.parentDir).catch(() => null)
  if (!stat?.isDirectory()) throw new Error(`La cartella «${req.parentDir}» non esiste.`)
  const dest = path.join(req.parentDir, req.name)
  const existing = await fs.readdir(dest).catch(() => null)
  if (existing && existing.length > 0) throw new Error(`La cartella «${req.name}» esiste già e non è vuota.`)
  if (existing && existing.includes('.git')) throw new Error('La cartella contiene già una repo git.')
  await fs.mkdir(dest, { recursive: true })
  try {
    await runGitOk(dest, ['init', '-b', req.branch.trim()], { timeoutMs: 30_000 })
    if (req.userEmail) {
      await runGitOk(dest, ['config', '--local', 'user.name', req.userName], { timeoutMs: 10_000 })
      await runGitOk(dest, ['config', '--local', 'user.email', req.userEmail], { timeoutMs: 10_000 })
    }
    if (req.remoteUrl)
      await runGitOk(dest, ['remote', 'add', 'origin', '--', req.remoteUrl], { timeoutMs: 10_000 })
    const repo = await addRepo(dest)
    // da qui in poi la repo esiste: un problema dello scaffolding è un avviso, non un errore
    const warnings = await scaffold(dest, req).catch((e) => [
      `Lo scaffolding non è stato completato: ${e instanceof Error ? e.message : String(e)}`,
    ])
    return { repo, warnings }
  } catch (error) {
    if (!existing) await fs.rm(dest, { recursive: true, force: true }).catch(() => undefined)
    throw error
  }
}
