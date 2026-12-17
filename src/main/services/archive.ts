import { randomInt } from 'node:crypto'
import { promises as fs } from 'node:fs'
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
import { glob, escape as globEscape } from 'glob'
import { extractZip, writeEncryptedZip, type ZipSource } from './zip-file'

/** Gli zip vengono sempre esclusi per non includere backup precedenti. */
const ALWAYS_IGNORE = ['**/*.zip']

const CHARSET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()_+~`|}{[]:;?><,./-='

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
        return {
          name,
          isDirectory: (await fs.stat(path.join(dir, name))).isDirectory(),
        }
      } catch {
        return null // collegamenti rotti o file spariti nel frattempo
      }
    }),
  )
  return entries
    .filter((e): e is FolderEntry => e !== null)
    .sort((a, b) => (a.isDirectory === b.isDirectory ? a.name.localeCompare(b.name) : a.isDirectory ? -1 : 1))
}

/** Crea uno ZIP cifrato (AES-256) con password casuale generata sul momento (restituita una sola volta). */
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

  const sources: ZipSource[] = await Promise.all(
    unique.map(async (name) => {
      const sourcePath = path.join(req.sourceDir, name)
      return { name, path: sourcePath, size: (await fs.stat(sourcePath)).size }
    }),
  )
  const password = generateArchivePassword()
  try {
    await writeEncryptedZip(req.outputPath, sources, password, (processedBytes, totalBytes) =>
      onProgress({ processedBytes, totalBytes }),
    )
  } catch (e) {
    await fs.rm(req.outputPath, { force: true })
    throw e
  }
  return {
    outputPath: req.outputPath,
    password,
    sizeBytes: (await fs.stat(req.outputPath)).size,
    fileCount: unique.length,
  }
}

/** Estrae lo ZIP in una cartella nuova `extracted_<nome>_<timestamp>`: non sovrascrive mai nulla. */
export async function extract(
  req: ExtractRequest,
  onProgress: (info: ArchiveProgress) => void = () => undefined,
): Promise<ExtractResult> {
  if (!req.password) throw new Error('Inserisci la password.')
  const base = path.basename(req.zipPath, path.extname(req.zipPath))
  const extractPath = path.join(req.destinationDir, `extracted_${base}_${Date.now()}`)
  try {
    const fileCount = await extractZip(req.zipPath, extractPath, {
      password: req.password,
      onProgress: (processedBytes, totalBytes) => onProgress({ processedBytes, totalBytes }),
    })
    return { extractedTo: extractPath, fileCount }
  } catch (err) {
    await fs.rm(extractPath, { recursive: true, force: true })
    const message = err instanceof Error ? err.message : String(err)
    throw new Error(`Estrazione fallita (password errata?): ${message}`)
  }
}
