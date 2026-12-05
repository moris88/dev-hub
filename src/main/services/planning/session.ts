import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathKey } from '@shared/git'
import {
  CONTEXT_FILES,
  goToStep,
  isScenario,
  newSession,
  nextStep,
  normalizeSession,
  parseRequirements,
  SESSION_DIR,
  SESSION_FILE,
} from '@shared/planning/machine'
import type { PlanningFolderInfo, PlanningSession, StepId } from '@shared/planning/types'
import { getStorage } from '../app-config'
import { checkFolder } from '../claude-terminal'
import { runGit } from '../git-run'

const MAX_SESSION_BYTES = 2 * 1024 * 1024

/** Cartella di lavoro valida: assoluta, esistente, e non un intero disco o la cartella utente. */
export async function workFolder(input: unknown): Promise<string> {
  if (typeof input !== 'string' || !input.trim()) throw new Error('Scegli la cartella di lavoro.')
  const dir = await fs.realpath(await checkFolder(input))
  const home = await fs.realpath(os.homedir()).catch(() => os.homedir())
  if (path.parse(dir).root === dir || pathKey(dir) === pathKey(home))
    throw new Error('Scegli la cartella di un progetto, non un intero disco o la cartella utente.')
  return dir
}

/** Un'operazione alla volta per cartella: salvataggio automatico e passaggi di stato non si accavallano. */
const queues = new Map<string, Promise<unknown>>()
function exclusive<T>(folder: string, task: () => Promise<T>): Promise<T> {
  const key = pathKey(folder)
  const run = (queues.get(key) ?? Promise.resolve()).then(task)
  queues.set(
    key,
    run.catch(() => undefined),
  )
  return run
}

/** La cartella della sessione deve essere una cartella vera: un link porterebbe a scrivere altrove. */
export async function sessionDir(folder: string, create: boolean): Promise<string | null> {
  let current = folder
  for (const part of SESSION_DIR.split('/')) {
    current = path.join(current, part)
    let stat = await fs.lstat(current).catch(() => null)
    if (!stat) {
      if (!create) return null
      await fs.mkdir(current)
      stat = await fs.lstat(current)
    }
    if (stat.isSymbolicLink() || !stat.isDirectory())
      throw new Error(`«${part}» non è una cartella normale: non la uso.`)
  }
  return current
}

export async function readSession(folder: string): Promise<PlanningSession | null> {
  if (!(await sessionDir(folder, false))) return null
  const file = path.join(folder, SESSION_FILE)
  const stat = await fs.lstat(file).catch(() => null)
  if (!stat) return null
  if (!stat.isFile() || stat.size > MAX_SESSION_BYTES)
    throw new Error('La sessione salvata non è un file leggibile.')
  let raw: unknown
  try {
    raw = JSON.parse(await fs.readFile(file, 'utf-8'))
  } catch {
    throw new Error('La sessione salvata è rovinata (JSON non valido).')
  }
  const session = normalizeSession(raw)
  if (!session) throw new Error('La sessione salvata non è riconosciuta.')
  return session
}

async function writeSession(folder: string, session: PlanningSession): Promise<PlanningSession> {
  const dir = (await sessionDir(folder, true)) as string
  const next = { ...session, updatedAt: new Date().toISOString() }
  const body = `${JSON.stringify(next, null, 2)}\n`
  if (Buffer.byteLength(body) > MAX_SESSION_BYTES) throw new Error('La sessione è diventata troppo grande.')
  const tmp = path.join(dir, `session.${randomUUID()}.tmp`)
  await fs.writeFile(tmp, body, { encoding: 'utf-8', flag: 'wx' })
  await fs.rename(tmp, path.join(folder, SESSION_FILE))
  return next
}

/** Mette da parte la sessione salvata (anche se rovinata): non si cancella niente. */
async function archive(folder: string): Promise<void> {
  const dir = await sessionDir(folder, false)
  if (!dir) return
  const file = path.join(folder, SESSION_FILE)
  if (!(await fs.lstat(file).catch(() => null))) return
  const target = path.join(dir, 'archive')
  await fs.mkdir(target, { recursive: true })
  if ((await fs.lstat(target)).isSymbolicLink()) throw new Error('«archive» è un link: non la uso.')
  await fs.rename(file, path.join(target, `${Date.now()}-${randomUUID().slice(0, 8)}.json`))
}

export async function isGitFolder(folder: string): Promise<boolean> {
  const r = await runGit(folder, ['rev-parse', '--is-inside-work-tree'], { timeoutMs: 10_000 }).catch(
    () => null,
  )
  return r?.code === 0 && r.stdout.trim() === 'true'
}

/** Tiene `.devhub/` fuori da git senza toccare il `.gitignore` del progetto. */
async function excludeFromGit(folder: string): Promise<void> {
  if (!(await isGitFolder(folder))) return
  const r = await runGit(folder, ['rev-parse', '--git-path', 'info/exclude'], { timeoutMs: 10_000 })
  if (r.code !== 0) return
  const file = path.resolve(folder, r.stdout.trim())
  const text = await fs.readFile(file, 'utf-8').catch(() => '')
  if (text.split(/\r?\n/).some((l) => l.trim() === '.devhub/')) return
  await fs.mkdir(path.dirname(file), { recursive: true })
  await fs.appendFile(file, `${text && !text.endsWith('\n') ? '\n' : ''}.devhub/\n`, 'utf-8')
}

/** Vero se la cartella è, contiene o sta dentro una repo che non va mai mostrata all'AI. */
export async function touchesBlockedRepo(folder: string): Promise<boolean> {
  const asDir = (p: string) => `${pathKey(p).replace(/\/+$/, '')}/`
  const here = asDir(folder)
  const repos = await getStorage().listGitRepos()
  for (const repo of repos.filter((r) => r.aiBlocked)) {
    const there = asDir(await fs.realpath(repo.path).catch(() => repo.path))
    if (here.startsWith(there) || there.startsWith(here)) return true
  }
  return false
}

export async function inspectFolder(input: unknown): Promise<PlanningFolderInfo> {
  const folder = await workFolder(input)
  const entries = await fs.readdir(folder, { withFileTypes: true })
  const present = new Set(entries.filter((e) => e.isFile()).map((e) => e.name.toLowerCase()))
  let session: PlanningSession | null = null
  let sessionError = ''
  try {
    session = await readSession(folder)
  } catch (e) {
    sessionError = e instanceof Error ? e.message : String(e)
  }
  return {
    folder,
    name: path.basename(folder),
    isGit: await isGitFolder(folder),
    aiBlocked: await touchesBlockedRepo(folder),
    files: CONTEXT_FILES.filter((f) => present.has(f.toLowerCase())),
    session,
    sessionError,
  }
}

/** Nuova sessione. Una già presente si sostituisce solo se richiesto, e finisce in archivio. */
export async function startSession(
  input: unknown,
  scenario: unknown,
  replace: unknown,
): Promise<PlanningSession> {
  const folder = await workFolder(input)
  if (!isScenario(scenario)) throw new Error('Scenario non valido.')
  return exclusive(folder, async () => {
    const dir = await sessionDir(folder, false)
    const existing = dir && (await fs.lstat(path.join(folder, SESSION_FILE)).catch(() => null))
    if (existing && replace !== true) throw new Error('In questa cartella c’è già un planning salvato.')
    if (existing) await archive(folder)
    const session = await writeSession(folder, newSession(scenario, randomUUID(), new Date()))
    await excludeFromGit(folder).catch(() => undefined)
    return session
  })
}

/** Legge, trasforma e riscrive la sessione, controllando che sia ancora quella che l'interfaccia mostra. */
export async function change(
  input: unknown,
  id: unknown,
  edit: (session: PlanningSession) => PlanningSession,
): Promise<PlanningSession> {
  const folder = await workFolder(input)
  return exclusive(folder, async () => {
    const session = await readSession(folder)
    if (!session || session.id !== id)
      throw new Error('La sessione nella cartella è cambiata: riaprila dalla scelta dello scenario.')
    return writeSession(folder, edit(session))
  })
}

export const saveRequirements = (folder: unknown, id: unknown, requirements: unknown) =>
  change(folder, id, (s) => {
    const next = parseRequirements(requirements)
    if (s.step === 'requirements') return { ...s, requirements: next }
    // il salvataggio automatico può ripetere lo stesso testo subito dopo essere andati avanti
    if (JSON.stringify(next) === JSON.stringify(s.requirements)) return s
    throw new Error('I requisiti si modificano solo nel loro passo.')
  })

export const advance = (folder: unknown, id: unknown) => change(folder, id, nextStep)

export const backTo = (folder: unknown, id: unknown, step: unknown) =>
  change(folder, id, (s) => goToStep(s, step as StepId))

export const setPaused = (folder: unknown, id: unknown, paused: unknown) =>
  change(folder, id, (s) => ({ ...s, phase: paused === true ? 'paused' : 'idle' }))

export async function discardSession(input: unknown): Promise<void> {
  const folder = await workFolder(input)
  await exclusive(folder, () => archive(folder))
}
