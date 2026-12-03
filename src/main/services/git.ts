import { promises as fs } from 'node:fs'
import path from 'node:path'
import {
  type CommitDetail,
  type GitInfo,
  type GitLogPage,
  type GitOperation,
  type GitRepo,
  type GitStatus,
  LOG_MAX_PAGE,
  LOG_PAGE_SIZE,
  type LogQuery,
  MAX_PATCH_BYTES,
  newGitRepo,
  pathKey,
} from '@shared/git'
import {
  explainGitError,
  isSupportedGit,
  LOG_FORMAT,
  MIN_GIT_VERSION,
  mergeFiles,
  parseGitVersion,
  parseLog,
  parseNameStatus,
  parseNumstat,
  parseStatus,
} from '@shared/git-parse'
import { getStorage } from './app-config'
import { runGit, runGitOk } from './git-run'

let infoCache: GitInfo | null = null

/** Verifica che git sia installato e abbastanza recente (il risultato resta in memoria). */
export async function gitInfo(refresh = false): Promise<GitInfo> {
  if (infoCache && !refresh) return infoCache
  try {
    const result = await runGit(process.cwd(), ['--version'], { timeoutMs: 10_000 })
    const parsed = parseGitVersion(result.stdout)
    if (result.code !== 0 || !parsed) throw new Error('versione non leggibile')
    const supported = isSupportedGit(parsed.parts)
    infoCache = {
      available: true,
      version: parsed.text,
      supported,
      problem: supported
        ? ''
        : `Git ${parsed.text} è troppo vecchio: serve la versione ${MIN_GIT_VERSION.join('.')} o successiva.`,
    }
  } catch (e) {
    infoCache = {
      available: false,
      version: '',
      supported: false,
      problem:
        e instanceof Error && e.message !== 'versione non leggibile'
          ? e.message
          : 'Git non è installato o non è nel PATH. Installa Git per Windows e riavvia Dev Hub.',
    }
  }
  return infoCache
}

// ───────── Repo salvate ─────────

async function isDirectory(p: string): Promise<boolean> {
  try {
    return (await fs.stat(p)).isDirectory()
  } catch {
    return false
  }
}

/** Radice della repo che contiene `dir` (anche se si sceglie una sottocartella). */
async function topLevel(dir: string): Promise<string> {
  const result = await runGitOk(dir, ['rev-parse', '--show-toplevel'], { timeoutMs: 15_000 })
  return path.normalize(result.stdout.trim())
}

export const listRepos = (): Promise<GitRepo[]> => getStorage().listGitRepos()

async function findRepo(id: string): Promise<GitRepo> {
  const repo = (await listRepos()).find((r) => r.id === id)
  if (!repo) throw new Error('Repo non trovata nell’elenco.')
  return repo
}

/** Percorso di una repo salvata; errore chiaro se la cartella non esiste più. */
async function repoPath(id: string): Promise<string> {
  const repo = await findRepo(id)
  if (!(await isDirectory(repo.path)))
    throw new Error(
      `La cartella «${repo.path}» non esiste più: usa «Ricollega» per indicare la nuova posizione.`,
    )
  return repo.path
}

export async function addRepo(dir: string): Promise<GitRepo> {
  const root = await topLevel(dir)
  const existing = (await listRepos()).find((r) => pathKey(r.path) === pathKey(root))
  if (existing) return existing
  return getStorage().saveGitRepo(newGitRepo(root, new Date()))
}

/** Cambia la cartella di una repo salvata (spostata o ricreata altrove). */
export async function relinkRepo(id: string, dir: string): Promise<GitRepo> {
  const repo = await findRepo(id)
  const root = await topLevel(dir)
  const clash = (await listRepos()).find((r) => r.id !== id && pathKey(r.path) === pathKey(root))
  if (clash) throw new Error(`La cartella è già nell'elenco come «${clash.name}».`)
  return getStorage().saveGitRepo({ ...repo, path: root })
}

/** Aggiorna solo ciò che l'utente può cambiare dall'interfaccia: nome e blocco AI. */
export async function updateRepo(input: GitRepo): Promise<GitRepo> {
  const repo = await findRepo(input.id)
  return getStorage().saveGitRepo({ ...repo, name: input.name, aiBlocked: input.aiBlocked })
}

export async function removeRepo(id: string): Promise<void> {
  await getStorage().removeGitRepo(id)
}

export async function openRepo(id: string): Promise<GitRepo> {
  const repo = await findRepo(id)
  return getStorage().saveGitRepo({ ...repo, lastOpenedAt: new Date().toISOString() })
}

export const repoFolder = repoPath

// ───────── Lettura ─────────

async function currentOperation(cwd: string): Promise<GitOperation | null> {
  let gitDir = ''
  try {
    gitDir = (await runGitOk(cwd, ['rev-parse', '--absolute-git-dir'], { timeoutMs: 10_000 })).stdout.trim()
  } catch {
    return null
  }
  const exists = async (name: string) => {
    try {
      await fs.access(path.join(gitDir, name))
      return true
    } catch {
      return false
    }
  }
  if ((await exists('rebase-merge')) || (await exists('rebase-apply'))) return 'rebase'
  if (await exists('MERGE_HEAD')) return 'merge'
  if (await exists('CHERRY_PICK_HEAD')) return 'cherry-pick'
  if (await exists('REVERT_HEAD')) return 'revert'
  return null
}

export async function status(id: string): Promise<GitStatus> {
  const cwd = await repoPath(id)
  const result = await runGitOk(
    cwd,
    ['status', '--porcelain=v2', '--branch', '-z', '--untracked-files=all'],
    {
      timeoutMs: 60_000,
    },
  )
  const parsed = parseStatus(result.stdout)
  parsed.operation = await currentOperation(cwd)
  return parsed
}

/** Rami locali e remoti, per il filtro della cronologia. */
export async function branches(id: string): Promise<string[]> {
  const cwd = await repoPath(id)
  const result = await runGit(cwd, [
    'for-each-ref',
    '--format=%(refname:short)',
    'refs/heads',
    'refs/remotes',
  ])
  if (result.code !== 0) return []
  return result.stdout
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.endsWith('/HEAD'))
}

const REF_PATTERN = /^[\w][\w./@{}+-]*$/

export async function log(id: string, query: LogQuery): Promise<GitLogPage> {
  const cwd = await repoPath(id)
  const limit = Math.min(LOG_MAX_PAGE, Math.max(1, Math.round(query.limit || LOG_PAGE_SIZE)))
  const skip = Math.max(0, Math.round(query.skip || 0))
  const args = ['log', '--no-color', `--format=${LOG_FORMAT}`, `--max-count=${limit + 1}`, `--skip=${skip}`]
  if (query.ref === 'all') args.push('--all')
  else if (query.ref) {
    if (!REF_PATTERN.test(query.ref)) throw new Error('Nome di ramo non valido.')
    args.push(query.ref)
  }
  const search = query.search?.trim()
  if (search) args.push('--regexp-ignore-case', '--fixed-strings', `--grep=${search}`)
  const author = query.author?.trim()
  if (author) args.push('--regexp-ignore-case', `--author=${author}`)
  if (query.path?.trim()) args.push('--', query.path.trim())
  const result = await runGit(cwd, args, { timeoutMs: 60_000 })
  if (result.code !== 0) {
    if (/does not have any commits yet|bad default revision/i.test(result.stderr))
      return { commits: [], hasMore: false }
    throw new Error(explainGitError(result.stderr || result.stdout))
  }
  const commits = parseLog(result.stdout)
  return { commits: commits.slice(0, limit), hasMore: commits.length > limit }
}

const HASH_PATTERN = /^[0-9a-f]{7,64}$/i

export async function show(id: string, hash: string): Promise<CommitDetail> {
  if (!HASH_PATTERN.test(hash)) throw new Error('Hash del commit non valido.')
  const cwd = await repoPath(id)
  const common = ['show', '--no-color', '-m', '--first-parent', '--find-renames']
  const [head, names, stats, patch] = await Promise.all([
    runGitOk(cwd, ['show', '-s', '--no-color', `--format=${LOG_FORMAT.slice(0, -4)}%x1f%b`, hash]),
    runGitOk(cwd, [...common, '--format=', '--name-status', '-z', hash]),
    runGitOk(cwd, [...common, '--format=', '--numstat', '-z', hash]),
    runGitOk(cwd, [...common, '--format=', '--patch', hash], {
      maxOutput: MAX_PATCH_BYTES,
      timeoutMs: 60_000,
    }),
  ])
  const [summary] = parseLog(`${head.stdout.split('\x1f').slice(0, 7).join('\x1f')}\x1e`)
  if (!summary) throw new Error('Commit non trovato.')
  return {
    ...summary,
    body: head.stdout.split('\x1f').slice(7).join('\x1f').trim(),
    files: mergeFiles(parseNameStatus(names.stdout), parseNumstat(stats.stdout)),
    patch: patch.stdout,
    truncated: patch.truncated,
  }
}
