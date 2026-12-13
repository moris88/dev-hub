import { randomBytes } from 'node:crypto'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  type CloneRequest,
  type CommitDetail,
  type CommitInput,
  type CommitOutcome,
  type FileDiff,
  type FileDiffRequest,
  type GitHooks,
  type GitInfo,
  type GitLogPage,
  type GitOperation,
  type GitRepo,
  type GitStatus,
  type HookRun,
  type HookStage,
  hooksHash,
  hooksNeedTrust,
  LOG_MAX_PAGE,
  LOG_PAGE_SIZE,
  type LogQuery,
  MAX_PATCH_BYTES,
  newGitRepo,
  normalizeBranchNames,
  normalizeGitRepo,
  normalizeHooks,
  pathKey,
  validateCloneUrl,
  validateFolderName,
} from '@shared/git'
import {
  type BranchCreateInput,
  type BranchInfo,
  type MergeOutcome,
  type MergePreview,
  normalizeMergeMode,
  normalizePullStrategy,
  type PullInput,
  type PushInput,
  type StashEntry,
  type StashOutcome,
  type StashPushInput,
  type SwitchInput,
  type SwitchOutcome,
  type SyncOutcome,
} from '@shared/git-branch'
import { cleanMessage, splitMessage, validateConventional } from '@shared/git-commit'
import type { CommitAiPreview, CommitSuggestion } from '@shared/git-commit-prompt'
import {
  normalizeSecretAllow,
  type SecretFinding,
  scanSecrets,
  splitDiff,
  withoutAllowed,
} from '@shared/git-diff'
import { hunkPatch } from '@shared/git-hunks'
import { parseLocalMergeInput } from '@shared/git-local-merge'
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
import { COMMIT_OUTPUT_ID, NATIVE_COMMIT_ID } from '@shared/git-push'
import type { ReviewPreview, ReviewResult } from '@shared/git-review'
import { getStorage } from './app-config'
import { previewCommitAi, suggestCommitMessage } from './git-ai'
import { emitOutput, runHooks } from './git-hooks'
import { localMerge, localMergePreview } from './git-local-merge'
import { parseOptions, parseScope, previewReview, runReview } from './git-review'
import { cancelRun, isRunCancelled, runGit, runGitOk } from './git-run'
import * as sync from './git-sync'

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

export async function findRepo(id: string): Promise<GitRepo> {
  const repo = (await listRepos()).find((r) => r.id === id)
  if (!repo) throw new Error('Repo non trovata nell’elenco.')
  return repo
}

/** Percorso di una repo salvata; errore chiaro se la cartella non esiste più. */
export async function repoPath(id: string): Promise<string> {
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

/** Clona `url` in `parentDir/name` e salva la repo. Se il clone fallisce, la cartella creata viene tolta. */
export async function cloneRepo(req: CloneRequest): Promise<GitRepo> {
  const urlError = validateCloneUrl(String(req.url ?? ''))
  if (urlError) throw new Error(urlError)
  const nameError = validateFolderName(String(req.name ?? ''))
  if (nameError) throw new Error(nameError)
  const parent = String(req.parentDir ?? '')
  if (!parent || !path.isAbsolute(parent)) throw new Error('Scegli la cartella in cui clonare.')
  const stat = await fs.stat(parent).catch(() => null)
  if (!stat?.isDirectory()) throw new Error(`La cartella «${parent}» non esiste.`)
  const dest = path.join(parent, req.name)
  const existing = await fs.readdir(dest).catch(() => null)
  if (existing && existing.length > 0) throw new Error(`La cartella «${req.name}» esiste già e non è vuota.`)
  const emit = (text: string) =>
    emitOutput({ repoId: '', runId: String(req.runId ?? ''), hookId: 'clone', stream: 'stderr', text })
  const result = await runGit(
    parent,
    ['-c', 'protocol.ext.allow=never', 'clone', '--progress', '--', req.url.trim(), req.name],
    { timeoutMs: 30 * 60_000, onStderr: emit },
  )
  if (result.timedOut || result.code !== 0) {
    if (!existing) await fs.rm(dest, { recursive: true, force: true }).catch(() => undefined)
    throw new Error(
      result.timedOut
        ? 'Il clone ha impiegato troppo tempo ed è stato interrotto.'
        : explainGitError(result.stderr),
    )
  }
  return addRepo(dest)
}

/** Riepilogo di cosa verrebbe inviato all'AI per il messaggio di commit (non invia nulla). */
export async function commitAiPreview(id: string, excludePaths: string[]): Promise<CommitAiPreview> {
  const repo = await findRepo(id)
  await repoPath(id)
  return previewCommitAi(repo, cleanPaths(excludePaths))
}

/** Messaggio di commit proposto dall'AI per le modifiche in stage. */
export async function commitAiSuggest(id: string, excludePaths: string[]): Promise<CommitSuggestion> {
  const repo = await findRepo(id)
  await repoPath(id)
  return suggestCommitMessage(repo, cleanPaths(excludePaths))
}

/** Cosa verrebbe inviato all'AI per la revisione (non invia nulla). */
export async function reviewPreview(id: string, scope: unknown, options: unknown): Promise<ReviewPreview> {
  const repo = await findRepo(id)
  await repoPath(id)
  return previewReview(repo, parseScope(scope), parseOptions(options))
}

/** Revisione del codice con l'AI sull'ambito scelto. */
export async function reviewRun(id: string, scope: unknown, options: unknown): Promise<ReviewResult> {
  const repo = await findRepo(id)
  await repoPath(id)
  return runReview(repo, parseScope(scope), parseOptions(options))
}

const cleanPaths = (list: unknown): string[] =>
  Array.isArray(list) ? list.filter((p): p is string => typeof p === 'string').slice(0, 5000) : []

// ───────── Azioni su un commit ─────────

export interface CommitOpOutcome {
  message: string
  /** L'operazione si è fermata per conflitti: va conclusa (o annullata) dal terminale. */
  conflicts: boolean
}

async function commitOp(id: string, hash: string, verb: 'cherry-pick' | 'revert'): Promise<CommitOpOutcome> {
  const cwd = await repoPath(id)
  if (typeof hash !== 'string' || !/^[0-9a-f]{7,64}$/i.test(hash)) throw new Error('Commit non valido.')
  const parents = await runGitOk(cwd, ['rev-list', '--parents', '-n', '1', hash], { timeoutMs: 15_000 })
  if (parents.stdout.trim().split(' ').length > 2)
    throw new Error(
      'Questo è un commit di merge: scegli il genitore dal terminale (git cherry-pick/revert -m 1).',
    )
  const args = verb === 'revert' ? ['revert', '--no-edit', hash] : ['cherry-pick', hash]
  const r = await runGit(cwd, args, { exclusive: true, timeoutMs: 120_000 })
  const text = `${r.stderr}\n${r.stdout}`
  if (r.code === 0)
    return {
      conflicts: false,
      message:
        verb === 'revert'
          ? 'Commit annullato con un nuovo commit di revert.'
          : 'Commit applicato sul ramo corrente.',
    }
  if (/CONFLICT|conflict/.test(text))
    return {
      conflicts: true,
      message: `Ci sono conflitti: risolvili nell’editor e concludi dal terminale (git ${verb} --continue), oppure annulla con git ${verb} --abort.`,
    }
  throw new Error(explainGitError(text))
}

export const cherryPick = (id: string, hash: string) => commitOp(id, hash, 'cherry-pick')
export const revertCommit = (id: string, hash: string) => commitOp(id, hash, 'revert')

// ───────── Sincronizzazione, rami e stash ─────────

const text = (v: unknown, max = 300): string => (typeof v === 'string' ? v.slice(0, max) : '')

export async function branchList(id: string): Promise<BranchInfo[]> {
  return sync.listBranches(await repoPath(id))
}
export async function fetchRepo(id: string, runId: string): Promise<SyncOutcome> {
  const repo = await findRepo(id)
  await repoPath(id)
  return sync.fetchAll(repo, text(runId))
}
export async function pullRepo(id: string, input: PullInput): Promise<SyncOutcome> {
  const repo = await findRepo(id)
  await repoPath(id)
  return sync.pull(repo, { autostash: input?.autostash === true, runId: text(input?.runId) })
}
export async function pushRepo(id: string, input: PushInput): Promise<SyncOutcome> {
  const repo = await findRepo(id)
  await repoPath(id)
  return sync.push(repo, {
    forceWithLease: input?.forceWithLease === true,
    skipHooks: input?.skipHooks === true,
    runId: text(input?.runId),
  })
}
export async function branchCreate(id: string, input: BranchCreateInput): Promise<string> {
  return sync.createBranch(await repoPath(id), {
    name: text(input?.name, 250).trim(),
    from: text(input?.from, 250),
    switchTo: input?.switchTo === true,
  })
}
export async function branchSwitch(id: string, input: SwitchInput): Promise<SwitchOutcome> {
  return sync.switchBranch(await repoPath(id), {
    name: text(input?.name, 250),
    stash: input?.stash === true,
    reapply: input?.reapply === true,
  })
}
export async function branchMergePreview(id: string, source: string): Promise<MergePreview> {
  return sync.mergePreview(await repoPath(id), text(source, 250))
}
export async function branchMerge(
  id: string,
  input: { source: string; mode: string },
): Promise<MergeOutcome> {
  return sync.mergeBranch(await repoPath(id), {
    source: text(input?.source, 250),
    mode: normalizeMergeMode(input?.mode),
  })
}
export async function localMergePreviewRepo(id: string, source: unknown, target: unknown) {
  return localMergePreview(await repoPath(id), text(source, 250), text(target, 250))
}
export async function localMergeRepo(id: string, raw: unknown) {
  const repo = await findRepo(id)
  await repoPath(id)
  return localMerge(repo, parseLocalMergeInput(raw))
}
export async function branchMergeAbort(id: string): Promise<void> {
  return sync.mergeAbort(await repoPath(id))
}
export async function branchRename(id: string, from: string, to: string): Promise<void> {
  return sync.renameBranch(await repoPath(id), text(from, 250), text(to, 250).trim())
}
export async function branchDelete(id: string, name: string, force: boolean): Promise<void> {
  return sync.deleteBranch(await repoPath(id), text(name, 250), force === true)
}
export async function branchDeleteRemote(
  id: string,
  remote: string,
  name: string,
  runId: string,
): Promise<void> {
  return sync.deleteRemoteBranch(await repoPath(id), text(remote, 100), text(name, 250), text(runId), id)
}
export async function stashListOf(id: string): Promise<StashEntry[]> {
  return sync.stashList(await repoPath(id))
}
export async function stashSave(id: string, input: StashPushInput): Promise<string> {
  const cwd = await repoPath(id)
  const paths = Array.isArray(input?.paths) ? input.paths.slice(0, 5000).map(safeRelativePath) : []
  return sync.stashPush(cwd, {
    message: text(input?.message, 250),
    includeUntracked: input?.includeUntracked === true,
    paths,
  })
}
export async function stashApplyOf(id: string, index: number): Promise<StashOutcome> {
  return sync.stashApply(await repoPath(id), index)
}
export async function stashPopOf(id: string, index: number): Promise<StashOutcome> {
  return sync.stashPop(await repoPath(id), index)
}
export async function stashDropOf(id: string, index: number): Promise<void> {
  return sync.stashDrop(await repoPath(id), index)
}
export async function stashShowOf(id: string, index: number) {
  return sync.stashShow(await repoPath(id), index)
}
export async function stashBranchOf(id: string, index: number, name: string): Promise<void> {
  return sync.stashBranch(await repoPath(id), index, text(name, 250).trim())
}

/** Cambia la cartella di una repo salvata (spostata o ricreata altrove). */
export async function relinkRepo(id: string, dir: string): Promise<GitRepo> {
  const repo = await findRepo(id)
  const root = await topLevel(dir)
  const clash = (await listRepos()).find((r) => r.id !== id && pathKey(r.path) === pathKey(root))
  if (clash) throw new Error(`La cartella è già nell'elenco come «${clash.name}».`)
  return getStorage().saveGitRepo({ ...repo, path: root })
}

/** Aggiorna solo ciò che l'utente può cambiare dall'interfaccia: nome, descrizione, tag, progetto e blocco AI. */
export async function updateRepo(input: GitRepo): Promise<GitRepo> {
  const repo = await findRepo(input.id)
  return getStorage().saveGitRepo({
    ...repo,
    name: input.name,
    description: input.description,
    tags: input.tags,
    projectId: normalizeGitRepo({ ...repo, projectId: input.projectId }).projectId,
    aiBlocked: input.aiBlocked,
    commitInstructions: input.commitInstructions,
    aiExclude: input.aiExclude,
    pullStrategy: normalizePullStrategy(input.pullStrategy),
    pushBlockedBranches: normalizeBranchNames(input.pushBlockedBranches),
  })
}

/** Segna righe come falsi positivi: da qui in poi non bloccano l'invio all'AI, finché non cambiano. */
export async function allowSecrets(id: string, marks: unknown): Promise<GitRepo> {
  const repo = await findRepo(id)
  const secretAllow = normalizeSecretAllow([...repo.secretAllow, ...(Array.isArray(marks) ? marks : [])])
  return getStorage().saveGitRepo({ ...repo, secretAllow })
}

export async function clearAllowedSecrets(id: string): Promise<GitRepo> {
  const repo = await findRepo(id)
  return getStorage().saveGitRepo({ ...repo, secretAllow: [] })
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
  if (parsed.branch && !parsed.upstream && parsed.head) parsed.unpublished = await unpublishedCount(cwd)
  return parsed
}

/** Commit del ramo corrente che nessun ramo remoto contiene; undefined se la repo non ha remoti. */
async function unpublishedCount(cwd: string): Promise<number | undefined> {
  const remotes = await runGit(cwd, ['remote'])
  if (remotes.code !== 0 || !remotes.stdout.trim()) return undefined
  const result = await runGit(cwd, ['rev-list', '--count', 'HEAD', '--not', '--remotes'])
  const count = Number(result.stdout.trim())
  return result.code === 0 && Number.isInteger(count) ? count : undefined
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
  if (query.topo === true) args.push('--topo-order')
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

// ───────── Diff di un file ─────────

/** Percorso relativo alla repo, senza `..` né percorsi assoluti: quello che arriva dal renderer non è mai fidato. */
export function safeRelativePath(p: unknown): string {
  if (typeof p !== 'string' || !p || p.includes('\0')) throw new Error('Percorso non valido.')
  if (path.isAbsolute(p) || /^[a-zA-Z]:/.test(p)) throw new Error('Percorso non valido.')
  const normalized = path.posix.normalize(p.replace(/\\/g, '/'))
  if (normalized === '..' || normalized.startsWith('../') || normalized === '.')
    throw new Error('Percorso non valido.')
  return normalized
}

export async function fileDiff(id: string, request: FileDiffRequest): Promise<FileDiff> {
  const cwd = await repoPath(id)
  const file = safeRelativePath(request.path)
  const options = { maxOutput: MAX_PATCH_BYTES, timeoutMs: 60_000 }
  let args: string[]
  if (request.kind === 'staged') args = ['diff', '--cached', '--no-color', '--find-renames', '--', file]
  else if (request.kind === 'worktree') args = ['diff', '--no-color', '--', file]
  else args = ['diff', '--no-color', '--no-index', '--', '/dev/null', file]
  const result = await runGit(cwd, args, options)
  // `diff --no-index` esce con 1 quando ci sono differenze: non è un errore.
  const okCode = result.code === 0 || (request.kind === 'untracked' && result.code === 1)
  if (!okCode && !result.truncated) throw new Error(explainGitError(result.stderr || result.stdout))
  return {
    patch: result.stdout,
    truncated: result.truncated,
    binary: /^Binary files .* differ$/m.test(result.stdout) || /^GIT binary patch$/m.test(result.stdout),
  }
}

// ───────── Stage, unstage, scarta ─────────

function safePaths(paths: unknown): string[] {
  if (!Array.isArray(paths) || paths.length === 0 || paths.length > 5000)
    throw new Error('Nessun file indicato.')
  return paths.map(safeRelativePath)
}

/** Mette in stage i file indicati; `null` = tutto. */
export async function stage(id: string, paths: string[] | null): Promise<void> {
  const cwd = await repoPath(id)
  await runGitOk(cwd, paths ? ['add', '--', ...safePaths(paths)] : ['add', '--all'], {
    exclusive: true,
    timeoutMs: 120_000,
  })
}

async function hasCommits(cwd: string): Promise<boolean> {
  return (await runGit(cwd, ['rev-parse', '--verify', '--quiet', 'HEAD'])).code === 0
}

/** Toglie dallo stage i file indicati (restano modificati); `null` = tutto. */
export async function unstage(id: string, paths: string[] | null): Promise<void> {
  const cwd = await repoPath(id)
  const targets = paths ? ['--', ...safePaths(paths)] : ['--', '.']
  const args = (await hasCommits(cwd))
    ? ['restore', '--staged', ...targets]
    : ['rm', '--cached', '-r', '-q', ...targets] // repo senza commit: non c'è HEAD da cui ripristinare
  await runGitOk(cwd, args, { exclusive: true, timeoutMs: 120_000 })
}

/**
 * Scarta le modifiche non in stage: i file tracciati tornano all'ultima versione in stage/commit,
 * i non tracciati vengono eliminati. Operazione irreversibile: la conferma sta nell'interfaccia.
 */
export async function discard(id: string, paths: string[]): Promise<void> {
  const cwd = await repoPath(id)
  const wanted = new Set(safePaths(paths))
  const current = await status(id)
  const tracked: string[] = []
  const untracked: string[] = []
  for (const f of current.files) {
    if (!wanted.has(f.path) || f.conflict) continue
    if (f.worktree === 'untracked') untracked.push(f.path)
    else if (f.worktree) tracked.push(f.path)
  }
  if (!tracked.length && !untracked.length) throw new Error('Nessuna modifica da scartare nei file indicati.')
  if (tracked.length)
    await runGitOk(cwd, ['restore', '--', ...tracked], { exclusive: true, timeoutMs: 120_000 })
  if (untracked.length)
    await runGitOk(cwd, ['clean', '-f', '-q', '--', ...untracked], { exclusive: true, timeoutMs: 120_000 })
}

/**
 * Scarta un solo blocco di modifiche non in stage: il blocco torna com'era nell'ultima versione in stage/commit.
 * `index` è la posizione del blocco nel diff del file (stesso ordine della vista).
 */
export async function discardHunk(id: string, path: string, index: number): Promise<void> {
  const cwd = await repoPath(id)
  const file = safeRelativePath(path)
  if (!Number.isInteger(index) || index < 0) throw new Error('Blocco non valido.')
  const diff = await fileDiff(id, { path: file, kind: 'worktree' })
  if (diff.binary) throw new Error('File binario: si ripristina il file intero, non un blocco.')
  if (diff.truncated) throw new Error('Diff troppo grande: si ripristina il file intero.')
  const patch = hunkPatch(diff.patch, index)
  if (patch === null) throw new Error('Blocco non trovato: le modifiche sono cambiate, aggiorna la vista.')
  await runGitOk(cwd, ['apply', '--reverse', '--recount'], {
    exclusive: true,
    timeoutMs: 120_000,
    input: patch,
  })
}

// ───────── Hook ─────────

export async function saveHooks(id: string, hooks: GitHooks): Promise<GitRepo> {
  const repo = await findRepo(id)
  const clean = normalizeHooks(hooks)
  // Salvare dall'interfaccia equivale ad approvare i comandi appena visti dall'utente.
  return getStorage().saveGitRepo({ ...repo, hooks: clean, hooksTrust: hooksHash(clean) })
}

export async function trustHooks(id: string): Promise<GitRepo> {
  const repo = await findRepo(id)
  return getStorage().saveGitRepo({ ...repo, hooksTrust: hooksHash(repo.hooks) })
}

/** Prova i comandi di una fase senza committare (per controllare che funzionino). */
export async function testHooks(id: string, stage: HookStage, runId: string): Promise<HookRun> {
  const repo = await findRepo(id)
  const cwd = await repoPath(id)
  if (hooksNeedTrust(repo)) throw new Error('I comandi sono cambiati: salvali di nuovo per approvarli.')
  const file = path.join(os.tmpdir(), `devhub-msg-${randomBytes(6).toString('hex')}.txt`)
  await fs.writeFile(file, 'chore: prova degli hook\n', 'utf-8')
  try {
    return await runHooks(cwd, stage, repo.hooks[stage], { msgFile: file }, { repoId: id, runId })
  } finally {
    await fs.rm(file, { force: true })
  }
}

// ───────── Commit ─────────

/**
 * Segreti nelle righe in stage, tolti i falsi positivi confermati. `null` se il diff è troppo grande per leggerlo tutto.
 * Non restituisce mai il valore trovato (solo la riga oscurata).
 */
async function stagedSecrets(cwd: string, allow: string[]): Promise<SecretFinding[] | null> {
  const patch = await runGit(
    cwd,
    ['diff', '--cached', '-U0', '--no-color', '--no-ext-diff', '--no-textconv'],
    {
      timeoutMs: 60_000,
    },
  )
  if (patch.code !== 0) throw new Error(explainGitError(patch.stderr))
  if (patch.truncated) return null
  return withoutAllowed(splitDiff(patch.stdout).flatMap(scanSecrets), allow)
}

/** Commit fermato dall'utente durante gli hook: non si crea nulla. */
const cancelledCommit = (hooks: HookRun['results']): CommitOutcome =>
  fail('cancelled', 'Operazione interrotta: il commit non è stato creato.', { hooks })

/** Interrompe l'operazione in corso (hook e comandi) identificata dal suo `runId`. */
export function cancelOperation(runId: string): void {
  cancelRun(runId)
}

const fail = (
  reason: Extract<CommitOutcome, { ok: false }>['reason'],
  message: string,
  extra: Partial<Extract<CommitOutcome, { ok: false }>> = {},
): CommitOutcome => ({ ok: false, reason, message, problems: [], hooks: [], ...extra })

/** Crea il commit dai file in stage: verifica del messaggio, hook `pre-commit` e `commit-msg`, poi `git commit`. */
export async function commit(id: string, input: CommitInput): Promise<CommitOutcome> {
  const repo = await findRepo(id)
  const cwd = await repoPath(id)
  const message = cleanMessage(String(input.message ?? ''))
  if (!message.trim()) return fail('empty', 'Scrivi il messaggio di commit.')
  const staged = await runGit(cwd, ['diff', '--cached', '--quiet'])
  if (staged.code === 0)
    return fail('nothing-staged', 'Nessun file in stage: scegli cosa includere nel commit.')
  if (staged.code !== 1) throw new Error(explainGitError(staged.stderr))

  const settings = await getStorage().readSettings()
  if (settings.git.verifyConventional) {
    const check = validateConventional(message)
    if (!check.ok)
      return fail('validation', 'Il messaggio non rispetta le Conventional Commits.', {
        problems: check.problems,
      })
  }

  // Il controllo dei segreti non si salta con «salta gli hook»: si toglie solo segnalando un falso positivo.
  const secrets = await stagedSecrets(cwd, repo.secretAllow)
  if (secrets === null)
    return fail('secrets', 'Il diff in stage è troppo grande per controllare i segreti: separa il commit.')
  if (secrets.length)
    return fail(
      'secrets',
      'Nel commit ci sono possibili segreti: rimuovili dallo stage, oppure segnala un falso positivo.',
      { secrets },
    )

  const skip = input.skipHooks === true
  const hooks: HookRun['results'] = []
  const context = { repoId: id, runId: String(input.runId ?? '') }
  if (!skip && hooksNeedTrust(repo))
    return fail('untrusted', 'I comandi degli hook sono cambiati: riapri «Hook» e salvali per approvarli.')

  if (!skip && repo.hooks.preCommit.some((h) => h.enabled)) {
    const run = await runHooks(cwd, 'preCommit', repo.hooks.preCommit, {}, context)
    hooks.push(...run.results)
    if (isRunCancelled(context.runId)) return cancelledCommit(hooks)
    if (!run.ok)
      return fail('hook', 'Un controllo pre-commit è fallito: il commit non è stato creato.', {
        hooks,
        stage: 'preCommit',
      })
  }

  const file = path.join(os.tmpdir(), `devhub-msg-${randomBytes(6).toString('hex')}.txt`)
  try {
    await fs.writeFile(file, message, 'utf-8')
    if (!skip && repo.hooks.commitMsg.some((h) => h.enabled)) {
      const run = await runHooks(cwd, 'commitMsg', repo.hooks.commitMsg, { msgFile: file }, context)
      hooks.push(...run.results)
      if (isRunCancelled(context.runId)) return cancelledCommit(hooks)
      if (!run.ok)
        return fail('hook', 'Un controllo commit-msg è fallito: il commit non è stato creato.', {
          hooks,
          stage: 'commitMsg',
        })
    }
    // Un hook commit-msg può aver corretto il messaggio, come fanno quelli nativi.
    const final = cleanMessage(await fs.readFile(file, 'utf-8'))
    if (!final.trim()) return fail('empty', 'Un hook ha lasciato il messaggio vuoto.', { hooks })
    await fs.writeFile(file, final, 'utf-8')
    const args = ['commit', '-F', file, ...(skip ? ['--no-verify'] : [])]
    // Come per il push: si segnala l'hook di Git (anche husky) e se ne mostra l'output in diretta.
    const native =
      !skip &&
      ((await sync.hasNativeHook(cwd, 'pre-commit')) || (await sync.hasNativeHook(cwd, 'commit-msg')))
    const emit = (hookId: string) => (text: string) =>
      emitOutput({ repoId: id, runId: context.runId, hookId, stream: 'stderr', text })
    if (native) emit(NATIVE_COMMIT_ID)('')
    const stream = emit(COMMIT_OUTPUT_ID)
    stream('')
    const startedAt = Date.now()
    const result = await runGit(cwd, args, {
      exclusive: true,
      timeoutMs: 300_000,
      runId: context.runId,
      ...(native ? { onStdout: stream, onStderr: stream } : {}),
    })
    if (isRunCancelled(context.runId)) return cancelledCommit(hooks)
    if (result.code !== 0) {
      if (native)
        hooks.push({
          id: NATIVE_COMMIT_ID,
          label: 'Output di git commit (con hook pre-commit/commit-msg)',
          command: 'git commit',
          status: 'failed',
          blocking: true,
          code: result.code,
          output: `${result.stdout}\n${result.stderr}`.slice(-20_000),
          durationMs: Date.now() - startedAt,
        })
      return fail('git', explainCommitError(result.stderr || result.stdout), { hooks })
    }
    const head = await runGitOk(cwd, ['rev-parse', 'HEAD'])
    return { ok: true, hash: head.stdout.trim(), subject: splitMessage(final).subject, hooks }
  } finally {
    await fs.rm(file, { force: true })
  }
}

function explainCommitError(raw: string): string {
  const explained = explainGitError(raw)
  // Gli hook nativi (.git/hooks) scrivono il loro errore: meglio mostrarlo per intero.
  return explained ===
    (
      raw
        .trim()
        .split('\n')
        .find((l) => l.trim()) ?? ''
    ).replace(/^(fatal|error): /i, '')
    ? raw.trim().slice(-4000)
    : explained
}
