import { promises as fs } from 'node:fs'
import path from 'node:path'
import { isScriptName, listScripts, type PackageScript, parsePackageJson } from '@shared/git-packages'
import {
  IDE_HIDDEN,
  IDE_MAX_BYTES,
  IDE_MAX_ENTRIES,
  type IdeEntry,
  ideEntryName,
  looksBinary,
  safeIdePath,
  sortEntries,
} from '@shared/ide'
import {
  buildMatcher,
  type FileMatches,
  findMatches,
  IDE_SEARCH_MAX_FILES,
  IDE_SEARCH_MAX_MATCHES,
  IDE_SEARCH_SKIP,
  parseSearchOptions,
  replaceAll,
} from '@shared/ide-search'
import { checkFolder } from './claude-terminal'
import { detect, refuseShadow } from './git-packages'

/** Risolve un percorso dentro la radice: niente link simbolici, niente uscite dalla cartella. */
export async function resolveInside(rootInput: unknown, relInput: unknown) {
  const root = await fs.realpath(await checkFolder(rootInput))
  const rel = safeIdePath(relInput)
  const full = path.join(root, rel)
  const back = path.relative(root, full)
  if (back.startsWith('..') || path.isAbsolute(back)) throw new Error('Percorso fuori dalla cartella.')
  const stat = await fs.lstat(full).catch(() => null)
  if (stat?.isSymbolicLink()) throw new Error('I link simbolici non si aprono.')
  return { root, rel, full, stat }
}

/** Contenuto di una cartella (un livello: l'albero si carica aprendo i rami). */
export async function ideList(root: unknown, rel: unknown): Promise<IdeEntry[]> {
  const { rel: base, full, stat } = await resolveInside(root, rel)
  if (!stat?.isDirectory()) throw new Error('La cartella non esiste.')
  const items = await fs.readdir(full, { withFileTypes: true })
  const list = items
    .filter((d) => !IDE_HIDDEN.has(d.name) && (d.isDirectory() || d.isFile()))
    .slice(0, IDE_MAX_ENTRIES)
    .map((d) => ({
      name: d.name,
      path: base ? `${base}/${d.name}` : d.name,
      dir: d.isDirectory(),
    }))
  return sortEntries(list)
}

/** Legge un file di testo (max 1 MB, niente binari). */
export async function ideRead(root: unknown, rel: unknown): Promise<string> {
  const { full, stat } = await resolveInside(root, rel)
  if (!stat?.isFile()) throw new Error('Il file non esiste.')
  if (stat.size > IDE_MAX_BYTES) throw new Error('Il file è troppo grande per l’editor (max 1 MB).')
  const bytes = await fs.readFile(full)
  if (looksBinary(bytes)) throw new Error('È un file binario: non si apre nell’editor.')
  return bytes.toString('utf-8')
}

/** Salva solo se il file su disco è ancora `expected`; scrittura atomica che conserva i permessi. */
export async function ideSave(
  root: unknown,
  rel: unknown,
  content: unknown,
  expected: unknown,
): Promise<void> {
  if (typeof content !== 'string' || typeof expected !== 'string') throw new Error('Contenuto non valido.')
  if (Buffer.byteLength(content) > IDE_MAX_BYTES) throw new Error('Il contenuto è troppo grande.')
  const { full, stat } = await resolveInside(root, rel)
  if (!stat?.isFile()) throw new Error('Il file non esiste più.')
  if ((await fs.readFile(full, 'utf-8')) !== expected)
    throw new Error('Il file è cambiato su disco: ricaricalo prima di salvare.')
  const tmp = `${full}.devhub-tmp`
  try {
    await fs.writeFile(tmp, content, {
      encoding: 'utf-8',
      flag: 'wx',
      mode: stat.mode,
    })
    await fs.rename(tmp, full)
  } catch (e) {
    await fs.rm(tmp, { force: true })
    throw e
  }
}

/** Crea un file vuoto o una cartella dentro `parentRel` («' '» = radice); non sovrascrive nulla. Ritorna il percorso relativo creato. */
export async function ideCreate(
  root: unknown,
  parentRel: unknown,
  name: unknown,
  kind: unknown,
): Promise<string> {
  if (kind !== 'file' && kind !== 'dir') throw new Error('Tipo non valido.')
  const entry = ideEntryName(name)
  const parent = await resolveInside(root, parentRel)
  if (!parent.stat?.isDirectory()) throw new Error('La cartella di destinazione non esiste più.')
  const rel = parent.rel ? `${parent.rel}/${entry}` : entry
  const target = await resolveInside(root, rel)
  if (target.stat) throw new Error(`«${entry}» esiste già in questa cartella.`)
  if (kind === 'dir') await fs.mkdir(target.full)
  else await fs.writeFile(target.full, '', { encoding: 'utf-8', flag: 'wx' })
  return rel
}

/** package.json della radice letto senza seguire link; `null` se manca o non è valido. */
async function rootPackage(root: unknown): Promise<{ dir: string; pkg: Record<string, unknown> } | null> {
  const { root: dir, full, stat } = await resolveInside(root, 'package.json')
  if (!stat?.isFile() || stat.size > IDE_MAX_BYTES) return null
  try {
    return { dir, pkg: parsePackageJson(await fs.readFile(full, 'utf-8')) }
  } catch {
    return null
  }
}

const declared = (pkg: Record<string, unknown>) =>
  typeof pkg.packageManager === 'string' ? pkg.packageManager : ''

/** Script del package.json nella radice della cartella aperta, con il gestore rilevato dal lockfile. */
export async function ideScripts(root: unknown): Promise<{ pm: string; scripts: PackageScript[] }> {
  const found = await rootPackage(root)
  if (!found) return { pm: '', scripts: [] }
  const { pm } = await detect(found.dir, declared(found.pkg))
  return { pm, scripts: listScripts(found.pkg) }
}

/** Comando per il terminale: lo script deve esistere nel package.json salvato e avere un nome sicuro. */
export async function ideScriptCommand(
  root: unknown,
  rawName: unknown,
): Promise<{ cwd: string; parts: string[] }> {
  const name = typeof rawName === 'string' ? rawName : ''
  const found = await rootPackage(root)
  if (!found) throw new Error('Nella cartella non c’è un package.json valido.')
  if (!listScripts(found.pkg).some((s) => s.name === name))
    throw new Error('Questo script non è più nel package.json: ricarica l’elenco.')
  if (!isScriptName(name))
    throw new Error('Il nome dello script contiene caratteri che non posso passare al terminale.')
  const { pm } = await detect(found.dir, declared(found.pkg))
  await refuseShadow(found.dir, pm)
  return { cwd: found.dir, parts: [pm, 'run', name] }
}

/** Tutti i file di testo della cartella, saltando cartelle pesanti, link e binari. */
async function* textFiles(root: string): AsyncGenerator<{ rel: string; text: string }> {
  const stack = ['']
  let seen = 0
  while (stack.length) {
    const dir = stack.pop() as string
    const items = await fs.readdir(path.join(root, dir), { withFileTypes: true }).catch(() => [])
    for (const d of items) {
      const rel = dir ? `${dir}/${d.name}` : d.name
      if (d.isDirectory()) {
        if (!IDE_SEARCH_SKIP.has(d.name)) stack.push(rel)
        continue
      }
      if (!d.isFile() || ++seen > IDE_SEARCH_MAX_FILES) continue
      const full = path.join(root, rel)
      const stat = await fs.stat(full).catch(() => null)
      if (!stat || stat.size > IDE_MAX_BYTES) continue
      const bytes = await fs.readFile(full).catch(() => null)
      if (bytes && !looksBinary(bytes)) yield { rel, text: bytes.toString('utf-8') }
    }
  }
}

/** Cerca in tutta la cartella; si ferma a IDE_SEARCH_MAX_MATCHES corrispondenze. */
export async function ideSearch(
  rootInput: unknown,
  query: unknown,
  rawOpts: unknown,
): Promise<{ files: FileMatches[]; truncated: boolean }> {
  const { root } = await resolveInside(rootInput, '')
  const re = buildMatcher(typeof query === 'string' ? query : '', parseSearchOptions(rawOpts))
  if (!re) return { files: [], truncated: false }
  const files: FileMatches[] = []
  let total = 0
  for await (const { rel, text } of textFiles(root)) {
    const matches = findMatches(text, re, IDE_SEARCH_MAX_MATCHES - total)
    if (!matches.length) continue
    files.push({ path: rel, matches })
    total += matches.length
    if (total >= IDE_SEARCH_MAX_MATCHES) return { files, truncated: true }
  }
  return { files, truncated: false }
}

/** Sostituisce nei file indicati (scelti dai risultati); ogni file passa dal salvataggio atomico. */
export async function ideReplace(
  rootInput: unknown,
  query: unknown,
  replacement: unknown,
  rawOpts: unknown,
  paths: unknown,
): Promise<{ files: number; count: number; errors: string[] }> {
  const opts = parseSearchOptions(rawOpts)
  const re = buildMatcher(typeof query === 'string' ? query : '', opts)
  if (!re || typeof replacement !== 'string' || !Array.isArray(paths))
    throw new Error('Richiesta non valida.')
  let files = 0
  let count = 0
  const errors: string[] = []
  for (const rel of paths.slice(0, IDE_SEARCH_MAX_FILES)) {
    try {
      const before = await ideRead(rootInput, rel)
      const after = replaceAll(before, re, replacement, opts)
      if (!after.count) continue
      await ideSave(rootInput, rel, after.text, before)
      files++
      count += after.count
    } catch (e) {
      errors.push(`${String(rel)}: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  return { files, count, errors }
}
