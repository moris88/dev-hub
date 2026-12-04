import { promises as fs } from 'node:fs'
import path from 'node:path'
import { ENV_PRESETS, type EnvFileInfo, isEnvFileName, MAX_ENV_BYTES } from '@shared/git-env'
import {
  addIgnorePatterns,
  type IgnoreCheck,
  type IgnoreInfo,
  MAX_GITIGNORE_BYTES,
  MAX_IGNORE_LIST,
  pathPattern,
} from '@shared/git-ignore'
import { repoPath, safeRelativePath } from './git'
import { runGit, runGitOk } from './git-run'

const rootOf = async (id: string) => fs.realpath(await repoPath(id))

/** Un file di `root`: un link simbolico (o una cartella) non si legge né si scrive. */
export async function readPlainFile(root: string, name: string, max: number): Promise<string | null> {
  const file = path.join(root, name)
  const stat = await fs.lstat(file).catch(() => null)
  if (!stat) return null
  if (!stat.isFile()) throw new Error(`${name} non è un file normale (forse un link): non lo apro.`)
  if (stat.size > max) throw new Error(`${name} è troppo grande.`)
  return fs.readFile(file, 'utf-8')
}

const unix = (text: string) => text.replace(/^﻿/, '').replace(/\r\n/g, '\n')

/**
 * Scrive un file di `root`. `expected` è il testo da cui si è partiti (`null` = il file non
 * c'era): se nel frattempo è cambiato non si sovrascrive. A capo e BOM restano quelli del file.
 */
export async function writePlainFile(
  root: string,
  name: string,
  content: unknown,
  expected: unknown,
  max: number,
): Promise<void> {
  if (typeof content !== 'string' || (expected !== null && typeof expected !== 'string'))
    throw new Error('Contenuto non valido.')
  if (Buffer.byteLength(content) > max) throw new Error('Il contenuto è troppo grande.')
  const current = await readPlainFile(root, name, max)
  if ((current === null ? null : unix(current)) !== (expected === null ? null : unix(expected as string)))
    throw new Error(`${name} è cambiato su disco: ricaricalo prima di salvare.`)
  let text = unix(content)
  if (current?.includes('\r\n')) text = text.replace(/\n/g, '\r\n')
  if (current?.startsWith('﻿')) text = `﻿${text}`
  const file = path.join(root, name)
  const tmp = `${file}.devhub-tmp`
  const mode = current === null ? undefined : (await fs.stat(file)).mode
  try {
    await fs.writeFile(tmp, text, { encoding: 'utf-8', flag: 'wx', mode })
    await fs.rename(tmp, file)
  } catch (e) {
    await fs.rm(tmp, { force: true })
    throw e
  }
}

const zList = (stdout: string) => stdout.split('\0').filter(Boolean)

/** Vero se una regola copre il percorso, anche quando il file è già tracciato o non esiste. */
export async function ignoreCheck(id: string, rawPath: unknown): Promise<IgnoreCheck> {
  return checkIgnore(await rootOf(id), safeRelativePath(rawPath))
}

async function checkIgnore(root: string, rel: string): Promise<IgnoreCheck> {
  if (rel.startsWith(':')) throw new Error('Percorso non valido.')
  const r = await runGit(root, ['check-ignore', '-v', '--no-index', '--', rel], {
    literalPathspecs: false,
  })
  if (r.code === 1) return { ignored: false, source: '', line: 0, pattern: '' }
  if (r.code !== 0) throw new Error(r.stderr.trim() || 'Controllo non riuscito.')
  // «sorgente:riga:regola<TAB>percorso»; la sorgente può avere la lettera di unità di Windows
  const [, source = '', line = '', pattern = ''] = /^(.*?):(\d+):([^\t]*)\t/.exec(r.stdout) ?? []
  return { ignored: !pattern.startsWith('!'), source, line: Number(line) || 0, pattern }
}

// ───────── File .env ─────────

function envName(raw: unknown): string {
  if (!isEnvFileName(raw)) throw new Error('Il nome deve essere «.env» o «.env.qualcosa».')
  return raw
}

/** I file .env della radice, più quelli consueti ancora da creare. */
export async function envList(id: string): Promise<EnvFileInfo[]> {
  const root = await rootOf(id)
  const entries = await fs.readdir(root, { withFileTypes: true })
  const present = new Set(entries.filter((e) => e.isFile() && isEnvFileName(e.name)).map((e) => e.name))
  const names = [...ENV_PRESETS, ...[...present].filter((n) => !ENV_PRESETS.includes(n)).sort()]
  const tracked = new Set(zList((await runGitOk(root, ['ls-files', '-z'], { maxOutput: 20e6 })).stdout))
  return Promise.all(
    names.map(async (name) => ({
      name,
      exists: present.has(name),
      ignored: (await checkIgnore(root, name)).ignored,
      tracked: tracked.has(name),
    })),
  )
}

export async function envRead(id: string, name: unknown): Promise<string | null> {
  const content = await readPlainFile(await rootOf(id), envName(name), MAX_ENV_BYTES)
  return content === null ? null : unix(content)
}

export async function envSave(id: string, name: unknown, content: unknown, expected: unknown) {
  await writePlainFile(await rootOf(id), envName(name), content, expected, MAX_ENV_BYTES)
}

/** Aggiunge a .gitignore la regola per quel solo file. */
export async function envIgnore(id: string, name: unknown): Promise<void> {
  const file = envName(name)
  const root = await rootOf(id)
  if ((await checkIgnore(root, file)).ignored) return
  const current = await readPlainFile(root, '.gitignore', MAX_GITIGNORE_BYTES)
  const next = addIgnorePatterns(unix(current ?? ''), [pathPattern(file)])
  await writePlainFile(root, '.gitignore', next, current, MAX_GITIGNORE_BYTES)
}

// ───────── .gitignore ─────────

async function trackedIgnored(root: string): Promise<string[]> {
  return zList((await runGitOk(root, ['ls-files', '-z', '-c', '-i', '--exclude-standard'])).stdout)
}

export async function ignoreInfo(id: string): Promise<IgnoreInfo> {
  const root = await rootOf(id)
  const content = await readPlainFile(root, '.gitignore', MAX_GITIGNORE_BYTES)
  const others = await runGitOk(root, [
    'ls-files',
    '-z',
    '--others',
    '--exclude-standard',
    '--directory',
    '--no-empty-directory',
  ])
  return {
    exists: content !== null,
    content: unix(content ?? ''),
    untracked: zList(others.stdout).slice(0, MAX_IGNORE_LIST),
    trackedIgnored: (await trackedIgnored(root)).slice(0, MAX_IGNORE_LIST),
  }
}

export async function ignoreSave(id: string, content: unknown, expected: unknown): Promise<void> {
  await writePlainFile(await rootOf(id), '.gitignore', content, expected, MAX_GITIGNORE_BYTES)
}

/** Toglie dall'indice (il file resta su disco) solo percorsi che risultano tracciati e ignorati. */
export async function ignoreUntrack(id: string, paths: unknown): Promise<void> {
  if (!Array.isArray(paths) || !paths.length) throw new Error('Nessun file indicato.')
  const root = await rootOf(id)
  const allowed = new Set(await trackedIgnored(root))
  const list = paths.map((p) => safeRelativePath(p))
  if (list.some((p) => !allowed.has(p))) throw new Error('L’elenco è cambiato: ricaricalo e riprova.')
  await runGitOk(root, ['rm', '--cached', '-q', '--', ...list], { exclusive: true })
}
