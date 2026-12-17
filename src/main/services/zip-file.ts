import { createWriteStream, promises as fs, openAsBlob } from 'node:fs'
import path from 'node:path'
import { Writable } from 'node:stream'
import { finished } from 'node:stream/promises'
import { isSafeZipPath } from '@shared/archive'
import { BlobReader, ZipReader, ZipWriter } from '@zip.js/zip.js'

/** Unica libreria ZIP del progetto: scrive backup cifrati con AES-256 ed estrae sia quelli sia gli archivi normali. */

export interface ZipSource {
  /** Nome della voce nello ZIP (percorso relativo, con `/`). */
  name: string
  /** Percorso reale del file da includere. */
  path: string
  size: number
}

const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

/** Scrive uno ZIP con tutte le voci cifrate con la stessa password (AES-256). Lo ZIP va cancellato dal chiamante se fallisce. */
export async function writeEncryptedZip(
  outputPath: string,
  sources: ZipSource[],
  password: string,
  onProgress: (processedBytes: number, totalBytes: number) => void,
): Promise<void> {
  const totalBytes = sources.reduce((n, s) => n + s.size, 0)
  const out = createWriteStream(outputPath)
  const writer = new ZipWriter(Writable.toWeb(out))
  let doneBytes = 0
  try {
    for (const source of sources) {
      const blob = await openAsBlob(source.path)
      await writer.add(source.name, new BlobReader(blob), {
        password,
        encryptionStrength: 3,
        level: 9,
        onprogress: (progress) => onProgress(doneBytes + progress, totalBytes),
      })
      doneBytes += source.size
      onProgress(doneBytes, totalBytes)
    }
    await writer.close()
    await finished(out)
  } catch (err) {
    out.destroy()
    throw err
  }
}

export interface ExtractOptions {
  /** Password per le voci cifrate; senza password le voci cifrate producono un errore. */
  password?: string
  onProgress?: (processedBytes: number, totalBytes: number) => void
}

/**
 * Estrae lo ZIP in `destDir` (creata se manca). Controlla tutti i percorsi prima di scrivere
 * qualunque file, così un archivio con percorsi pericolosi non lascia nulla sul disco.
 * Restituisce il numero di file scritti.
 */
export async function extractZip(
  zipPath: string,
  destDir: string,
  options: ExtractOptions = {},
): Promise<number> {
  const reader = new ZipReader(new BlobReader(await openAsBlob(zipPath)))
  try {
    const entries = await reader.getEntries()
    for (const entry of entries)
      if (!isSafeZipPath(entry.filename))
        throw new Error(`Percorso non sicuro nell'archivio: ${entry.filename}`)
    const files = entries.filter((e) => !e.directory)
    const total = files.reduce((n, e) => n + e.uncompressedSize, 0)
    await fs.mkdir(destDir, { recursive: true })
    let processed = 0
    for (const entry of entries) {
      const target = path.join(destDir, entry.filename)
      if (entry.directory) {
        await fs.mkdir(target, { recursive: true })
        continue
      }
      await fs.mkdir(path.dirname(target), { recursive: true })
      const base = processed
      const out = createWriteStream(target)
      await entry.getData(Writable.toWeb(out), {
        password: options.password,
        onprogress: (progress) => options.onProgress?.(base + progress, total),
      })
      await finished(out)
      processed += entry.uncompressedSize
      options.onProgress?.(processed, total)
      await tick() // lascia respirare il processo principale tra un file e l'altro
    }
    return files.length
  } finally {
    await reader.close()
  }
}
