import {
  type ActionsJob,
  type ActionsRun,
  type ActionsWorkflow,
  type DispatchRequest,
  mapJob,
  mapRun,
  mapWorkflow,
  type RunControl,
} from '@shared/git-actions'
import {
  type GithubComment,
  type GithubIssue,
  type GithubMeta,
  type GithubPage,
  type GithubPull,
  type GithubRelease,
  type GithubRepoInfo,
  type IssueCreateInput,
  type IssueFilter,
  mapComment,
  mapIssue,
  mapLabel,
  mapPull,
  mapRelease,
  mapRepo,
  PAGE_SIZE,
  type PullCreateInput,
  type PullCreateResult,
  type ReleaseInput,
  type ReleaseNotesRequest,
  type ReleaseUpdateInput,
} from '@shared/github'
import { type GithubCreatedRepo, type GithubRepoCreateInput, mapCreatedRepo } from '@shared/github-create'
import {
  mapPrDetail,
  mapPrFile,
  mapReviewComment,
  type PrReviewComment,
  type PrReviewDetail,
  type ReviewSubmitInput,
  reviewRequestBody,
} from '@shared/pr-review'
import { explainNetworkError } from './http'

/** Client REST minimale di GitHub.com. Il token non compare mai in messaggi d'errore né nei log. */
export interface GhContext {
  token: string
  owner: string
  repo: string
}

const API = 'https://api.github.com'
const TIMEOUT_MS = 20_000

const text = (v: unknown): string => (typeof v === 'string' ? v : '')

/** Traduce gli errori dell'API in messaggi italiani con cosa fare. */
export function explainGithubError(status: number, body: unknown, headers: Headers): Error {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  const message = text(b.message)
  if (status === 401) return new Error('Token GitHub non valido o scaduto: aggiornalo in Impostazioni → Git.')
  if ((status === 403 || status === 429) && headers.get('x-ratelimit-remaining') === '0') {
    const reset = Number(headers.get('x-ratelimit-reset'))
    const when = reset
      ? ` Riprova alle ${new Date(reset * 1000).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}.`
      : ''
    return new Error(`Limite di richieste a GitHub raggiunto.${when}`)
  }
  if (status === 403)
    return new Error(
      `GitHub ha rifiutato l’operazione (${message || 'permessi insufficienti'}). Controlla che il token abbia i permessi su questa repo (Pull requests, Issues, Contents e, per le Actions, Actions in lettura e scrittura).`,
    )
  if (status === 404)
    return new Error(
      'Non trovato su GitHub. Se la repo è privata, controlla che il token vi abbia accesso (Contents e Metadata in lettura).',
    )
  if (status === 410) return new Error('Questa funzione è disattivata per la repo su GitHub.')
  if (status === 422) {
    const details = Array.isArray(b.errors)
      ? b.errors
          .map((e) =>
            e && typeof e === 'object'
              ? text((e as Record<string, unknown>).message) || text((e as Record<string, unknown>).code)
              : '',
          )
          .filter(Boolean)
          .join('; ')
      : ''
    return new Error(
      `GitHub non accetta i dati: ${[message, details].filter(Boolean).join(' — ') || 'controlla i campi'}.`,
    )
  }
  return new Error(`GitHub ha risposto con un errore ${status}${message ? `: ${message}` : ''}.`)
}

async function call(
  token: string,
  method: string,
  apiPath: string,
  body?: unknown,
): Promise<{ data: unknown; headers: Headers }> {
  let res: Response
  try {
    res = await fetch(`${API}${apiPath}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'DevHub',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (error) {
    throw explainNetworkError(error, TIMEOUT_MS / 1000)
  }
  let data: unknown = null
  const raw = await res.text()
  if (raw) {
    try {
      data = JSON.parse(raw)
    } catch {
      data = null
    }
  }
  if (!res.ok) throw explainGithubError(res.status, data, res.headers)
  return { data, headers: res.headers }
}

const repoPath = (c: GhContext) => `/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}`
const list = (data: unknown): unknown[] => (Array.isArray(data) ? data : [])

/** Verifica il token e restituisce il nome utente. */
export async function whoami(token: string): Promise<string> {
  const { data } = await call(token, 'GET', '/user')
  const login = text((data as Record<string, unknown> | null)?.login)
  if (!login) throw new Error('GitHub non ha restituito l’utente del token.')
  return login
}

/** Crea una repo vuota nell'account del token (`POST /user/repos`, senza README né licenza). */
export async function createUserRepo(
  token: string,
  input: GithubRepoCreateInput,
): Promise<GithubCreatedRepo> {
  const { data } = await call(token, 'POST', '/user/repos', {
    name: input.name,
    description: input.description || undefined,
    private: input.private,
    auto_init: false,
  })
  return mapCreatedRepo(data)
}

export async function getRepoInfo(c: GhContext): Promise<GithubRepoInfo> {
  return mapRepo((await call(c.token, 'GET', repoPath(c))).data)
}

export async function listPulls(
  c: GhContext,
  state: 'open' | 'closed' | 'all',
  page: number,
): Promise<GithubPage<GithubPull>> {
  const { data } = await call(
    c.token,
    'GET',
    `${repoPath(c)}/pulls?state=${state}&per_page=${PAGE_SIZE}&page=${page}&sort=updated&direction=desc`,
  )
  const items = list(data).map(mapPull)
  return { items, hasMore: items.length === PAGE_SIZE }
}

/** La PR aperta che ha questo ramo come sorgente nella repo, o null. Non scrive nulla. */
export async function findOpenPull(c: GhContext, branch: string): Promise<GithubPull | null> {
  const query = new URLSearchParams({
    state: 'open',
    head: `${c.owner}:${branch}`,
    per_page: '1',
  })
  const { data } = await call(c.token, 'GET', `${repoPath(c)}/pulls?${query.toString()}`)
  const first = list(data)[0]
  return first ? mapPull(first) : null
}

/** Crea la PR; etichette e revisori sono secondari: se falliscono la PR resta e si avvisa. */
export async function createPull(
  c: GhContext,
  head: string,
  input: PullCreateInput,
): Promise<PullCreateResult> {
  const { data } = await call(c.token, 'POST', `${repoPath(c)}/pulls`, {
    title: input.title,
    body: input.body,
    head,
    base: input.base,
    draft: input.draft,
  })
  const pull = mapPull(data)
  const warnings: string[] = []
  if (input.labels.length)
    await call(c.token, 'POST', `${repoPath(c)}/issues/${pull.number}/labels`, {
      labels: input.labels,
    }).catch((e) => warnings.push(`Etichette non applicate: ${e instanceof Error ? e.message : e}`))
  if (input.reviewers.length)
    await call(c.token, 'POST', `${repoPath(c)}/pulls/${pull.number}/requested_reviewers`, {
      reviewers: input.reviewers,
    }).catch((e) => warnings.push(`Revisori non aggiunti: ${e instanceof Error ? e.message : e}`))
  if (input.assignees.length)
    await call(c.token, 'POST', `${repoPath(c)}/issues/${pull.number}/assignees`, {
      assignees: input.assignees,
    }).catch((e) => warnings.push(`Assegnatari non impostati: ${e instanceof Error ? e.message : e}`))
  return { pull, warnings }
}

/** Imposta gli assegnatari di una PR: sostituisce la lista intera (PATCH sull'issue della PR). */
export async function setPullAssignees(c: GhContext, number: number, assignees: string[]): Promise<void> {
  await call(c.token, 'PATCH', `${repoPath(c)}/issues/${number}`, {
    assignees,
  })
}

export async function getMeta(c: GhContext): Promise<GithubMeta> {
  const [labels, assignees, milestones] = await Promise.all([
    call(c.token, 'GET', `${repoPath(c)}/labels?per_page=100`),
    call(c.token, 'GET', `${repoPath(c)}/assignees?per_page=100`).catch(() => ({
      data: [],
    })),
    call(c.token, 'GET', `${repoPath(c)}/milestones?state=open&per_page=50`).catch(() => ({ data: [] })),
  ])
  return {
    labels: list(labels.data)
      .map(mapLabel)
      .filter((l) => l.name),
    assignees: list(assignees.data)
      .map((u) => text((u as Record<string, unknown>)?.login))
      .filter(Boolean),
    milestones: list(milestones.data).map((m) => {
      const o = (m && typeof m === 'object' ? m : {}) as Record<string, unknown>
      return {
        number: typeof o.number === 'number' ? o.number : 0,
        title: text(o.title),
      }
    }),
  }
}

/** Elenco delle issue (le PR, che l'API mescola alle issue, vengono tolte). Con un testo si usa la ricerca. */
export async function listIssues(c: GhContext, f: IssueFilter): Promise<GithubPage<GithubIssue>> {
  if (f.text) {
    const q = [
      `repo:${c.owner}/${c.repo}`,
      'is:issue',
      f.state === 'all' ? '' : `is:${f.state}`,
      f.label ? `label:"${f.label.replace(/"/g, '')}"` : '',
      f.assignee ? `assignee:${f.assignee}` : '',
      f.text,
    ]
      .filter(Boolean)
      .join(' ')
    const { data } = await call(
      c.token,
      'GET',
      `/search/issues?q=${encodeURIComponent(q)}&per_page=${PAGE_SIZE}&page=${f.page}&sort=updated&order=desc`,
    )
    const items = list((data as Record<string, unknown> | null)?.items).map(mapIssue)
    return { items, hasMore: items.length === PAGE_SIZE }
  }
  const params = new URLSearchParams({
    state: f.state,
    per_page: String(PAGE_SIZE),
    page: String(f.page),
    sort: 'updated',
    direction: 'desc',
  })
  if (f.label) params.set('labels', f.label)
  if (f.assignee) params.set('assignee', f.assignee)
  const { data } = await call(c.token, 'GET', `${repoPath(c)}/issues?${params}`)
  const rows = list(data)
  const items = rows.filter((r) => !(r as Record<string, unknown>)?.pull_request).map(mapIssue)
  return { items, hasMore: rows.length === PAGE_SIZE }
}

export async function getIssue(
  c: GhContext,
  number: number,
): Promise<{ issue: GithubIssue; comments: GithubComment[] }> {
  const [issue, comments] = await Promise.all([
    call(c.token, 'GET', `${repoPath(c)}/issues/${number}`),
    call(c.token, 'GET', `${repoPath(c)}/issues/${number}/comments?per_page=100`),
  ])
  return {
    issue: mapIssue(issue.data),
    comments: list(comments.data).map(mapComment),
  }
}

export async function createIssue(c: GhContext, input: IssueCreateInput): Promise<GithubIssue> {
  const { data } = await call(c.token, 'POST', `${repoPath(c)}/issues`, {
    title: input.title,
    body: input.body,
    labels: input.labels,
    assignees: input.assignees,
    ...(input.milestone ? { milestone: input.milestone } : {}),
  })
  return mapIssue(data)
}

export async function setIssueState(
  c: GhContext,
  number: number,
  state: 'open' | 'completed' | 'not_planned',
): Promise<GithubIssue> {
  const body =
    state === 'open' ? { state: 'open', state_reason: 'reopened' } : { state: 'closed', state_reason: state }
  return mapIssue((await call(c.token, 'PATCH', `${repoPath(c)}/issues/${number}`, body)).data)
}

export async function addComment(c: GhContext, number: number, body: string): Promise<GithubComment> {
  return mapComment(
    (
      await call(c.token, 'POST', `${repoPath(c)}/issues/${number}/comments`, {
        body,
      })
    ).data,
  )
}

// ───────── Review di una pull request ─────────

const REVIEW_PAGES = 5

/** Tutte le pagine (100 per pagina, al massimo `REVIEW_PAGES`) di un elenco di GitHub. */
async function allPages(c: GhContext, apiPath: string): Promise<unknown[]> {
  const out: unknown[] = []
  for (let page = 1; page <= REVIEW_PAGES; page++) {
    const { data } = await call(
      c.token,
      'GET',
      `${apiPath}${apiPath.includes('?') ? '&' : '?'}per_page=100&page=${page}`,
    )
    const items = list(data)
    out.push(...items)
    if (items.length < 100) break
  }
  return out
}

/** Dettaglio della PR con i file (e i loro diff) e i commenti sulle righe. */
export async function getPullReview(c: GhContext, number: number): Promise<PrReviewDetail> {
  const base = `${repoPath(c)}/pulls/${number}`
  const [pull, files, comments] = await Promise.all([
    call(c.token, 'GET', base),
    allPages(c, `${base}/files`),
    allPages(c, `${base}/comments`),
  ])
  return mapPrDetail(pull.data, files.map(mapPrFile), comments.map(mapReviewComment))
}

/** Invia la review: commenti in sospeso + esito (commenta, approva, richiedi modifiche) in un'unica richiesta. */
export async function submitPullReview(
  c: GhContext,
  input: ReviewSubmitInput,
  headSha: string,
): Promise<void> {
  await call(
    c.token,
    'POST',
    `${repoPath(c)}/pulls/${input.number}/reviews`,
    reviewRequestBody(input, headSha),
  )
}

export async function replyToReviewComment(
  c: GhContext,
  number: number,
  commentId: number,
  body: string,
): Promise<PrReviewComment> {
  return mapReviewComment(
    (await call(c.token, 'POST', `${repoPath(c)}/pulls/${number}/comments/${commentId}/replies`, { body }))
      .data,
  )
}

// ───────── Release ─────────

export async function listReleases(c: GhContext, page: number): Promise<GithubPage<GithubRelease>> {
  const { data } = await call(c.token, 'GET', `${repoPath(c)}/releases?per_page=${PAGE_SIZE}&page=${page}`)
  const items = list(data).map(mapRelease)
  return { items, hasMore: items.length === PAGE_SIZE }
}

export async function createRelease(c: GhContext, input: ReleaseInput): Promise<GithubRelease> {
  const { data } = await call(c.token, 'POST', `${repoPath(c)}/releases`, {
    tag_name: input.tag,
    name: input.name,
    body: input.body,
    draft: input.draft,
    prerelease: input.prerelease,
    ...(input.target ? { target_commitish: input.target } : {}),
  })
  return mapRelease(data)
}

export async function updateRelease(c: GhContext, input: ReleaseUpdateInput): Promise<GithubRelease> {
  const { data } = await call(c.token, 'PATCH', `${repoPath(c)}/releases/${input.id}`, {
    name: input.name,
    body: input.body,
    draft: input.draft,
    prerelease: input.prerelease,
  })
  return mapRelease(data)
}

/** Elimina la release; il tag resta dov'è. */
export async function deleteRelease(c: GhContext, id: number): Promise<void> {
  await call(c.token, 'DELETE', `${repoPath(c)}/releases/${id}`)
}

/** Note generate da GitHub (PR unite e contributori) tra due tag. */
export async function generateReleaseNotes(
  c: GhContext,
  req: ReleaseNotesRequest,
): Promise<{ name: string; body: string }> {
  const { data } = await call(c.token, 'POST', `${repoPath(c)}/releases/generate-notes`, {
    tag_name: req.tag,
    ...(req.target ? { target_commitish: req.target } : {}),
    ...(req.previousTag ? { previous_tag_name: req.previousTag } : {}),
  })
  const o = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>
  return { name: text(o.name), body: text(o.body) }
}

// ───────── Actions ─────────

const MAX_LOG_BYTES = 4 * 1024 * 1024

const field = (data: unknown, key: string): unknown =>
  data && typeof data === 'object' ? (data as Record<string, unknown>)[key] : undefined

export async function listWorkflows(c: GhContext): Promise<ActionsWorkflow[]> {
  const { data } = await call(c.token, 'GET', `${repoPath(c)}/actions/workflows?per_page=100`)
  return list(field(data, 'workflows')).map(mapWorkflow)
}

export async function listRuns(
  c: GhContext,
  q: { workflowId: number; branch: string; page: number },
): Promise<{ items: ActionsRun[]; hasMore: boolean }> {
  const base = q.workflowId ? `actions/workflows/${q.workflowId}/runs` : 'actions/runs'
  const params = new URLSearchParams({ per_page: '30', page: String(q.page) })
  if (q.branch) params.set('branch', q.branch)
  const { data } = await call(c.token, 'GET', `${repoPath(c)}/${base}?${params}`)
  const items = list(field(data, 'workflow_runs')).map(mapRun)
  return {
    items,
    hasMore: q.page * 30 < Number(field(data, 'total_count') ?? 0),
  }
}

export async function listJobs(c: GhContext, runId: number): Promise<ActionsJob[]> {
  const { data } = await call(c.token, 'GET', `${repoPath(c)}/actions/runs/${runId}/jobs?per_page=100`)
  return list(field(data, 'jobs')).map(mapJob)
}

/** Le ultime `MAX_LOG_BYTES` della risposta: gli errori stanno in fondo. */
async function tail(res: Response): Promise<{ text: string; cut: boolean }> {
  const chunks: Uint8Array[] = []
  let size = 0
  let cut = false
  for await (const chunk of (res.body ?? []) as AsyncIterable<Uint8Array>) {
    chunks.push(chunk)
    size += chunk.length
    while (chunks.length > 1 && size - (chunks[0] as Uint8Array).length >= MAX_LOG_BYTES) {
      size -= (chunks.shift() as Uint8Array).length
      cut = true
    }
  }
  const all = Buffer.concat(chunks)
  return {
    text: all.subarray(-MAX_LOG_BYTES).toString('utf-8'),
    cut: cut || all.length > MAX_LOG_BYTES,
  }
}

/**
 * Il log di un job: l'API risponde con un indirizzo temporaneo, che si scarica a parte e senza token.
 */
export async function jobLog(c: GhContext, jobId: number): Promise<{ text: string; cut: boolean }> {
  const timeout = 60_000
  let res: Response
  try {
    res = await fetch(`${API}${repoPath(c)}/actions/jobs/${jobId}/logs`, {
      headers: {
        Authorization: `Bearer ${c.token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'DevHub',
      },
      redirect: 'manual',
      signal: AbortSignal.timeout(timeout),
    })
    const location = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null
    if (location) {
      if (new URL(location).protocol !== 'https:') throw new Error('Indirizzo del log non valido.')
      res = await fetch(location, { signal: AbortSignal.timeout(timeout) })
    }
    if (res.ok) return await tail(res)
  } catch (error) {
    if (error instanceof Error && error.message === 'Indirizzo del log non valido.') throw error
    throw explainNetworkError(error, timeout / 1000)
  }
  if (res.status === 404 || res.status === 410)
    throw new Error('Il log non è disponibile: il job non è ancora finito, oppure il log è scaduto.')
  throw explainGithubError(res.status, null, res.headers)
}

export async function controlRun(c: GhContext, runId: number, action: RunControl): Promise<void> {
  const verb = action === 'cancel' ? 'cancel' : action === 'rerun' ? 'rerun' : 'rerun-failed-jobs'
  await call(c.token, 'POST', `${repoPath(c)}/actions/runs/${runId}/${verb}`)
}

export async function dispatchWorkflow(c: GhContext, r: DispatchRequest): Promise<void> {
  await call(c.token, 'POST', `${repoPath(c)}/actions/workflows/${r.workflowId}/dispatches`, {
    ref: r.ref,
    inputs: r.inputs,
  })
}
