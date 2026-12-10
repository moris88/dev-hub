import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathKey } from '@shared/git'
import {
  ARCHIVE_DIR,
  ARCHIVE_NAME,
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
import { isPlanDir, planDirName } from '@shared/planning/paths'
import { parseDocList, REMOVABLE_DOCS } from '@shared/planning/removable'
import { summarize } from '@shared/planning/summary'
import type {
  DocName,
  PlanningFolderInfo,
  PlanningFolderOverview,
  PlanningSession,
  PlanningSummary,
  StepId,
} from '@shared/planning/types'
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

/** La cartella del planning nel progetto: solo cartelle vere (un link porterebbe a scrivere altrove). */
export async function planFolder(folder: string, dir: string, create: boolean): Promise<string | null> {
  if (!dir) return folder
  if (!isPlanDir(dir)) throw new Error('Cartella del planning non valida.')
  let current = folder
  for (const part of dir.split('/')) {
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

/** Cartella libera per un nuovo planning (aggiunge -2, -3… se il nome c'è già). */
async function freeDir(folder: string, base: string): Promise<string> {
  for (let n = 1; n < 100; n++) {
    const dir = n === 1 ? base : `${base.slice(0, 76)}-${n}`
    if (!(await fs.lstat(path.join(folder, dir)).catch(() => null))) return dir
  }
  throw new Error('Troppe cartelle di planning con lo stesso nome.')
}

export async function readSession(folder: string, rel = SESSION_FILE): Promise<PlanningSession | null> {
  if (!(await sessionDir(folder, false))) return null
  const file = path.join(folder, rel)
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
    const saved = await sessionDir(folder, false)
    const existing = saved && (await fs.lstat(path.join(folder, SESSION_FILE)).catch(() => null))
    if (existing && replace !== true) throw new Error('In questa cartella c’è già un planning salvato.')
    if (existing) await archive(folder)
    const id = randomUUID()
    const now = new Date()
    const dir = await freeDir(folder, planDirName(now, '', id))
    await planFolder(folder, dir, true)
    const session = await writeSession(folder, { ...newSession(scenario, id, now), dir })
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

/** Uscendo dai requisiti la cartella prende il nome dal titolo (se è ancora quello provvisorio). */
export async function advance(input: unknown, id: unknown): Promise<PlanningSession> {
  const folder = await workFolder(input)
  const current = await readSession(folder)
  if (current && current.id === id && current.step === 'requirements' && current.dir) {
    const title = current.requirements.functional.split('\n').find((l) => l.trim()) ?? ''
    const wanted = planDirName(new Date(current.createdAt), title, current.id)
    if (wanted !== current.dir && current.dir === planDirName(new Date(current.createdAt), '', current.id)) {
      const dir = await freeDir(folder, wanted)
      if (await planFolder(folder, current.dir, false))
        await fs.rename(path.join(folder, current.dir), path.join(folder, dir))
      else await planFolder(folder, dir, true)
      await change(folder, id, (s) => ({ ...s, dir }))
    }
  }
  return change(folder, id, nextStep)
}

export const backTo = (folder: unknown, id: unknown, step: unknown) =>
  change(folder, id, (s) => goToStep(s, step as StepId))

export const setPaused = (folder: unknown, id: unknown, paused: unknown) =>
  change(folder, id, (s) => ({ ...s, phase: paused === true ? 'paused' : 'idle' }))

export async function discardSession(input: unknown): Promise<void> {
  const folder = await workFolder(input)
  await exclusive(folder, () => archive(folder))
}

const MAX_OVERVIEW_FOLDERS = 30
const MAX_ARCHIVED = 50

/** I nomi dei file in archivio, dal più recente; niente link né nomi diversi da quelli dell'app. */
async function archivedFiles(folder: string): Promise<string[]> {
  if (!(await sessionDir(folder, false))) return []
  const dir = path.join(folder, ARCHIVE_DIR)
  const stat = await fs.lstat(dir).catch(() => null)
  if (!stat?.isDirectory()) return []
  const entries = await fs.readdir(dir, { withFileTypes: true })
  return entries
    .filter((e) => e.isFile() && ARCHIVE_NAME.test(e.name))
    .map((e) => e.name)
    .sort((a, b) => Number.parseInt(b, 10) - Number.parseInt(a, 10))
    .slice(0, MAX_ARCHIVED)
}

async function overviewOf(input: string): Promise<PlanningFolderOverview> {
  const base = { folder: input, name: path.basename(input), active: null, archived: [] }
  try {
    const folder = await workFolder(input)
    const active = await readSession(folder).catch(() => null)
    const archived: PlanningSummary[] = []
    for (const file of await archivedFiles(folder)) {
      const session = await readSession(folder, `${ARCHIVE_DIR}/${file}`).catch(() => null)
      if (session) archived.push(summarize(session, file))
    }
    return {
      ...base,
      folder,
      name: path.basename(folder),
      error: '',
      active: active && summarize(active),
      archived,
    }
  } catch (e) {
    return { ...base, error: e instanceof Error ? e.message : String(e) }
  }
}

/** I planning delle cartelle già usate su questo computer (l'elenco lo tiene l'interfaccia). */
export async function overview(input: unknown): Promise<PlanningFolderOverview[]> {
  if (!Array.isArray(input)) throw new Error('Elenco di cartelle non valido.')
  const folders = input
    .filter((f): f is string => typeof f === 'string' && !!f.trim())
    .slice(0, MAX_OVERVIEW_FOLDERS)
  return Promise.all(folders.map(overviewOf))
}

/** Elimina definitivamente un planning in archivio (solo i file scritti dall'app). */
/** Quali dei .md del planning ci sono (nella sua cartella; `file` = planning in archivio, vuoto = in corso). */
export async function rootDocs(input: unknown, file?: unknown): Promise<DocName[]> {
  const folder = await workFolder(input)
  const session = file ? await readArchived(folder, file) : await readSession(folder)
  const dir = session?.dir ?? ''
  const base = await planFolder(folder, dir, false)
  if (!base) return []
  const found: DocName[] = []
  for (const name of REMOVABLE_DOCS) {
    const stat = await fs.lstat(path.join(base, `${name}.md`)).catch(() => null)
    if (stat?.isFile()) found.push(name)
  }
  return found
}

/**
 * Elimina per sempre un planning e, a scelta, i suoi .md. `file` vuoto = il planning in corso
 * (rifiutato se un task sta girando), altrimenti un file dell'archivio.
 */
export async function deleteArchived(input: unknown, file: unknown, docs?: unknown): Promise<void> {
  const folder = await workFolder(input)
  if (file === '') {
    const session = await readSession(folder)
    if (!session) throw new Error('Il planning in corso non c’è più.')
    if (session.tasks.some((t) => t.status === 'running'))
      throw new Error('Un task è in esecuzione: fermalo prima di eliminare il planning.')
    const { removeRootDoc } = await import('./documents')
    for (const name of parseDocList(docs)) await removeRootDoc(folder, name, session.dir)
    await exclusive(folder, () => fs.rm(path.join(folder, SESSION_FILE)))
    return
  }
  if (typeof file !== 'string' || !ARCHIVE_NAME.test(file))
    throw new Error('Planning in archivio non valido.')
  if (!(await archivedFiles(folder)).includes(file)) throw new Error('Il planning in archivio non c’è più.')
  const { dir } = await readArchived(folder, file)
  // import dinamico: documents.ts importa già questo modulo
  const { removeRootDoc } = await import('./documents')
  for (const name of parseDocList(docs)) await removeRootDoc(folder, name, dir)
  await exclusive(folder, () => fs.rm(path.join(folder, ARCHIVE_DIR, file)))
}

/** Un planning in archivio, solo da consultare. */
export async function readArchived(input: unknown, file: unknown): Promise<PlanningSession> {
  const folder = await workFolder(input)
  if (typeof file !== 'string' || !ARCHIVE_NAME.test(file))
    throw new Error('Planning in archivio non valido.')
  const session = await readSession(folder, `${ARCHIVE_DIR}/${file}`)
  if (!session) throw new Error('Il planning in archivio non c’è più.')
  return session
}
