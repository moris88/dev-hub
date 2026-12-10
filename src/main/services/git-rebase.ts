import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { GitRepo } from '@shared/git'
import { isProtectedBranch } from '@shared/git-branch'
import { inferCommitStyle } from '@shared/git-commit-prompt'
import { prepareDiff } from '@shared/git-diff'
import {
  buildRebasePrompt,
  buildTodo,
  defaultPlan,
  MAX_COMMITS,
  type ParsedRebasePlan,
  parseOntoBase,
  parsePlanItems,
  parseRange,
  parseRebasePlan,
  REBASE_ACTIONS,
  REBASE_ID_LENGTH,
  REBASE_SYSTEM,
  type RebaseAiPreview,
  type RebaseCommit,
  type RebaseList,
  type RebaseOntoPreview,
  type RebaseOutcome,
  type RebaseRange,
  type RebaseState,
  validatePlan,
} from '@shared/git-rebase'
import { shell } from 'electron'
import { getStorage } from './app-config'
import { findRepo, repoPath, status } from './git'
import { collectRules, recentMessages } from './git-ai'
import { gitCallTool as callTool } from './git-ai-engine'
import { runGit, runGitOk } from './git-run'
import { defaultBranch } from './git-sync'

const str = (description: string) => ({ type: 'string', description })

const REBASE_TOOL = {
  name: 'submit_rebase_plan',
  description: 'Consegna il piano di rebase interattivo.',
  input_schema: {
    type: 'object' as const,
    properties: {
      summary: str('Cosa cambia nella storia e perché, in 2-4 frasi'),
      plan: {
        type: 'array',
        description: 'Tutti i commit, una volta ciascuno, nell’ordine finale',
        items: {
          type: 'object',
          properties: {
            hash: str('Identificatore del commit, come nell’elenco'),
            action: { type: 'string', enum: REBASE_ACTIONS.map((a) => a.id) },
            message: str('Messaggio completo del commit risultante, vuoto se non cambia'),
            reason: str('Perché questa scelta (breve)'),
          },
          required: ['hash', 'action', 'message', 'reason'],
        },
      },
    },
    required: ['summary', 'plan'],
  },
}

const DIFF_FLAGS = ['--no-color', '--no-ext-diff', '--no-textconv']
const BACKUP_PREFIX = 'refs/devhub/backup/'
const WORK_DIR = 'devhub-rebase'
const GIT_TIMEOUT = 120_000

const sanitizeRef = (name: string) => name.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'ramo'

async function gitDir(cwd: string): Promise<string> {
  return (await runGitOk(cwd, ['rev-parse', '--absolute-git-dir'], { timeoutMs: 10_000 })).stdout.trim()
}

const exists = async (p: string) =>
  fs.access(p).then(
    () => true,
    () => false,
  )

/** Rebase interattivo in corso? (cartella `rebase-merge` in .git) */
async function inProgress(cwd: string): Promise<boolean> {
  const dir = await gitDir(cwd)
  return (await exists(path.join(dir, 'rebase-merge'))) || (await exists(path.join(dir, 'rebase-apply')))
}

async function conflictFiles(cwd: string): Promise<string[]> {
  const r = await runGit(cwd, ['diff', '--name-only', '--diff-filter=U'], { timeoutMs: 15_000 })
  return r.stdout
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
}

// ───────── Elenco dei commit ─────────

async function loadList(
  id: string,
  rangeRaw: unknown,
): Promise<{ list: RebaseList; cwd: string; repo: GitRepo }> {
  const range: RebaseRange = parseRange(rangeRaw)
  const repo = await findRepo(id)
  const cwd = await repoPath(id)
  const st = await status(id)
  if (st.operation)
    throw new Error(
      `C’è già un’operazione a metà (${st.operation}): concludila o annullala prima di riscrivere la storia.`,
    )
  if (!st.branch) throw new Error('Sei su un HEAD staccato: passa a un ramo prima di riscrivere la storia.')
  if (!st.head) throw new Error('La repo non ha ancora commit.')

  let onto = ''
  if (range.kind === 'unpublished') {
    if (!st.upstream)
      throw new Error('Il ramo non ha un upstream: scegli «Ultimi N commit» o «Rispetto a un ramo».')
    const mb = await runGit(cwd, ['merge-base', 'HEAD', st.upstream], { timeoutMs: 15_000 })
    if (mb.code !== 0) throw new Error('Non trovo il punto in cui il ramo si stacca dall’upstream.')
    onto = mb.stdout.trim()
  } else if (range.kind === 'count') {
    const r = await runGit(cwd, ['rev-parse', '--verify', '--quiet', `HEAD~${range.count}^{commit}`], {
      timeoutMs: 10_000,
    })
    if (r.code !== 0)
      throw new Error(
        `Il ramo ha meno di ${range.count + 1} commit: serve almeno un commit sotto quelli da riscrivere.`,
      )
    onto = r.stdout.trim()
  } else {
    const r = await runGit(cwd, ['rev-parse', '--verify', '--quiet', `${range.base}^{commit}`], {
      timeoutMs: 10_000,
    })
    if (r.code !== 0) throw new Error(`Il ramo «${range.base}» non esiste.`)
    const mb = await runGit(cwd, ['merge-base', 'HEAD', r.stdout.trim()], { timeoutMs: 15_000 })
    if (mb.code !== 0) throw new Error(`Il ramo non ha storia in comune con «${range.base}».`)
    onto = mb.stdout.trim()
  }

  const parents = await runGitOk(cwd, ['rev-list', '--reverse', '--parents', `${onto}..HEAD`], {
    timeoutMs: 20_000,
  })
  const rows = parents.stdout
    .split('\n')
    .map((l) => l.trim().split(' '))
    .filter((r) => r[0])
  if (rows.length === 0) throw new Error('Non ci sono commit da riscrivere in questo intervallo.')
  if (rows.length > MAX_COMMITS)
    throw new Error(`Troppi commit (${rows.length}): il massimo è ${MAX_COMMITS}.`)
  if (rows.some((r) => r.length > 2))
    throw new Error('L’intervallo contiene commit di merge: per ora il rebase guidato non li gestisce.')

  const log = await runGitOk(
    cwd,
    ['log', '--reverse', '--format=%H%x1f%h%x1f%s%x1f%b%x1e', `${onto}..HEAD`],
    { timeoutMs: 20_000 },
  )
  const unpublished = st.upstream
    ? new Set(
        (await runGitOk(cwd, ['rev-list', `${st.upstream}..HEAD`], { timeoutMs: 20_000 })).stdout
          .split('\n')
          .filter(Boolean),
      )
    : null
  const commits: RebaseCommit[] = log.stdout
    .split('\x1e')
    .map((c) => c.replace(/^\n+/, ''))
    .filter((c) => c.trim())
    .map((c) => {
      const [hash = '', shortHash = '', subject = '', body = ''] = c.split('\x1f')
      return {
        hash: hash.trim(),
        shortHash,
        subject,
        body: body.trim(),
        published: unpublished ? !unpublished.has(hash.trim()) : false,
      }
    })
  const list: RebaseList = {
    branch: st.branch,
    onto,
    commits,
    publishedCount: commits.filter((c) => c.published).length,
    protectedBranch: isProtectedBranch(st.branch, await defaultBranch(cwd)),
    dirty: st.files.some(
      (f) => f.conflict || f.index !== null || (f.worktree !== null && f.worktree !== 'untracked'),
    ),
  }
  return { list, cwd, repo }
}

export async function rebaseList(id: string, range: unknown): Promise<RebaseList> {
  return (await loadList(id, range)).list
}

// ───────── Proposta dell'AI ─────────

async function digest(repo: GitRepo, cwd: string, list: RebaseList, excludePaths: string[]) {
  if (repo.aiBlocked)
    throw new Error('Questa repo è segnata come «Non inviare all’AI»: puoi cambiarlo in Impostazioni → Git.')
  const share = Math.max(400, Math.floor(12_000 / list.commits.length))
  const perCommit = []
  const files = new Map<string, { path: string; additions: number; deletions: number; truncated: boolean }>()
  const excluded = new Map<string, { path: string; reason: string }>()
  const secrets: RebaseAiPreview['secrets'] = []
  let tokens = 0
  for (const c of list.commits) {
    const patch = await runGitOk(
      cwd,
      ['show', '--format=', '-U2', ...DIFF_FLAGS, '--submodule=short', c.hash],
      {
        timeoutMs: 30_000,
        maxOutput: 4 * 1024 * 1024,
      },
    )
    const p = prepareDiff(patch.stdout, {
      aiExclude: repo.aiExclude,
      secretAllow: repo.secretAllow,
      excludePaths,
      maxTokens: share,
    })
    for (const f of p.included) {
      const prev = files.get(f.path)
      files.set(
        f.path,
        prev
          ? {
              ...prev,
              additions: prev.additions + f.additions,
              deletions: prev.deletions + f.deletions,
              truncated: prev.truncated || f.truncated,
            }
          : f,
      )
    }
    for (const e of p.excluded) excluded.set(e.path, e)
    secrets.push(...p.secrets)
    tokens += p.tokens
    perCommit.push({ commit: c, files: p.included, diff: p.text })
  }
  const summary: RebaseAiPreview = {
    included: [...files.values()],
    excluded: [...excluded.values()],
    secrets,
    tokens,
    commits: list.commits.length,
  }
  return { perCommit, summary }
}

const cleanPaths = (list: unknown): string[] =>
  Array.isArray(list) ? list.filter((p): p is string => typeof p === 'string').slice(0, 5000) : []

/** Cosa verrebbe inviato all'AI, senza inviare nulla. */
export async function rebaseAiPreview(
  id: string,
  range: unknown,
  excludePaths: unknown,
): Promise<RebaseAiPreview> {
  const { list, cwd, repo } = await loadList(id, range)
  return (await digest(repo, cwd, list, cleanPaths(excludePaths))).summary
}

/** Piano proposto dall'AI: messaggi, diff dei commit e regole della repo; l'utente lo modifica prima di partire. */
export async function rebasePropose(
  id: string,
  range: unknown,
  excludePaths: unknown,
): Promise<ParsedRebasePlan> {
  const { list, cwd, repo } = await loadList(id, range)
  const { perCommit, summary } = await digest(repo, cwd, list, cleanPaths(excludePaths))
  if (summary.secrets.length)
    throw new Error(
      `Possibili segreti in: ${[...new Set(summary.secrets.map((s) => s.path))].join(', ')}. Escludili dall’invio per continuare.`,
    )
  const settings = await getStorage().readSettings()
  const { rules } = await collectRules(repo)
  const style = inferCommitStyle(await recentMessages(cwd))
  const { input } = await callTool(
    REBASE_SYSTEM,
    buildRebasePrompt({
      language: settings.git.commitLanguage,
      conventional: settings.git.verifyConventional,
      style,
      rules,
      commits: perCommit.map((p) => ({
        id: p.commit.hash.slice(0, REBASE_ID_LENGTH),
        subject: p.commit.subject,
        body: p.commit.body,
        published: p.commit.published,
        files: p.files.map((f) => ({ path: f.path, additions: f.additions, deletions: f.deletions })),
        diff: p.diff,
      })),
    }),
    REBASE_TOOL,
    6_000,
  )
  const parsed = parseRebasePlan(input, list.commits)
  if (validatePlan(parsed.items, list.commits).length) {
    return {
      items: defaultPlan(list.commits),
      summary: parsed.summary,
      warnings: [...parsed.warnings, 'Il piano dell’AI non era eseguibile: ripristinato quello originale.'],
    }
  }
  return parsed
}

// ───────── Esecuzione ─────────

const fwd = (p: string) => p.replace(/\\/g, '/')

/** Traduce gli errori più comuni di `rebase --continue/--skip` in indicazioni su cosa fare. */
function explain(text: string): string {
  if (
    /unmerged files|Resolve all conflicts|you must edit all merge conflicts|not concluding|Committing is not possible/i.test(
      text,
    )
  )
    return 'Ci sono ancora file in conflitto: risolvili nell’editor, poi mettili in stage dalla scheda Modifiche e riprova.'
  if (/No changes|nothing to commit|did you forget to use 'git add'/i.test(text))
    return 'Dopo la risoluzione non resta nessuna modifica per questo commit: usa «Salta».'
  return text.trim().split('\n').filter(Boolean).slice(-3).join(' ') || 'Il rebase si è fermato.'
}

async function outcome(
  cwd: string,
  result: { code: number | null; stdout: string; stderr: string },
  backupRef: string | null,
): Promise<RebaseOutcome> {
  if (await inProgress(cwd)) {
    const conflicts = await conflictFiles(cwd)
    return {
      done: false,
      conflicts,
      backupRef,
      message:
        result.code !== 0 &&
        /unmerged|Resolve all conflicts|merge conflicts|not concluding|Committing is not possible/i.test(
          `${result.stderr}\n${result.stdout}`,
        )
          ? explain(`${result.stderr}\n${result.stdout}`)
          : conflicts.length
            ? `Il rebase si è fermato per un conflitto in ${conflicts.length} ${conflicts.length === 1 ? 'file' : 'file'}: risolvili, mettili in stage e premi «Continua».`
            : explain(`${result.stderr}\n${result.stdout}`),
    }
  }
  const dir = path.join(await gitDir(cwd), WORK_DIR)
  await fs.rm(dir, { recursive: true, force: true })
  if (result.code !== 0) throw new Error(explain(`${result.stderr}\n${result.stdout}`))
  return { done: true, conflicts: [], backupRef, message: 'Rebase completato.' }
}

const editorEnv = (todo?: string): Record<string, string> => ({
  GIT_EDITOR: 'true',
  ...(todo ? { DEVHUB_REBASE_TODO: todo } : {}),
})

/** Avvia il rebase con il piano: backup ref, todo scritto da noi, nessun editor interattivo. */
export async function rebaseStart(id: string, raw: unknown): Promise<RebaseOutcome> {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const plan = parsePlanItems(input.plan)
  const { list, cwd } = await loadList(id, input.range)
  const problems = validatePlan(plan, list.commits)
  if (problems.length) throw new Error(problems[0])
  if (list.publishedCount > 0) {
    if (list.protectedBranch)
      throw new Error(
        'Alcuni commit sono già pubblicati su un ramo protetto (main/master/predefinito): riscriverli non è consentito da qui.',
      )
    if (input.allowPublished !== true)
      throw new Error(
        `${list.publishedCount} commit sono già pubblicati: riscriverli obbliga a un push forzato. Conferma esplicitamente per procedere.`,
      )
  }
  const autostash = input.autostash === true
  if (list.dirty && !autostash)
    throw new Error(
      'Ci sono modifiche non committate: accantonale (e riapplicale alla fine) o committale prima.',
    )

  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
  const backupRef = `${BACKUP_PREFIX}${sanitizeRef(list.branch)}-${stamp}`
  await runGitOk(cwd, ['update-ref', backupRef, 'HEAD'], { timeoutMs: 15_000, exclusive: true })

  const work = path.join(await gitDir(cwd), WORK_DIR)
  await fs.rm(work, { recursive: true, force: true })
  await fs.mkdir(work, { recursive: true })
  const files = new Map<string, string>()
  await Promise.all(
    plan.map(async (it, i) => {
      if (!it.message.trim()) return
      const file = path.join(work, `msg-${i}.txt`)
      files.set(it.hash, file)
      await fs.writeFile(file, `${it.message.trim()}\n`, 'utf-8')
    }),
  )
  const todoFile = path.join(work, 'todo.txt')
  await fs.writeFile(
    todoFile,
    buildTodo(plan, list.commits, (h) => files.get(h) ?? ''),
    'utf-8',
  )
  const editor = path.join(work, 'editor.cjs')
  await fs.writeFile(
    editor,
    "require('node:fs').copyFileSync(process.env.DEVHUB_REBASE_TODO, process.argv[2])\n",
    'utf-8',
  )

  const result = await runGit(cwd, ['rebase', '-i', ...(autostash ? ['--autostash'] : []), list.onto], {
    exclusive: true,
    timeoutMs: GIT_TIMEOUT,
    env: {
      ...editorEnv(todoFile),
      // l'editor del todo è un piccolo script Node: in Electron serve ELECTRON_RUN_AS_NODE
      ELECTRON_RUN_AS_NODE: '1',
      GIT_SEQUENCE_EDITOR: `"${fwd(process.execPath)}" "${fwd(editor)}"`,
    },
  })
  try {
    return await outcome(cwd, result, backupRef)
  } catch (error) {
    // non è partito (es. errore subito): il ref di backup non serve
    await runGit(cwd, ['update-ref', '-d', backupRef], { timeoutMs: 15_000 })
    throw error
  }
}

async function requireRebase(id: string): Promise<string> {
  const cwd = await repoPath(id)
  if (!(await inProgress(cwd))) throw new Error('Non c’è nessun rebase in corso.')
  return cwd
}

export async function rebaseContinue(id: string): Promise<RebaseOutcome> {
  const cwd = await requireRebase(id)
  const result = await runGit(cwd, ['rebase', '--continue'], {
    exclusive: true,
    timeoutMs: GIT_TIMEOUT,
    env: editorEnv(),
  })
  return outcome(cwd, result, null)
}

export async function rebaseSkip(id: string): Promise<RebaseOutcome> {
  const cwd = await requireRebase(id)
  const result = await runGit(cwd, ['rebase', '--skip'], {
    exclusive: true,
    timeoutMs: GIT_TIMEOUT,
    env: editorEnv(),
  })
  return outcome(cwd, result, null)
}

export async function rebaseAbort(id: string): Promise<RebaseOutcome> {
  const cwd = await requireRebase(id)
  await runGitOk(cwd, ['rebase', '--abort'], { exclusive: true, timeoutMs: GIT_TIMEOUT })
  await fs.rm(path.join(await gitDir(cwd), WORK_DIR), { recursive: true, force: true })
  return {
    done: true,
    conflicts: [],
    backupRef: null,
    message: 'Rebase annullato: il ramo è tornato com’era.',
  }
}

/** Stato del rebase (passo, conflitti) e ultimi ref di backup. Se non c'è un rebase pulisce i file di lavoro. */
export async function rebaseState(id: string): Promise<RebaseState> {
  const cwd = await repoPath(id)
  const dir = await gitDir(cwd)
  const running = await inProgress(cwd)
  let step = 0
  let total = 0
  if (running) {
    const read = async (name: string) =>
      Number((await fs.readFile(path.join(dir, 'rebase-merge', name), 'utf-8').catch(() => '0')).trim()) || 0
    step = await read('msgnum')
    total = await read('end')
  } else await fs.rm(path.join(dir, WORK_DIR), { recursive: true, force: true })
  const refs = await runGit(
    cwd,
    [
      'for-each-ref',
      '--sort=-creatordate',
      '--count=5',
      '--format=%(refname)%1f%(creatordate:iso8601)',
      BACKUP_PREFIX.replace(/\/$/, ''),
    ],
    { timeoutMs: 15_000 },
  )
  const backups = refs.stdout
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const [ref = '', date = ''] = l.split('\x1f')
      return { ref, date }
    })
  return { inProgress: running, step, total, conflicts: running ? await conflictFiles(cwd) : [], backups }
}

/** Apre un file in conflitto con il programma predefinito dell'utente (percorso verificato dentro la repo). */
export async function rebaseOpenFile(id: string, rel: unknown): Promise<void> {
  const cwd = await repoPath(id)
  if (typeof rel !== 'string' || !rel || rel.includes('\0') || path.isAbsolute(rel))
    throw new Error('Percorso non valido.')
  const full = path.resolve(cwd, rel)
  if (!full.startsWith(path.resolve(cwd) + path.sep)) throw new Error('Il file non è dentro la repo.')
  const error = await shell.openPath(full)
  if (error) throw new Error(error)
}

// ───────── Rebase su un altro ramo ─────────

async function ontoContext(id: string, rawBase: unknown) {
  const base = parseOntoBase(rawBase)
  const repo = await findRepo(id)
  const cwd = await repoPath(id)
  const st = await status(id)
  if (st.operation)
    throw new Error(
      `C’è già un’operazione a metà (${st.operation}): concludila o annullala prima di fare il rebase.`,
    )
  if (!st.branch) throw new Error('Sei su un HEAD staccato: passa a un ramo prima di fare il rebase.')
  if (!st.head) throw new Error('La repo non ha ancora commit.')
  const tip = await runGit(cwd, ['rev-parse', '--verify', '--quiet', `${base}^{commit}`], {
    timeoutMs: 10_000,
  })
  if (tip.code !== 0) throw new Error(`Il ramo «${base}» non esiste.`)
  if (base === st.branch) throw new Error('Scegli un ramo diverso da quello su cui sei.')
  const mb = await runGit(cwd, ['merge-base', 'HEAD', tip.stdout.trim()], { timeoutMs: 15_000 })
  if (mb.code !== 0) throw new Error(`Il ramo non ha storia in comune con «${base}».`)
  return { base, repo, cwd, st, tip: tip.stdout.trim(), mergeBase: mb.stdout.trim() }
}

/** Anteprima: cosa verrebbe riapplicato, di quanto il ramo è indietro, avvisi su pubblicati e modifiche non committate. */
export async function rebaseOntoPreview(id: string, rawBase: unknown): Promise<RebaseOntoPreview> {
  const { base, cwd, st, tip, mergeBase } = await ontoContext(id, rawBase)
  const behind = Number(
    (await runGitOk(cwd, ['rev-list', '--count', `HEAD..${tip}`], { timeoutMs: 20_000 })).stdout.trim() ||
      '0',
  )
  const log = await runGitOk(cwd, ['log', '--reverse', '--format=%H%x1f%h%x1f%s%x1e', `${tip}..HEAD`], {
    timeoutMs: 20_000,
  })
  const commits = log.stdout
    .split('\x1e')
    .map((c) => c.replace(/^\n+/, ''))
    .filter((c) => c.trim())
    .map((c) => {
      const [hash = '', shortHash = '', subject = ''] = c.split('\x1f')
      return { hash: hash.trim(), shortHash, subject }
    })
  const merges = (
    await runGitOk(cwd, ['rev-list', '--merges', '--count', `${tip}..HEAD`], { timeoutMs: 20_000 })
  ).stdout.trim()
  const unpublished = st.upstream
    ? new Set(
        (await runGitOk(cwd, ['rev-list', `${st.upstream}..HEAD`], { timeoutMs: 20_000 })).stdout
          .split('\n')
          .filter(Boolean),
      )
    : null
  return {
    branch: st.branch as string,
    base,
    commits,
    behind,
    // È già sopra la base quando la base è un antenato del ramo.
    upToDate: mergeBase === tip,
    publishedCount: unpublished ? commits.filter((c) => !unpublished.has(c.hash)).length : 0,
    protectedBranch: isProtectedBranch(st.branch as string, await defaultBranch(cwd)),
    dirty: st.files.some(
      (f) => f.conflict || f.index !== null || (f.worktree !== null && f.worktree !== 'untracked'),
    ),
    hasMerges: Number(merges || '0') > 0,
  }
}

/** Sposta il ramo corrente sopra la base: backup ref, poi `git rebase`. Può fermarsi su un conflitto (si continua con le azioni di sempre). */
export async function rebaseOnto(id: string, raw: unknown): Promise<RebaseOutcome> {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const preview = await rebaseOntoPreview(id, input.base)
  const cwd = await repoPath(id)
  if (preview.upToDate) throw new Error(`«${preview.branch}» è già aggiornato rispetto a «${preview.base}».`)
  if (preview.publishedCount > 0) {
    if (preview.protectedBranch)
      throw new Error(
        'Alcuni commit sono già pubblicati su un ramo protetto (main/master/predefinito): spostarli non è consentito da qui.',
      )
    if (input.allowPublished !== true)
      throw new Error(
        `${preview.publishedCount} commit sono già pubblicati: spostarli obbliga a un push forzato. Conferma esplicitamente per procedere.`,
      )
  }
  const autostash = input.autostash === true
  if (preview.dirty && !autostash)
    throw new Error(
      'Ci sono modifiche non committate: accantonale (e riapplicale alla fine) o committale prima.',
    )

  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
  const backupRef = `${BACKUP_PREFIX}${sanitizeRef(preview.branch)}-${stamp}`
  await runGitOk(cwd, ['update-ref', backupRef, 'HEAD'], { timeoutMs: 15_000, exclusive: true })
  const result = await runGit(
    cwd,
    ['rebase', '--rebase-merges', ...(autostash ? ['--autostash'] : []), preview.base],
    { exclusive: true, timeoutMs: GIT_TIMEOUT, env: editorEnv() },
  )
  try {
    return await outcome(cwd, result, backupRef)
  } catch (error) {
    await runGit(cwd, ['update-ref', '-d', backupRef], { timeoutMs: 15_000 })
    throw error
  }
}
