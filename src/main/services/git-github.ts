import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { GitRepo } from '@shared/git'
import {
  type ActionsJob,
  type ActionsWorkflow,
  type JobLog,
  parseDispatch,
  parseLog,
  parseRunControl,
  parseRunId,
  parseRunsQuery,
} from '@shared/git-actions'
import { prepareDiff, toSummary } from '@shared/git-diff'
import { issueFromBranch, withClosingKeyword } from '@shared/git-issue-link'
import {
  buildIssuePrompt,
  buildPrPrompt,
  buildReleaseRewritePrompt,
  type GithubComment,
  type GithubIssue,
  type GithubMeta,
  type GithubPage,
  type GithubPull,
  type GithubRelease,
  type GithubRemote,
  type GithubRepoInfo,
  type GithubTokenStatus,
  ISSUE_SYSTEM,
  type IssueDraft,
  isGithubPageUrl,
  PR_SYSTEM,
  type PrCommit,
  type PrDraft,
  type PrPreview,
  type PullCreateResult,
  parseAssignees,
  parseBaseBranch,
  parseGithubRemote,
  parseIssueDraft,
  parseIssueFilter,
  parseIssueInput,
  parseNotesRequest,
  parseNumber,
  parsePrDraft,
  parsePullInput,
  parseReleaseInput,
  parseReleaseRewrite,
  parseReleaseUpdate,
  RELEASE_REWRITE_SYSTEM,
  validateTokenShape,
} from '@shared/github'
import { type GithubCreatedRepo, parseGithubCreate } from '@shared/github-create'
import { MAX_COMMENT, type PrReviewComment, type PrReviewDetail, parseReviewInput } from '@shared/pr-review'
import { type BrowserWindow, shell } from 'electron'
import { callToolWith } from './ai-engine-call'
import { getStorage } from './app-config'
import { openInAppBrowser } from './browser'
import { findRepo, repoPath, status } from './git'
import { runGit, runGitOk } from './git-run'
import { currentBranch } from './git-sync'
import * as api from './github'
import { clearToken, readToken, tokenStatus as storedTokenStatus, writeToken } from './github-token'

const str = (description: string) => ({ type: 'string', description })
const MAX_PATCH_BYTES = 8 * 1024 * 1024
const TEMPLATES = [
  '.github/pull_request_template.md',
  '.github/PULL_REQUEST_TEMPLATE.md',
  'pull_request_template.md',
  'docs/pull_request_template.md',
]

const PR_TOOL = {
  name: 'submit_pull_request',
  description: 'Consegna titolo e descrizione della pull request.',
  input_schema: {
    type: 'object' as const,
    properties: {
      title: str('Titolo breve, al massimo 72 caratteri, senza punto finale'),
      body: str('Descrizione in Markdown (segue il modello della repo se c’è)'),
      notes: str(
        'Osservazioni brevi per chi apre la PR (test mancanti, parti poco chiare); vuoto se non servono',
      ),
    },
    required: ['title', 'body', 'notes'],
  },
}

const RELEASE_REWRITE_TOOL = {
  name: 'submit_release_notes',
  description: 'Consegna le note della release riscritte.',
  input_schema: {
    type: 'object' as const,
    properties: { body: str('Note della release in Markdown') },
    required: ['body'],
  },
}

const ISSUE_TOOL = {
  name: 'submit_issue',
  description: 'Consegna la bozza dell’issue.',
  input_schema: {
    type: 'object' as const,
    properties: {
      title: str('Titolo breve e specifico'),
      body: str('Corpo in Markdown'),
      labels: {
        type: 'array',
        items: { type: 'string' },
        description: 'Etichette scelte tra quelle disponibili',
      },
    },
    required: ['title', 'body', 'labels'],
  },
}

// ───────── Token (globale, non per repo) ─────────

export const githubTokenStatus = (): Promise<GithubTokenStatus> => storedTokenStatus()

/** Verifica il token con GitHub e, se vale, lo salva cifrato. */
export async function githubTokenSave(token: unknown): Promise<GithubTokenStatus> {
  const problem = validateTokenShape(token)
  if (problem) throw new Error(problem)
  const clean = (token as string).trim()
  const login = await api.whoami(clean)
  await writeToken(clean, login)
  return storedTokenStatus()
}

export async function githubTokenClear(): Promise<GithubTokenStatus> {
  await clearToken()
  return storedTokenStatus()
}

/** Apre le pagine https di github.com nel browser interno (o, senza finestra, in quello di sistema). */
export async function githubOpen(url: unknown, win?: BrowserWindow | null): Promise<void> {
  if (!isGithubPageUrl(url)) throw new Error('Si possono aprire solo pagine di github.com.')
  if (win && !win.isDestroyed() && openInAppBrowser(win, url)) return
  await shell.openExternal(url)
}

// ───────── Contesto della repo ─────────

async function remoteOf(cwd: string): Promise<GithubRemote | null> {
  let r = await runGit(cwd, ['remote', 'get-url', 'origin'], {
    timeoutMs: 10_000,
  })
  if (r.code !== 0) {
    const names = await runGit(cwd, ['remote'], { timeoutMs: 10_000 })
    const first = names.stdout.split('\n').find(Boolean)
    if (!first) return null
    r = await runGit(cwd, ['remote', 'get-url', first], { timeoutMs: 10_000 })
  }
  return r.code === 0 ? parseGithubRemote(r.stdout.trim()) : null
}

/** Senza rete: la repo ha un remote GitHub e c'è un token? Serve alle schede per mostrare cosa manca. */
export async function githubState(
  id: string,
): Promise<{ remote: GithubRemote | null; token: GithubTokenStatus }> {
  const cwd = await repoPath(id)
  return { remote: await remoteOf(cwd), token: await storedTokenStatus() }
}

export async function githubContext(id: string): Promise<{ repo: GitRepo; cwd: string; gh: api.GhContext }> {
  const repo = await findRepo(id)
  const cwd = await repoPath(id)
  const remote = await remoteOf(cwd)
  if (!remote)
    throw new Error(
      'Il remote «origin» di questa repo non è un indirizzo di GitHub.com: la sezione funziona solo con GitHub.',
    )
  const token = await readToken()
  if (!token) throw new Error('Collega GitHub: incolla il token in Impostazioni → Git.')
  return { repo, cwd, gh: { token, ...remote } }
}

// ───────── Nuova repo su GitHub ─────────

/** Crea una repo vuota su GitHub.com con il token salvato; non tocca nessuna cartella. */
export async function githubRepoCreate(raw: unknown): Promise<GithubCreatedRepo> {
  const input = parseGithubCreate(raw)
  const token = await readToken()
  if (!token) throw new Error('Collega GitHub: incolla il token in Impostazioni → Git.')
  try {
    return await api.createUserRepo(token, input)
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    if (/already exists/i.test(message))
      throw new Error(`Su GitHub hai già una repo «${input.name}»: scegli un altro nome.`)
    if (/rifiutato/.test(message))
      throw new Error(
        'GitHub non ha permesso di creare la repo: il token deve poterlo fare (token classico con «repo», oppure fine-grained con «Administration» in scrittura su tutte le repo).',
      )
    throw e
  }
}

// ───────── Pull request ─────────

export async function githubRepoInfo(id: string): Promise<GithubRepoInfo> {
  return api.getRepoInfo((await githubContext(id)).gh)
}

export async function githubMeta(id: string): Promise<GithubMeta> {
  return api.getMeta((await githubContext(id)).gh)
}

export async function githubPulls(
  id: string,
  state: unknown,
  page: unknown,
): Promise<GithubPage<GithubPull>> {
  const st = state === 'closed' || state === 'all' ? state : 'open'
  const p = typeof page === 'number' && Number.isInteger(page) && page >= 1 && page <= 100 ? page : 1
  return api.listPulls((await githubContext(id)).gh, st, p)
}

async function readTemplate(cwd: string): Promise<string | null> {
  for (const rel of TEMPLATES) {
    try {
      const full = path.join(cwd, rel)
      const stat = await fs.stat(full)
      if (stat.isFile() && stat.size < 64 * 1024) return (await fs.readFile(full, 'utf-8')).slice(0, 8000)
    } catch {
      // prossimo modello
    }
  }
  return null
}

/** Riferimento da confrontare: il remoto aggiornato se c'è, altrimenti il ramo locale. */
async function baseRef(cwd: string, base: string): Promise<string> {
  for (const ref of [`refs/remotes/origin/${base}`, `refs/heads/${base}`]) {
    const r = await runGit(cwd, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], {
      timeoutMs: 10_000,
    })
    if (r.code === 0) return r.stdout.trim()
  }
  throw new Error(`Il ramo «${base}» non esiste: aggiorna con Fetch e riprova.`)
}

interface PrSource {
  repo: GitRepo
  cwd: string
  base: string
  head: string
  commits: PrCommit[]
  patch: string
  published: boolean
  unpushed: number
}

async function prSource(id: string, rawBase: unknown): Promise<PrSource> {
  const repo = await findRepo(id)
  const cwd = await repoPath(id)
  const base = parseBaseBranch(rawBase)
  const st = await status(id)
  if (!st.branch) throw new Error('Sei su un HEAD staccato: passa a un ramo per aprire una pull request.')
  if (st.branch === base)
    throw new Error(`Sei già sul ramo di base «${base}»: passa al ramo con le modifiche.`)
  const ref = await baseRef(cwd, base)
  const log = await runGitOk(
    cwd,
    ['log', '--no-merges', '-n', '60', '--format=%h%x1f%s%x1f%b%x1e', `${ref}..HEAD`],
    { timeoutMs: 20_000 },
  )
  const commits = log.stdout
    .split('\x1e')
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c) => {
      const [shortHash = '', subject = '', body = ''] = c.split('\x1f')
      return { shortHash, subject, body }
    })
  if (commits.length === 0) throw new Error(`Nessun commit rispetto a «${base}»: non c’è nulla da proporre.`)
  const diff = await runGitOk(
    cwd,
    ['diff', '-U3', '--no-color', '--no-ext-diff', '--no-textconv', '--submodule=short', `${ref}...HEAD`],
    { timeoutMs: 40_000, maxOutput: MAX_PATCH_BYTES },
  )
  return {
    repo,
    cwd,
    base,
    head: st.branch,
    commits,
    patch: diff.stdout,
    published: !!st.upstream && st.ahead === 0,
    unpushed: st.upstream ? st.ahead : commits.length,
  }
}

function prepare(src: PrSource, excludePaths: unknown) {
  if (src.repo.aiBlocked)
    throw new Error('Questa repo è segnata come «Non inviare all’AI»: puoi cambiarlo in Impostazioni → Git.')
  const excludes = Array.isArray(excludePaths)
    ? excludePaths.filter((p): p is string => typeof p === 'string').slice(0, 5000)
    : []
  const prepared = prepareDiff(src.patch, {
    aiExclude: src.repo.aiExclude,
    secretAllow: src.repo.secretAllow,
    excludePaths: excludes,
  })
  if (prepared.included.length === 0)
    throw new Error(
      'Tutti i file sono esclusi dall’invio all’AI (lockfile, file generati, segreti o esclusioni).',
    )
  return prepared
}

/** Cosa verrebbe inviato all'AI per la PR, senza inviare nulla. */
export async function githubPrPreview(id: string, base: unknown, excludePaths: unknown): Promise<PrPreview> {
  const src = await prSource(id, base)
  const prepared = prepare(src, excludePaths)
  return {
    ...toSummary(prepared),
    base: src.base,
    head: src.head,
    commits: src.commits.length,
    hasTemplate: (await readTemplate(src.cwd)) !== null,
    published: src.published,
    unpushed: src.unpushed,
  }
}

/** Titolo e descrizione proposti dall'AI. */
export async function githubPrDraft(id: string, base: unknown, excludePaths: unknown): Promise<PrDraft> {
  const src = await prSource(id, base)
  const prepared = prepare(src, excludePaths)
  if (prepared.secrets.length)
    throw new Error(
      `Possibili segreti in: ${[...new Set(prepared.secrets.map((s) => s.path))].join(', ')}. Escludili dall’invio per continuare.`,
    )
  const settings = await getStorage().readSettings()
  const { input } = await callToolWith(
    PR_SYSTEM,
    buildPrPrompt({
      language: settings.git.commitLanguage,
      base: src.base,
      head: src.head,
      commits: src.commits,
      files: prepared.included,
      omitted: prepared.excluded.map((e) => e.path),
      diff: prepared.text,
      template: await readTemplate(src.cwd),
      instructions: src.repo.commitInstructions,
    }),
    PR_TOOL,
    3_000,
  )
  const draft = parsePrDraft(input)
  if (!draft.title) throw new Error('L’AI non ha proposto un titolo: riprova.')
  return { ...draft, body: closeIssueIn(src.head, draft.body) }
}

/** Sui rami `fix/issue-N-…` la PR chiude la issue N al merge. */
function closeIssueIn(branch: string, body: string): string {
  const number = issueFromBranch(branch)
  return number === null ? body : withClosingKeyword(body, number)
}

/** Gli assegnatari devono essere collaboratori della repo: GitHub ignora in silenzio gli altri. */
async function assertAssignable(gh: api.GhContext, assignees: string[]): Promise<void> {
  if (assignees.length === 0) return
  const allowed = (await api.getMeta(gh)).assignees
  const unknown = assignees.filter((a) => !allowed.includes(a))
  if (unknown.length) throw new Error(`Non sono collaboratori di questa repo: ${unknown.join(', ')}.`)
}

/** Cambia gli assegnatari di una PR, scelti dall'elenco dei collaboratori (lista sostituita intera). */
export async function githubPrAssignees(id: string, number: unknown, raw: unknown): Promise<void> {
  const assignees = parseAssignees(raw)
  const { gh } = await githubContext(id)
  await assertAssignable(gh, assignees)
  await api.setPullAssignees(gh, parseNumber(number), assignees)
}

/** Crea la PR dal ramo corrente, che deve essere già pubblicato. */
export async function githubPrCreate(id: string, raw: unknown): Promise<PullCreateResult> {
  const input = parsePullInput(raw)
  const { gh } = await githubContext(id)
  await assertAssignable(gh, input.assignees)
  const st = await status(id)
  if (!st.branch) throw new Error('Sei su un HEAD staccato: passa a un ramo per aprire una pull request.')
  if (st.branch === input.base) throw new Error(`Sei già sul ramo di base «${input.base}».`)
  if (!st.upstream) throw new Error('Il ramo non è ancora pubblicato: fai Push e riprova.')
  if (st.ahead > 0)
    throw new Error(`Hai ${st.ahead} commit non pubblicati: fai Push per includerli nella pull request.`)
  return api.createPull(gh, st.branch, {
    ...input,
    body: closeIssueIn(st.branch, input.body),
  })
}

// ───────── Review di una pull request ─────────

export async function githubPullReview(id: string, number: unknown): Promise<PrReviewDetail> {
  return api.getPullReview((await githubContext(id)).gh, parseNumber(number))
}

/** Invia la review. Il commit su cui si commenta è quello attuale della PR (così le righe combaciano col diff mostrato). */
export async function githubPullReviewSubmit(id: string, raw: unknown, headSha: unknown): Promise<void> {
  const input = parseReviewInput(raw)
  const sha = typeof headSha === 'string' && /^[0-9a-f]{7,40}$/.test(headSha) ? headSha : ''
  await api.submitPullReview((await githubContext(id)).gh, input, sha)
}

export async function githubPullReply(
  id: string,
  number: unknown,
  commentId: unknown,
  body: unknown,
): Promise<PrReviewComment> {
  const text = typeof body === 'string' ? body.trim() : ''
  if (!text) throw new Error('Scrivi la risposta.')
  return api.replyToReviewComment(
    (await githubContext(id)).gh,
    parseNumber(number),
    parseNumber(commentId),
    text.slice(0, MAX_COMMENT),
  )
}

// ───────── Issue ─────────

export async function githubIssues(id: string, filter: unknown): Promise<GithubPage<GithubIssue>> {
  return api.listIssues((await githubContext(id)).gh, parseIssueFilter(filter))
}

export async function githubIssue(
  id: string,
  number: unknown,
): Promise<{ issue: GithubIssue; comments: GithubComment[] }> {
  return api.getIssue((await githubContext(id)).gh, parseNumber(number))
}

export async function githubIssueCreate(id: string, raw: unknown): Promise<GithubIssue> {
  return api.createIssue((await githubContext(id)).gh, parseIssueInput(raw))
}

export async function githubIssueState(id: string, number: unknown, state: unknown): Promise<GithubIssue> {
  if (state !== 'open' && state !== 'completed' && state !== 'not_planned')
    throw new Error('Stato non valido.')
  return api.setIssueState((await githubContext(id)).gh, parseNumber(number), state)
}

export async function githubIssueComment(id: string, number: unknown, body: unknown): Promise<GithubComment> {
  const text = typeof body === 'string' ? body.trim() : ''
  if (!text) throw new Error('Scrivi il commento.')
  return api.addComment((await githubContext(id)).gh, parseNumber(number), text.slice(0, 60_000))
}

/** La PR aperta del ramo corrente, o null se il ramo non ne ha una. Non scrive nulla su GitHub. */
export async function githubPrForBranch(id: string): Promise<GithubPull | null> {
  const { cwd, gh } = await githubContext(id)
  const branch = await currentBranch(cwd)
  if (!branch)
    throw new Error('La repo è su un commit staccato (HEAD): passa a un ramo per trovare la sua PR.')
  return api.findOpenPull(gh, branch)
}

/** Bozza di issue da un testo libero: all'AI va solo il testo scritto dall'utente e i nomi delle etichette. */
export async function githubIssueDraft(id: string, text: unknown): Promise<IssueDraft> {
  const input = typeof text === 'string' ? text.trim() : ''
  if (!input) throw new Error('Descrivi il problema o l’idea con qualche riga.')
  const { repo, gh } = await githubContext(id)
  if (repo.aiBlocked)
    throw new Error('Questa repo è segnata come «Non inviare all’AI»: puoi cambiarlo in Impostazioni → Git.')
  const labels = (await api.getMeta(gh)).labels.map((l) => l.name)
  const settings = await getStorage().readSettings()
  const { input: raw } = await callToolWith(
    ISSUE_SYSTEM,
    buildIssuePrompt({
      language: settings.git.commitLanguage,
      text: input.slice(0, 8000),
      labels,
    }),
    ISSUE_TOOL,
    2_000,
  )
  const draft = parseIssueDraft(raw, labels)
  if (!draft.title) throw new Error('L’AI non ha proposto un titolo: riprova.')
  return draft
}

// ───────── Release ─────────

export async function githubReleases(id: string, page: unknown): Promise<GithubPage<GithubRelease>> {
  const p = typeof page === 'number' && Number.isInteger(page) && page >= 1 && page <= 100 ? page : 1
  return api.listReleases((await githubContext(id)).gh, p)
}

export async function githubReleaseCreate(id: string, raw: unknown): Promise<GithubRelease> {
  return api.createRelease((await githubContext(id)).gh, parseReleaseInput(raw))
}

export async function githubReleaseUpdate(id: string, raw: unknown): Promise<GithubRelease> {
  return api.updateRelease((await githubContext(id)).gh, parseReleaseUpdate(raw))
}

export async function githubReleaseDelete(id: string, releaseId: unknown): Promise<void> {
  return api.deleteRelease((await githubContext(id)).gh, parseNumber(releaseId))
}

export async function githubReleaseNotes(id: string, raw: unknown): Promise<{ name: string; body: string }> {
  return api.generateReleaseNotes((await githubContext(id)).gh, parseNotesRequest(raw))
}

/** Riscrive le note per chi usa il prodotto: all'AI va solo il testo delle note, mai codice o diff. */
export async function githubReleaseRewrite(id: string, name: unknown, body: unknown): Promise<string> {
  const text = typeof body === 'string' ? body.trim() : ''
  if (!text) throw new Error('Scrivi o genera prima le note da riscrivere.')
  const { repo } = await githubContext(id)
  if (repo.aiBlocked)
    throw new Error('Questa repo è segnata come «Non inviare all’AI»: puoi cambiarlo in Impostazioni → Git.')
  const settings = await getStorage().readSettings()
  const { input } = await callToolWith(
    RELEASE_REWRITE_SYSTEM,
    buildReleaseRewritePrompt({
      language: settings.git.commitLanguage,
      name: typeof name === 'string' ? name.slice(0, 200) : '',
      body: text.slice(0, 20_000),
    }),
    RELEASE_REWRITE_TOOL,
    3_000,
  )
  const out = parseReleaseRewrite(input)
  if (!out) throw new Error('L’AI non ha restituito le note: riprova.')
  return out
}

// ───────── Actions ─────────

export async function githubWorkflows(id: string): Promise<ActionsWorkflow[]> {
  return api.listWorkflows((await githubContext(id)).gh)
}

export async function githubRuns(id: string, query: unknown) {
  const parsed = parseRunsQuery(query)
  return api.listRuns((await githubContext(id)).gh, parsed)
}

export async function githubJobs(id: string, runId: unknown): Promise<ActionsJob[]> {
  return api.listJobs((await githubContext(id)).gh, parseRunId(runId))
}

export async function githubJobLog(id: string, jobId: unknown): Promise<JobLog> {
  const raw = await api.jobLog((await githubContext(id)).gh, parseRunId(jobId))
  return parseLog(raw.text, raw.cut)
}

export async function githubRunControl(id: string, runId: unknown, action: unknown): Promise<void> {
  const verb = parseRunControl(action)
  await api.controlRun((await githubContext(id)).gh, parseRunId(runId), verb)
}

export async function githubDispatch(id: string, raw: unknown): Promise<void> {
  const request = parseDispatch(raw)
  await api.dispatchWorkflow((await githubContext(id)).gh, request)
}
