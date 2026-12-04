import { spawn } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { type InitRequest, type InitResult, parseInitRequest, validateInitRequest } from '@shared/git'
import { formatCommand, installCommands, scaffoldFiles, scaffoldPackages } from '@shared/git-scaffold'
import { addRepo } from './git'
import { emitOutput } from './git-hooks'
import { runGit, runGitOk } from './git-run'

const INSTALL_TIMEOUT = 10 * 60_000

/** Esegue pnpm (argomenti sempre fissi) con l'output in diretta; su Windows serve la shell perché è uno script .cmd. */
function runPnpm(
  cwd: string,
  args: string[],
  onData: (text: string, stream: 'stdout' | 'stderr') => void,
): Promise<{ code: number | null; missing: boolean }> {
  return new Promise((resolve) => {
    const child = spawn('pnpm', args, {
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
  const manual = (why: string) => [
    `${why} Esegui nella cartella: ${installCommands(o).join(' && ')}${o.husky ? ' && pnpm pkg set scripts.prepare=husky && pnpm exec husky' : ''}.`,
  ]
  const version = await runPnpm(dir, ['--version'], () => undefined)
  if (version.missing || version.code !== 0)
    return manual(
      'pnpm non è installato (prova «corepack enable»), quindi le dipendenze non sono state installate.',
    )
  const { deps, devDeps } = scaffoldPackages(o)
  for (const args of [...(deps.length ? [['add', ...deps]] : []), ['add', '-D', ...devDeps]]) {
    emit(`$ pnpm ${args.join(' ')}\n`, 'stdout')
    const r = await runPnpm(dir, args, emit)
    if (r.code !== 0) return manual('L’installazione delle dipendenze non è riuscita.')
  }
  const fmt = formatCommand(o)
  if (fmt) await runPnpm(dir, fmt, emit) // facoltativo: se fallisce restano solo file da riformattare
  if (o.husky) {
    await runPnpm(dir, ['pkg', 'set', 'scripts.prepare=husky'], emit)
    const h = await runPnpm(dir, ['exec', 'husky'], emit)
    if (h.code !== 0)
      return [
        'Le dipendenze sono installate ma husky non si è attivato: esegui «pnpm exec husky» nella cartella.',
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

/** Crea `parentDir/name` con `git init`, imposta autore e `origin` solo per questa repo, la aggiunge all'elenco e, se richiesto, crea e installa il progetto Vite con pnpm. */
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
