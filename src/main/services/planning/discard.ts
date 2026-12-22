/**
 * «Scarta» e «Cancella tutto»: cancellazioni fisiche nella repo. Le chiama l'interfaccia solo dopo
 * la conferma dell'utente.
 */
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { readTarget, savedWrites, target } from './files'
import { isRunningSession } from './runs'
import { inspectFolder, requireSession, workFolder } from './session'

export interface DiscardResult {
  /** File creati dal planning e cancellati. */
  removed: string[]
  /** File creati dal planning ma modificati dopo: lasciati dove sono. */
  kept: string[]
}

const same = (a: Buffer | null, b: Buffer | null) => (a === null || b === null ? a === b : a.equals(b))

/** Cancella i file che il planning ha creato nella repo (solo quelli ancora come li ha scritti lui). */
export async function discardCreated(input: unknown, id: unknown): Promise<DiscardResult> {
  const folder = await workFolder(input)
  const session = await requireSession(folder, id)
  if (isRunningSession(session.id) || session.tasks.some((t) => t.status === 'running'))
    throw new Error('C’è un’operazione in corso: fermala prima di scartare il planning.')
  // primo passaggio: il file non c'era prima del planning? ultimo contenuto scritto dal planning
  const createdHere = new Map<string, boolean>()
  const lastWritten = new Map<string, Buffer | null>()
  for (const task of session.tasks)
    for (const w of await savedWrites(folder, session.id, task.id)) {
      if (!createdHere.has(w.path)) createdHere.set(w.path, w.before === null)
      lastWritten.set(w.path, w.after)
    }
  const removed: string[] = []
  const kept: string[] = []
  for (const [rel, created] of createdHere) {
    const expected = lastWritten.get(rel) ?? null
    if (!created || expected === null) continue
    const now = await readTarget(folder, rel).catch(() => null)
    if (now === null) continue
    if (!same(now, expected)) {
      kept.push(rel)
      continue
    }
    await fs.unlink((await target(folder, rel)).full)
    removed.push(rel)
  }
  return { removed, kept }
}

/** Cancella per sempre la cartella `.devhub` della cartella di lavoro (tutti i planning e l'archivio). */
export async function wipeDevhub(input: unknown): Promise<void> {
  const folder = await workFolder(input)
  const { sessions } = await inspectFolder(folder)
  if (sessions.some((s) => isRunningSession(s.id) || s.tasks.some((t) => t.status === 'running')))
    throw new Error('C’è un’operazione in corso: fermala prima di cancellare.')
  const dir = path.join(folder, '.devhub')
  const stat = await fs.lstat(dir).catch(() => null)
  if (!stat) return
  if (stat.isSymbolicLink() || !stat.isDirectory())
    throw new Error('«.devhub» non è una cartella normale: non la tocco.')
  await fs.rm(dir, { recursive: true })
}
