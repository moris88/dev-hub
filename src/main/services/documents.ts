import { promises as fs } from 'node:fs'
import path from 'node:path'
import { MAX_DOC_BYTES, uniqueFileNames } from '@shared/documents'
import type { DocumentsExportResult, ImportedFile } from '@shared/ipc'
import type { Doc } from '@shared/types'

/**
 * Scrive i documenti come file .md in una sottocartella nuova di `parent`
 * (`documenti-AAAA-MM-GG`, con suffisso se esiste già): non sovrascrive mai nulla.
 * Il file contiene solo il Markdown del documento; il titolo è il nome del file.
 */
export async function exportDocuments(
  parent: string,
  docs: Doc[],
  date = new Date(),
): Promise<DocumentsExportResult> {
  const live = docs.filter((d) => !d.deletedAt)
  const stamp = date.toISOString().slice(0, 10)
  let folder = path.join(parent, `documenti-${stamp}`)
  for (let n = 2; await exists(folder); n++) folder = path.join(parent, `documenti-${stamp} (${n})`)
  await fs.mkdir(folder, { recursive: true })
  const names = uniqueFileNames(
    live.map((d) => d.title || d.content.split('\n')[0]?.replace(/^#+\s*/, '') || ''),
  )
  await Promise.all(
    live.map((d, i) => fs.writeFile(path.join(folder, names[i] as string), d.content, 'utf-8')),
  )
  return { folder, count: live.length }
}

async function exists(p: string): Promise<boolean> {
  try {
    await fs.access(p)
    return true
  } catch {
    return false
  }
}

/** Legge i file scelti dall'utente, scartando quelli troppo grandi o non testuali. */
export async function readMarkdownFiles(paths: string[]): Promise<ImportedFile[]> {
  const out: ImportedFile[] = []
  for (const file of paths) {
    const stat = await fs.stat(file)
    if (!stat.isFile() || stat.size > MAX_DOC_BYTES) continue
    const content = await fs.readFile(file, 'utf-8')
    if (content.includes('\u0000')) continue // binario
    out.push({ name: path.basename(file), content })
  }
  return out
}
