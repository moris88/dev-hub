import { createReadStream, promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createInterface } from 'node:readline'
import {
  type ClaudeMemoryFile,
  type ClaudeProjectInfo,
  type ClaudeSessionInfo,
  type ClaudeSessionView,
  MAX_MEMORY_BYTES,
  MAX_SESSION_BYTES,
  PROJECT_ID,
  SESSION_ID,
  sessionMessages,
  summarizeSession,
} from '@shared/claude-history'

// Si legge soltanto, tranne `claudeDeleteSession` che elimina per sempre una sessione su richiesta.

const HEAD_BYTES = 256 * 1024
const MAX_PROJECTS = 300
const MAX_SESSIONS = 500
const MAX_MEMORIES = 200

async function projectsDir(): Promise<string> {
  return path.join(await fs.realpath(os.homedir()), '.claude', 'projects')
}

/** Cartella del progetto: nome validato, niente link simbolici. */
async function projectDir(id: unknown): Promise<string> {
  if (typeof id !== 'string' || !PROJECT_ID.test(id) || id === '.' || id === '..')
    throw new Error('Progetto non valido.')
  const dir = path.join(await projectsDir(), id)
  const st = await fs.lstat(dir).catch(() => null)
  if (!st?.isDirectory()) throw new Error('Progetto non trovato.')
  return dir
}

/** File normale (non link) dentro la cartella; null altrimenti. */
async function plainFile(
  dir: string,
  name: string,
): Promise<{ file: string; size: number; mtime: Date } | null> {
  const file = path.join(dir, name)
  const st = await fs.lstat(file).catch(() => null)
  return st?.isFile() ? { file, size: st.size, mtime: st.mtime } : null
}

/** Righe complete dei primi `bytes` byte del file. */
async function readLines(file: string, bytes: number): Promise<{ lines: string[]; truncated: boolean }> {
  const lines: string[] = []
  let read = 0
  let truncated = false
  const stream = createReadStream(file, { encoding: 'utf8', end: bytes - 1 })
  const rl = createInterface({
    input: stream,
    crlfDelay: Number.POSITIVE_INFINITY,
  })
  for await (const line of rl) {
    read += Buffer.byteLength(line) + 1
    if (read > bytes) {
      truncated = true
      break
    }
    if (line.trim()) lines.push(line)
  }
  rl.close()
  stream.destroy()
  return { lines, truncated }
}

const sessionFiles = async (dir: string) =>
  (await fs.readdir(dir).catch(() => [] as string[])).filter(
    (n) => n.endsWith('.jsonl') && SESSION_ID.test(n.slice(0, -6)),
  )

const memoryFiles = async (dir: string) =>
  (await fs.readdir(path.join(dir, 'memory')).catch(() => [] as string[])).filter((n) => n.endsWith('.md'))

export async function claudeProjects(): Promise<ClaudeProjectInfo[]> {
  const root = await projectsDir()
  const names = (await fs.readdir(root).catch(() => [] as string[])).filter((n) => PROJECT_ID.test(n))
  const out: ClaudeProjectInfo[] = []
  for (const id of names.slice(0, MAX_PROJECTS)) {
    const dir = path.join(root, id)
    const st = await fs.lstat(dir).catch(() => null)
    if (!st?.isDirectory()) continue
    const sessions = await sessionFiles(dir)
    const memories = await memoryFiles(dir)
    let updated = st.mtime
    let newest: { name: string; mtime: Date } | null = null
    for (const n of sessions) {
      const f = await plainFile(dir, n)
      if (f && (!newest || f.mtime > newest.mtime)) newest = { name: n, mtime: f.mtime }
    }
    if (newest && newest.mtime > updated) updated = newest.mtime
    let cwd = ''
    if (newest) {
      const { lines } = await readLines(path.join(dir, newest.name), 64 * 1024).catch(() => ({ lines: [] }))
      cwd = summarizeSession(newest.name, lines, {
        size: 0,
        updatedAt: '',
      }).cwd
    }
    out.push({
      id,
      cwd,
      sessions: sessions.length,
      memories: memories.length,
      updatedAt: updated.toISOString(),
    })
  }
  return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function claudeMemory(id: unknown): Promise<ClaudeMemoryFile[]> {
  const dir = path.join(await projectDir(id), 'memory')
  const out: ClaudeMemoryFile[] = []
  for (const name of (await memoryFiles(path.dirname(dir))).slice(0, MAX_MEMORIES)) {
    const f = await plainFile(dir, name)
    if (!f) continue
    const content =
      f.size > MAX_MEMORY_BYTES
        ? '(file troppo grande per essere mostrato)'
        : await fs.readFile(f.file, 'utf8')
    out.push({ name, content, updatedAt: f.mtime.toISOString() })
  }
  // l'indice per primo, poi in ordine di nome
  return out.sort((a, b) =>
    a.name === 'MEMORY.md' ? -1 : b.name === 'MEMORY.md' ? 1 : a.name.localeCompare(b.name),
  )
}

export async function claudeSessions(id: unknown): Promise<ClaudeSessionInfo[]> {
  const dir = await projectDir(id)
  const out: ClaudeSessionInfo[] = []
  for (const name of await sessionFiles(dir)) {
    const f = await plainFile(dir, name)
    if (!f) continue
    const { lines } = await readLines(f.file, HEAD_BYTES).catch(() => ({
      lines: [] as string[],
    }))
    const { cwd: _cwd, ...info } = summarizeSession(name.slice(0, -6), lines, {
      size: f.size,
      updatedAt: f.mtime.toISOString(),
    })
    out.push(info)
  }
  return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, MAX_SESSIONS)
}

export async function claudeSession(id: unknown, sessionId: unknown): Promise<ClaudeSessionView> {
  const dir = await projectDir(id)
  if (typeof sessionId !== 'string' || !SESSION_ID.test(sessionId)) throw new Error('Sessione non valida.')
  const f = await plainFile(dir, `${sessionId}.jsonl`)
  if (!f) throw new Error('Sessione non trovata.')
  const { lines, truncated: cut } = await readLines(f.file, MAX_SESSION_BYTES)
  const { cwd: _cwd, ...info } = summarizeSession(sessionId, lines, {
    size: f.size,
    updatedAt: f.mtime.toISOString(),
  })
  const { messages, truncated } = sessionMessages(lines)
  return { info, messages, truncated: cut || truncated }
}

/** Elimina per sempre la sessione: il file .jsonl e la cartella di supporto con lo stesso id (mai link). */
export async function claudeDeleteSession(id: unknown, sessionId: unknown): Promise<void> {
  const dir = await projectDir(id)
  if (typeof sessionId !== 'string' || !SESSION_ID.test(sessionId)) throw new Error('Sessione non valida.')
  const f = await plainFile(dir, `${sessionId}.jsonl`)
  if (!f) throw new Error('Sessione non trovata.')
  await fs.rm(f.file)
  const extra = path.join(dir, sessionId)
  const st = await fs.lstat(extra).catch(() => null)
  if (st?.isDirectory()) await fs.rm(extra, { recursive: true, force: true })
}
