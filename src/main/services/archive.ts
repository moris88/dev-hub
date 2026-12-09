import { randomInt } from 'node:crypto'
import { createWriteStream, promises as fs } from 'node:fs'
import path from 'node:path'
import {
  type ArchiveProgress,
  type CompressRequest,
  type CompressResult,
  customGlobs,
  type ExtractRequest,
  type ExtractResult,
  type FolderEntry,
  filterRootContent,
  ignorePatternsFor,
  isSafeEntryName,
  isSafeZipPath,
  normalizeCustomPattern,
} from '@shared/archive'
import AdmZip from 'adm-zip'
import archiver from 'archiver'
import zipEncryptable from 'archiver-zip-encryptable'
import { glob, escape as globEscape } from 'glob'

/** Gli zip vengono sempre esclusi per non includere backup precedenti. */
const ALWAYS_IGNORE = ['**/*.zip']

const CHARSET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()_+~`|}{[]:;?><,./-='

let registered = false
function registerFormat(): void {
  if (registered) return
  archiver.registerFormat('zip-encryptable', zipEncryptable as never)
  registered = true
}

/** Password casuale di 14 caratteri (lettere, numeri e simboli), con generatore crittografico. */
export function generateArchivePassword(length = 14): string {
  let out = ''
  for (let i = 0; i < length; i++) out += CHARSET[randomInt(CHARSET.length)]
  return out
}

/** Elenca il contenuto della cartella (cartelle prima), senza le voci inutili per un backup. */
export async function listFolder(dir: string): Promise<FolderEntry[]> {
  const names = filterRootContent(await fs.readdir(dir))
  const entries = await Promise.all(
    names.map(async (name) => {
      try {
        return { name, isDirectory: (await fs.stat(path.join(dir, name))).isDirectory() }
      } catch {
        return null // collegamenti rotti o file spariti nel frattempo
      }
    }),
  )
  return entries
    .filter((e): e is FolderEntry => e !== null)
    .sort((a, b) => (a.isDirectory === b.isDirectory ? a.name.localeCompare(b.name) : a.isDirectory ? -1 : 1))
}

/** Crea uno ZIP con password casuale generata sul momento (restituita una sola volta). */
export async function compress(
  req: CompressRequest,
  onProgress: (info: ArchiveProgress) => void,
): Promise<CompressResult> {
  if (!req.items.length) throw new Error('Seleziona almeno un elemento.')
  if (!req.items.every(isSafeEntryName)) throw new Error('Elemento non valido.')
  if (!(await fs.stat(req.sourceDir).catch(() => null))?.isDirectory())
    throw new Error('Cartella di origine non trovata.')
  if (!req.outputPath.toLowerCase().endsWith('.zip'))
    throw new Error('Il file di destinazione deve finire con .zip.')

  const ignore = [...ALWAYS_IGNORE, ...ignorePatternsFor(req.excludedFilters)]
  const files: string[] = []
  for (const item of req.items) {
    // Il glob del solo nome copre i file in radice, «/**/*» il contenuto delle cartelle;
    // `escape` evita che nomi come «[id]» o «(gruppo)» vengano letti come pattern.
    const found = await glob([globEscape(item), `${globEscape(item)}/**/*`], {
      cwd: req.sourceDir,
      nodir: true,
      dot: true,
      ignore,
      posix: true,
    })
    files.push(...found)
  }
  // Voci personalizzate: incluse anche se un filtro le escluderebbe (le ha chieste l'utente).
  for (const raw of req.customInclude ?? []) {
    const pattern = normalizeCustomPattern(String(raw))
    if (!pattern) throw new Error(`Voce personalizzata non valida: ${String(raw)}`)
    const found = await glob(customGlobs(pattern), {
      cwd: req.sourceDir,
      nodir: true,
      dot: true,
      ignore: ALWAYS_IGNORE,
      posix: true,
    })
    files.push(...found.filter((f) => isSafeZipPath(f)))
  }
  const unique = [...new Set(files)]
  if (!unique.length) throw new Error('Nessun file da archiviare con le opzioni scelte.')

  registerFormat()
  const password = generateArchivePassword()
  const output = createWriteStream(req.outputPath)
  const archive = archiver.create('zip-encryptable' as never, { zlib: { level: 9 }, password } as never)
  const done = new Promise<void>((resolve, reject) => {
    output.on('close', () => resolve())
    output.on('error', reject)
    archive.on('error', reject)
  })
  archive.on('progress', (p) =>
    onProgress({ processedBytes: p.fs.processedBytes, totalBytes: p.fs.totalBytes }),
  )
  archive.pipe(output)
  for (const file of unique) archive.file(path.join(req.sourceDir, file), { name: file })
  try {
    await archive.finalize()
    await done
  } catch (e) {
    output.destroy()
    await fs.rm(req.outputPath, { force: true })
    throw e
  }
  return { outputPath: req.outputPath, password, sizeBytes: archive.pointer(), fileCount: unique.length }
}

const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

/** Estrae lo ZIP in una cartella nuova `extracted_<nome>_<timestamp>`: non sovrascrive mai nulla. */
export async function extract(
  req: ExtractRequest,
  onProgress: (info: ArchiveProgress) => void = () => undefined,
): Promise<ExtractResult> {
  if (!req.password) throw new Error('Inserisci la password.')
  const base = path.basename(req.zipPath, path.extname(req.zipPath))
  const extractPath = path.join(req.destinationDir, `extracted_${base}_${Date.now()}`)
  let count = 0
  try {
    const zip = new AdmZip(req.zipPath)
    const entries = zip.getEntries()
    for (const e of entries)
      if (!isSafeZipPath(e.entryName)) throw new Error(`Percorso non sicuro nell'archivio: ${e.entryName}`)
    const total = entries.reduce((n, e) => n + (e.isDirectory ? 0 : e.header.size), 0)
    await fs.mkdir(extractPath, { recursive: true })
    let processed = 0
    for (const e of entries) {
      const target = path.join(extractPath, e.entryName)
      if (e.isDirectory) {
        await fs.mkdir(target, { recursive: true })
        continue
      }
      const data = zip.readFile(e, req.password)
      if (!data) throw new Error('Impossibile leggere un file (password errata o archivio danneggiato).')
      await fs.mkdir(path.dirname(target), { recursive: true })
      await fs.writeFile(target, data)
      count++
      processed += data.length
      onProgress({ processedBytes: processed, totalBytes: total })
      await tick() // lascia respirare il processo principale tra un file e l'altro
    }
    return { extractedTo: extractPath, fileCount: count }
  } catch (err) {
    await fs.rm(extractPath, { recursive: true, force: true })
    const message = err instanceof Error ? err.message : String(err)
    throw new Error(`Estrazione fallita (password errata?): ${message}`)
  }
}
