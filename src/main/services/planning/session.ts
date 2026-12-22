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
  SESSION_ID,
  SESSIONS_DIR,
  sessionFileOf,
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
import { announce } from './notify'
import { isRunningSession } from './runs'

const MAX_SESSION_BYTES = 2 * 1024 * 1024
const MAX_OVERVIEW_FOLDERS = 30
const MAX_ARCHIVED = 50
const MAX_SESSIONS = 50

/** Cartella di lavoro valida: assoluta, esistente, e non un intero disco o la cartella utente. */
export async function workFolder(input: unknown): Promise<string> {
  if (typeof input !== 'string' || !input.trim()) throw new Error('Scegli la cartella di lavoro.')
  const dir = await fs.realpath(await checkFolder(input))
  const home = await fs.realpath(os.homedir()).catch(() => os.homedir())
  if (path.parse(dir).root === dir || pathKey(dir) === pathKey(home))
    throw new Error('Scegli la cartella di un progetto, non un intero disco o la cartella utente.')
  return dir
}

/** Un'operazione alla volta per cartella sui file di sessione: salvataggi e passaggi di stato non si accavallano. */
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

/** Un id di sessione valido, altrimenti errore: l'id diventa parte del nome del file. */
export function sessionIdOf(id: unknown): string {
  if (typeof id !== 'string' || !SESSION_ID.test(id)) throw new Error('Planning non valido.')
  return id
}

/** Una cartella dentro la cartella del progetto: solo cartelle vere (un link porterebbe a scrivere altrove). */
async function dirAt(folder: string, rel: string, create: boolean): Promise<string | null> {
  let current = folder
  for (const part of rel.split('/')) {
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
  return dirAt(folder, dir, create)
}

/** Cartella libera per un nuovo planning (aggiunge -2, -3… se il nome c'è già). */
async function freeDir(folder: string, base: string): Promise<string> {
  for (let n = 1; n < 100; n++) {
    const dir = n === 1 ? base : `${base.slice(0, 76)}-${n}`
    if (!(await fs.lstat(path.join(folder, dir)).catch(() => null))) return dir
  }
  throw new Error('Troppe cartelle di planning con lo stesso nome.')
}

/** Legge un file di sessione (attiva o in archivio) e lo controlla. */
async function readAt(folder: string, rel: string): Promise<PlanningSession | null> {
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

/** Il planning attivo con questo id, o null se non c'è. */
export async function readSession(folder: string, id: string): Promise<PlanningSession | null> {
  if (!SESSION_ID.test(id)) return null
  return readAt(folder, sessionFileOf(id))
}

/** Lo stesso, ma un errore se non c'è più: per le operazioni che lo richiedono. */
export async function requireSession(folder: string, id: unknown): Promise<PlanningSession> {
  const session = await readSession(folder, sessionIdOf(id))
  if (!session) throw new Error('Il planning non c’è più: riaprilo dalla lista.')
  return session
}

/** La cartella `.devhub/planning` del progetto (dove stanno sessioni e archivio). */
export const sessionRootDir = (folder: string): Promise<string | null> => dirAt(folder, SESSION_DIR, true)

/** La cartella `.devhub/planning` della cartella indicata, da aprire nell'esploratore. */
export async function revealPlanningDir(input: unknown): Promise<string> {
  const dir = await sessionRootDir(await workFolder(input))
  if (!dir) throw new Error('La cartella dei planning non è utilizzabile.')
  return dir
}

async function writeSession(folder: string, session: PlanningSession): Promise<PlanningSession> {
  const dir = (await dirAt(folder, SESSIONS_DIR, true)) as string
  const next = { ...session, updatedAt: new Date().toISOString() }
  const body = `${JSON.stringify(next, null, 2)}\n`
  if (Buffer.byteLength(body) > MAX_SESSION_BYTES) throw new Error('La sessione è diventata troppo grande.')
  const tmp = path.join(dir, `session.${randomUUID()}.tmp`)
  await fs.writeFile(tmp, body, { encoding: 'utf-8', flag: 'wx' })
  await fs.rename(tmp, path.join(folder, sessionFileOf(next.id)))
  return next
}

/**
 * I planning attivi di una cartella. Il vecchio file unico (`session.json`) diventa un planning
 * come gli altri, con il suo id, al primo accesso.
 */
async function listSessions(folder: string): Promise<{ sessions: PlanningSession[]; error: string }> {
  const legacy = await readAt(folder, SESSION_FILE).catch(() => null)
  if (legacy) {
    await exclusive(folder, async () => {
      await writeSession(folder, legacy)
      await fs.rm(path.join(folder, SESSION_FILE))
    })
  }
  const dir = await dirAt(folder, SESSIONS_DIR, false)
  if (!dir) return { sessions: [], error: '' }
  const entries = await fs.readdir(dir, { withFileTypes: true })
  const sessions: PlanningSession[] = []
  const errors: string[] = []
  for (const entry of entries.slice(0, MAX_SESSIONS)) {
    const id = entry.name.replace(/\.json$/, '')
    if (!entry.isFile() || !entry.name.endsWith('.json') || !SESSION_ID.test(id)) continue
    try {
      const session = await readSession(folder, id)
      if (session) sessions.push(session)
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e))
    }
  }
  sessions.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  return { sessions, error: errors.join(' ') }
}

/** Mette da parte un planning attivo: il file va in archivio, niente si cancella. */
export async function archiveSession(input: unknown, id: unknown): Promise<void> {
  const folder = await workFolder(input)
  const sid = sessionIdOf(id)
  if (isRunningSession(sid))
    throw new Error('C’è un’operazione in corso su questo planning: fermala prima di archiviarlo.')
  await exclusive(folder, async () => {
    const file = path.join(folder, sessionFileOf(sid))
    if (!(await fs.lstat(file).catch(() => null))) throw new Error('Il planning non c’è più.')
    const dir = (await dirAt(folder, ARCHIVE_DIR, true)) as string
    await fs.rename(file, path.join(dir, `${Date.now()}-${randomUUID().slice(0, 8)}.json`))
  })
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
  const { sessions, error } = await listSessions(folder)
  return {
    folder,
    name: path.basename(folder),
    isGit: await isGitFolder(folder),
    aiBlocked: await touchesBlockedRepo(folder),
    files: CONTEXT_FILES.filter((f) => present.has(f.toLowerCase())),
    sessions,
    sessionError: error,
  }
}

/** Nuovo planning: se ne esistono già altri nella cartella restano dove sono, in parallelo. */
export async function startSession(input: unknown, scenario: unknown): Promise<PlanningSession> {
  const folder = await workFolder(input)
  if (!isScenario(scenario)) throw new Error('Scenario non valido.')
  return exclusive(folder, async () => {
    const id = randomUUID()
    const now = new Date()
    const dir = await freeDir(folder, planDirName(now, '', id))
    await planFolder(folder, dir, true)
    const session = await writeSession(folder, { ...newSession(scenario, id, now), dir })
    await excludeFromGit(folder).catch(() => undefined)
    return session
  })
}

/** Legge, trasforma e riscrive un planning, controllando che sia ancora quello che l'interfaccia mostra. */
export async function change(
  input: unknown,
  id: unknown,
  edit: (session: PlanningSession) => PlanningSession,
): Promise<PlanningSession> {
  const folder = await workFolder(input)
  return exclusive(folder, async () => {
    const session = await requireSession(folder, id)
    const next = await writeSession(folder, edit(session))
    announce(session, next)
    return next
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
  const current = await readSession(folder, sessionIdOf(id))
  if (current && current.step === 'requirements' && current.dir) {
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

/** I nomi dei file in archivio, dal più recente; niente link né nomi diversi da quelli dell'app. */
async function archivedFiles(folder: string): Promise<string[]> {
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
  const base = { folder: input, name: path.basename(input), active: [], archived: [] }
  try {
    const folder = await workFolder(input)
    const { sessions } = await listSessions(folder)
    const archived: PlanningSummary[] = []
    for (const file of await archivedFiles(folder)) {
      const session = await readAt(folder, `${ARCHIVE_DIR}/${file}`).catch(() => null)
      if (session) archived.push(summarize(session, file))
    }
    return {
      ...base,
      folder,
      name: path.basename(folder),
      error: '',
      active: sessions.map((s) => summarize(s)),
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

/** Quali dei .md del planning ci sono (nella sua cartella; `file` = planning in archivio). */
export async function rootDocs(input: unknown, id: unknown, file?: unknown): Promise<DocName[]> {
  const folder = await workFolder(input)
  const session =
    typeof file === 'string' && file ? await readArchived(folder, file) : await requireSession(folder, id)
  const base = await planFolder(folder, session.dir, false)
  if (!base) return []
  const found: DocName[] = []
  for (const name of REMOVABLE_DOCS) {
    const stat = await fs.lstat(path.join(base, `${name}.md`)).catch(() => null)
    if (stat?.isFile()) found.push(name)
  }
  return found
}

/**
 * Elimina per sempre un planning e, a scelta, i suoi .md. `file` vuoto = il planning attivo `id`
 * (rifiutato se un task sta girando), altrimenti un file dell'archivio.
 */
export async function deleteArchived(
  input: unknown,
  file: unknown,
  docs?: unknown,
  id?: unknown,
): Promise<void> {
  const folder = await workFolder(input)
  const { removeRootDoc } = await import('./documents')
  if (file === '') {
    const session = await requireSession(folder, id)
    if (isRunningSession(session.id) || session.tasks.some((t) => t.status === 'running'))
      throw new Error('Un’operazione è in corso: fermala prima di eliminare il planning.')
    for (const name of parseDocList(docs)) await removeRootDoc(folder, name, session.dir)
    await exclusive(folder, () => fs.rm(path.join(folder, sessionFileOf(session.id))))
    return
  }
  if (typeof file !== 'string' || !ARCHIVE_NAME.test(file))
    throw new Error('Planning in archivio non valido.')
  if (!(await archivedFiles(folder)).includes(file)) throw new Error('Il planning in archivio non c’è più.')
  const { dir } = await readArchived(folder, file)
  // import dinamico: documents.ts importa già questo modulo
  for (const name of parseDocList(docs)) await removeRootDoc(folder, name, dir)
  await exclusive(folder, () => fs.rm(path.join(folder, ARCHIVE_DIR, file)))
}

/** Un planning in archivio, solo da consultare. */
export async function readArchived(input: unknown, file: unknown): Promise<PlanningSession> {
  const folder = await workFolder(input)
  if (typeof file !== 'string' || !ARCHIVE_NAME.test(file))
    throw new Error('Planning in archivio non valido.')
  const session = await readAt(folder, `${ARCHIVE_DIR}/${file}`)
  if (!session) throw new Error('Il planning in archivio non c’è più.')
  return session
}
