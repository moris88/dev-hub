/** Scrittura dei file del progetto: confinata nella cartella, con copia di ciò che c'era prima. */
import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { writeRefusal } from '@shared/planning/changes'
import { unifiedDiff } from '@shared/planning/diff'
import type { ChangedFile, PlanningSession, TaskDiff } from '@shared/planning/types'
import { sessionRootDir } from './session'

export interface Write {
  path: string
  /** Null se il file non c'era / va cancellato. */
  before: Buffer | null
  after: Buffer | null
}

/** Percorso assoluto di destinazione: nessun link lungo la strada, nessun file al posto di una cartella. */
export async function target(folder: string, rel: string): Promise<{ full: string; exists: boolean }> {
  const parts = rel.split('/')
  if (parts.some((p) => !p || p === '.' || p === '..' || p.includes('\\') || p.includes(':')))
    throw new Error(`Percorso non valido: «${rel}».`)
  let current = folder
  for (const [i, part] of parts.entries()) {
    current = path.join(current, part)
    const stat = await fs.lstat(current).catch((e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') return null
      throw e
    })
    if (!stat) return { full: path.join(folder, ...parts), exists: false }
    const last = i === parts.length - 1
    if (stat.isSymbolicLink() || (last ? !stat.isFile() : !stat.isDirectory()))
      throw new Error(`«${rel}» passa per un link o non è un file normale: non lo tocco.`)
  }
  return { full: current, exists: true }
}

export async function readTarget(folder: string, rel: string): Promise<Buffer | null> {
  const t = await target(folder, rel)
  return t.exists ? fs.readFile(t.full) : null
}

const same = (a: Buffer | null, b: Buffer | null) => (a === null || b === null ? a === b : a.equals(b))

async function put(folder: string, rel: string, content: Buffer | null): Promise<void> {
  const t = await target(folder, rel)
  if (content === null) {
    if (t.exists) await fs.unlink(t.full)
    return
  }
  await fs.mkdir(path.dirname(t.full), { recursive: true })
  const mode = t.exists ? (await fs.stat(t.full)).mode : null
  const tmp = `${t.full}.${randomUUID()}.devhub-tmp`
  await fs.writeFile(tmp, content, { flag: 'wx' })
  if (mode !== null) await fs.chmod(tmp, mode)
  await fs.rename(tmp, t.full).catch(async (e) => {
    await fs.rm(tmp, { force: true })
    throw e
  })
}

interface Manifest {
  files: { path: string; existed: boolean; deleted: boolean }[]
}

async function taskDir(folder: string, sessionId: string, taskId: string): Promise<string> {
  if (![sessionId, taskId].every((v) => /^[\w-]{1,64}$/.test(v))) throw new Error('Richiesta non valida.')
  return path.join((await sessionRootDir(folder)) as string, 'runs', sessionId, taskId)
}

/** Applica le modifiche di un task; prima salva le copie, così si possono confrontare e annullare. */
export async function applyWrites(
  folder: string,
  sessionId: string,
  taskId: string,
  writes: Write[],
  /** Copie di un passaggio precedente sullo stesso task: l'annullamento torna all'inizio del task. */
  previous: Write[] = [],
  /** Vero se i file li ha già scritti Claude Code: si salvano solo le copie. */
  written = false,
) {
  // se un file è cambiato mentre l'AI scriveva, non si tocca niente
  if (!written)
    for (const w of writes)
      if (!same(await readTarget(folder, w.path), w.before))
        throw new Error(`«${w.path}» è cambiato durante l’esecuzione: non ho scritto niente. Riprova.`)
  if (!writes.length) return
  const dir = await taskDir(folder, sessionId, taskId)
  await dropWrites(folder, sessionId, taskId)
  await fs.mkdir(dir, { recursive: true })
  const merged = new Map(previous.map((w) => [w.path, w]))
  for (const w of writes) {
    const first = merged.get(w.path)
    merged.set(w.path, first ? { ...w, before: first.before } : w)
  }
  // un file creato e poi tolto dallo stesso task non lascia traccia
  const all = [...merged.values()].filter((w) => w.before !== null || w.after !== null)
  const manifest: Manifest = {
    files: all.map((w) => ({ path: w.path, existed: w.before !== null, deleted: w.after === null })),
  }
  for (const [i, w] of all.entries()) {
    if (w.before) await fs.writeFile(path.join(dir, `${i}.before`), w.before)
    if (w.after) await fs.writeFile(path.join(dir, `${i}.after`), w.after)
  }
  await fs.writeFile(path.join(dir, 'manifest.json'), JSON.stringify(manifest))
  if (!written) for (const w of writes) await put(folder, w.path, w.after)
}

/** Le copie salvate per un task; elenco vuoto se non ha modificato niente. */
export async function savedWrites(folder: string, sessionId: string, taskId: string): Promise<Write[]> {
  const dir = await taskDir(folder, sessionId, taskId)
  const raw = await fs.readFile(path.join(dir, 'manifest.json'), 'utf-8').catch(() => null)
  if (raw === null) return []
  const manifest = JSON.parse(raw) as Manifest
  // anche le copie su disco si rileggono con sospetto: valgono solo percorsi che un task può scrivere
  if (manifest.files.some((f) => writeRefusal(String(f.path), [])))
    throw new Error('Le copie salvate per questo task non sono valide.')
  return Promise.all(
    manifest.files.map(async (f, i) => ({
      path: String(f.path),
      before: f.existed ? await fs.readFile(path.join(dir, `${i}.before`)) : null,
      after: f.deleted ? null : await fs.readFile(path.join(dir, `${i}.after`)),
    })),
  )
}

/** Cosa è cambiato nell'insieme dell'esecuzione: dallo stato iniziale a quello attuale. */
export async function changedFiles(folder: string, session: PlanningSession): Promise<ChangedFile[]> {
  const first = new Map<string, Buffer | null>()
  for (const task of session.tasks)
    for (const w of await savedWrites(folder, session.id, task.id))
      if (!first.has(w.path)) first.set(w.path, w.before)
  const out: ChangedFile[] = []
  for (const [rel, before] of first) {
    const now = await readTarget(folder, rel).catch(() => null)
    if (same(before, now)) continue
    out.push({ path: rel, action: before === null ? 'created' : now === null ? 'deleted' : 'modified' })
  }
  return out.sort((a, b) => a.path.localeCompare(b.path))
}

export function toDiff(w: Write): TaskDiff {
  return {
    path: w.path,
    action: w.before === null ? 'created' : w.after === null ? 'deleted' : 'modified',
    patch: unifiedDiff(w.before?.toString('utf-8') ?? '', w.after?.toString('utf-8') ?? ''),
  }
}

/** Rimette i file com'erano. Quelli cambiati dopo il task si toccano solo con `force`. */
export async function revertWrites(folder: string, writes: Write[], force: boolean): Promise<string[]> {
  const pending: Write[] = []
  const conflicts: string[] = []
  for (const w of writes) {
    const now = await readTarget(folder, w.path)
    if (same(now, w.before)) continue
    if (!same(now, w.after)) conflicts.push(w.path)
    pending.push(w)
  }
  if (conflicts.length && !force) return conflicts
  for (const w of pending) await put(folder, w.path, w.before)
  return []
}

/** Mette da parte le copie di un tentativo precedente (non si cancellano). */
export async function dropWrites(folder: string, sessionId: string, taskId: string): Promise<void> {
  const dir = await taskDir(folder, sessionId, taskId)
  await fs.rename(dir, `${dir}.${Date.now()}-${randomUUID().slice(0, 8)}`).catch(() => {})
}
