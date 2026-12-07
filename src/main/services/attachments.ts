import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { StoredFile } from '@shared/stored-files'
import { type Attachment, MAX_ATTACHMENT_BYTES } from '@shared/types'
import { getStorage } from './app-config'
import { ID_PATTERN } from './storage'

const MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  avif: 'image/avif',
  svg: 'image/svg+xml',
  pdf: 'application/pdf',
  txt: 'text/plain',
  md: 'text/markdown',
  json: 'application/json',
  csv: 'text/csv',
  zip: 'application/zip',
}

export const mimeFromName = (name: string): string =>
  MIME_BY_EXT[name.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream'

/** Nome file sicuro per Windows: niente percorsi né caratteri riservati. */
export function safeFileName(name: string): string {
  const base = path.basename(name.replace(/\\/g, '/'))
  const cleaned = base
    .replace(/[^\p{L}\p{N}._ ()-]/gu, '_')
    .replace(/^[. ]+/, '')
    .slice(-120)
  return cleaned || 'file'
}

function taskDir(taskId: string): string {
  if (!ID_PATTERN.test(taskId)) throw new Error('Task non valido.')
  return path.join(getStorage().dir, 'attachments', taskId)
}

async function fileOf(taskId: string, attId: string): Promise<string> {
  if (!ID_PATTERN.test(attId)) throw new Error('Allegato non valido.')
  const dir = taskDir(taskId)
  const found = (await fs.readdir(dir).catch(() => [] as string[])).find((f) => f.startsWith(`${attId}-`))
  if (!found) throw new Error('File dell’allegato non trovato nella cartella dati.')
  return path.join(dir, found)
}

export async function addAttachment(taskId: string, name: string, data: Uint8Array): Promise<Attachment> {
  if (data.byteLength > MAX_ATTACHMENT_BYTES)
    throw new Error(`«${name}» supera il limite di ${MAX_ATTACHMENT_BYTES / 1024 / 1024} MB.`)
  const dir = taskDir(taskId)
  await fs.mkdir(dir, { recursive: true })
  const id = randomUUID()
  const clean = safeFileName(name)
  await fs.writeFile(path.join(dir, `${id}-${clean}`), data)
  return {
    id,
    name: clean,
    mime: mimeFromName(clean),
    size: data.byteLength,
    addedAt: new Date().toISOString(),
  }
}

export async function addFromPaths(taskId: string, files: string[]): Promise<Attachment[]> {
  const out: Attachment[] = []
  for (const file of files) {
    const stat = await fs.stat(file)
    if (stat.size > MAX_ATTACHMENT_BYTES)
      throw new Error(
        `«${path.basename(file)}» supera il limite di ${MAX_ATTACHMENT_BYTES / 1024 / 1024} MB.`,
      )
    out.push(await addAttachment(taskId, path.basename(file), new Uint8Array(await fs.readFile(file))))
  }
  return out
}

export async function readAttachment(taskId: string, attId: string): Promise<Uint8Array> {
  return new Uint8Array(await fs.readFile(await fileOf(taskId, attId)))
}

export const attachmentPath = fileOf

export async function removeAttachment(taskId: string, attId: string): Promise<void> {
  await fs.rm(await fileOf(taskId, attId), { force: true }).catch(() => undefined)
  const dir = taskDir(taskId)
  if (!(await fs.readdir(dir).catch(() => ['x'])).length) await fs.rm(dir, { recursive: true, force: true })
}

export async function removeTaskAttachments(taskId: string): Promise<void> {
  await fs.rm(taskDir(taskId), { recursive: true, force: true })
}

const STORED_NAME = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})-(.+)$/i

/** Tutti i file in `attachments/`, con la loro dimensione. Link e nomi non riconosciuti si ignorano. */
export async function listAllAttachments(): Promise<StoredFile[]> {
  const root = path.join(getStorage().dir, 'attachments')
  const folders = await fs.readdir(root, { withFileTypes: true }).catch(() => [])
  const out: StoredFile[] = []
  for (const folder of folders) {
    if (!folder.isDirectory() || !ID_PATTERN.test(folder.name)) continue
    const dir = path.join(root, folder.name)
    for (const entry of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
      const match = entry.isFile() ? STORED_NAME.exec(entry.name) : null
      if (!match) continue
      const stat = await fs.stat(path.join(dir, entry.name)).catch(() => null)
      if (!stat) continue
      const [, id = '', name = ''] = match
      out.push({
        ownerId: folder.name,
        id,
        name,
        mime: mimeFromName(name),
        size: stat.size,
        addedAt: stat.mtime.toISOString(),
      })
    }
  }
  return out.sort((a, b) => b.addedAt.localeCompare(a.addedAt))
}

/** Copia alcuni allegati sotto un altro elemento; quelli il cui file manca si saltano. */
export async function copyAttachments(from: string, to: string, ids: unknown): Promise<Attachment[]> {
  const out: Attachment[] = []
  for (const id of Array.isArray(ids) ? ids.slice(0, 200) : []) {
    const file = await fileOf(from, String(id)).catch(() => null)
    if (!file) continue
    const name = path.basename(file).slice(String(id).length + 1)
    out.push(await addAttachment(to, name, new Uint8Array(await fs.readFile(file))))
  }
  return out
}
