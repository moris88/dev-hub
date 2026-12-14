import { promises as fs } from 'node:fs'
import path from 'node:path'
import { strFromU8, unzipSync, zipSync } from 'fflate'

/** Solo questi file fanno parte dei dati dell'app: tutto il resto dello ZIP viene ignorato. */
const ROOT_FILES = ['settings', 'projects', 'sprints', 'tasks', 'estimates', 'chat', 'browser-history'].map(
  (n) => `${n}.json`,
)
const NESTED = [
  { dir: 'notes', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'documents', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'docfolders', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'emails', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'alarms', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'browsersites', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'browserbookmarks', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'gitrepos', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'snippets', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'prompts', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'mailaccounts', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'mailmessages', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'contacts', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'meetingprojects', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'analyses', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'retroreports', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'jobdiagnoses', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'diagrams', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'requests', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'apicollections', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'apienvs', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'apiresponses', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'apimocks', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'sqlconn', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'sqlcsv', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'sqlqueries', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'chats', pattern: /^[a-zA-Z0-9-]{1,64}\.json$/ },
  { dir: 'calendar', pattern: /^\d{4}-\d{2}-\d{2}\.json$/ },
]
const MAX_TOTAL_BYTES = 1024 * 1024 * 1024
const ATTACHMENT_FILE = /^[\p{L}\p{N}][\p{L}\p{N}._ ()-]{0,250}$/u
const ATTACHMENT_DIR = /^[a-zA-Z0-9-]{1,64}$/

/** Nome relativo (con "/") se è un file dati ammesso, altrimenti null. */
export function allowedEntry(name: string): string | null {
  const clean = name.replace(/\\/g, '/')
  if (ROOT_FILES.includes(clean)) return clean
  const parts = clean.split('/')
  if (parts[0] === 'attachments') {
    const [, taskId, file, ...tail] = parts
    return tail.length === 0 && taskId && file && ATTACHMENT_DIR.test(taskId) && ATTACHMENT_FILE.test(file)
      ? clean
      : null
  }
  const [dir, file, ...rest] = parts
  if (rest.length > 0 || !dir || !file) return null
  return NESTED.some((n) => n.dir === dir && n.pattern.test(file)) ? clean : null
}

async function listAttachmentFiles(dir: string): Promise<string[]> {
  const found: string[] = []
  try {
    for (const taskId of await fs.readdir(path.join(dir, 'attachments'))) {
      if (!ATTACHMENT_DIR.test(taskId)) continue
      for (const file of await fs.readdir(path.join(dir, 'attachments', taskId))) {
        if (ATTACHMENT_FILE.test(file)) found.push(`attachments/${taskId}/${file}`)
      }
    }
  } catch {}
  return found
}

async function listDataFiles(dir: string): Promise<string[]> {
  const found: string[] = []
  for (const f of ROOT_FILES) {
    try {
      await fs.access(path.join(dir, f))
      found.push(f)
    } catch {}
  }
  for (const n of NESTED) {
    try {
      for (const file of await fs.readdir(path.join(dir, n.dir))) {
        if (n.pattern.test(file)) found.push(`${n.dir}/${file}`)
      }
    } catch {}
  }
  return found
}

/** ZIP con tutti i JSON della cartella dati (senza backups/ e file corrotti). */
export async function createBackupZip(dir: string): Promise<{ data: Uint8Array; files: number }> {
  const files = [...(await listDataFiles(dir)), ...(await listAttachmentFiles(dir))]
  const entries: Record<string, [Uint8Array, { level: 0 | 6 }]> = {}
  for (const f of files) {
    const bytes = new Uint8Array(await fs.readFile(path.join(dir, f)))
    // Gli allegati (immagini, PDF, zip…) sono già compressi: si archiviano senza ricomprimere.
    entries[f] = [bytes, { level: f.startsWith('attachments/') ? 0 : 6 }]
  }
  return { data: zipSync(entries), files: files.length }
}

/**
 * Sostituisce i dati della cartella con quelli dello ZIP. Prima copia i dati attuali in
 * backups/prima-import-<data>/ e valida ogni JSON: se qualcosa non va non tocca nulla.
 */
export async function restoreBackupZip(dir: string, zip: Uint8Array): Promise<{ files: number }> {
  let total = 0
  let raw: Record<string, Uint8Array>
  try {
    raw = unzipSync(zip, {
      filter: (f) => {
        total += f.originalSize
        if (total > MAX_TOTAL_BYTES) throw new Error('Archivio troppo grande.')
        return allowedEntry(f.name) !== null
      },
    })
  } catch (error) {
    throw new Error(
      error instanceof Error && error.message.startsWith('Archivio')
        ? error.message
        : 'Il file non è uno ZIP valido.',
    )
  }

  const entries = new Map<string, string>()
  const files = new Map<string, Uint8Array>()
  for (const [name, bytes] of Object.entries(raw)) {
    const rel = allowedEntry(name)
    if (!rel) continue
    if (rel.startsWith('attachments/')) {
      files.set(rel, bytes)
      continue
    }
    const text = strFromU8(bytes)
    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch {
      throw new Error(`Il file ${rel} nello ZIP non è un JSON valido.`)
    }
    if (typeof parsed !== 'object' || parsed === null)
      throw new Error(`Il file ${rel} ha un formato non valido.`)
    entries.set(rel, text)
  }
  if (entries.size === 0) throw new Error('Lo ZIP non contiene dati di Dev Hub.')

  // Copia di sicurezza dei dati attuali.
  const existing = await listDataFiles(dir)
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const safe = path.join(dir, 'backups', `prima-import-${stamp}`)
  for (const f of existing) {
    await fs.mkdir(path.dirname(path.join(safe, f)), { recursive: true })
    await fs.copyFile(path.join(dir, f), path.join(safe, f))
  }
  // Gli allegati attuali si spostano (non si copiano) nella cartella di sicurezza.
  try {
    await fs.mkdir(safe, { recursive: true })
    await fs.rename(path.join(dir, 'attachments'), path.join(safe, 'attachments'))
  } catch {}
  for (const f of existing) await fs.rm(path.join(dir, f), { force: true })

  for (const [rel, text] of entries) {
    const target = path.join(dir, rel)
    await fs.mkdir(path.dirname(target), { recursive: true })
    const tmp = `${target}.${process.pid}.tmp`
    await fs.writeFile(tmp, text, 'utf-8')
    await fs.rename(tmp, target)
  }
  for (const [rel, bytes] of files) {
    const target = path.join(dir, rel)
    await fs.mkdir(path.dirname(target), { recursive: true })
    await fs.writeFile(target, bytes)
  }
  return { files: entries.size + files.size }
}

export const backupFileName = (): string => `dev-hub-backup-${new Date().toISOString().slice(0, 10)}.zip`
