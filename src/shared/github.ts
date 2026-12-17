/** GitHub: URL dei remote, tipi dell'API, mapper robusti, validazioni e prompt per PR e issue. Codice puro. */
import type { AiDiffSummary } from './git-diff'

export interface GithubRemote {
  owner: string
  repo: string
}

const NAME = /^[A-Za-z0-9_.-]+$/

/** Estrae owner e repo da un indirizzo GitHub (https, ssh://, scp-like `git@github.com:o/r.git`); null se non è GitHub.com. */
export function parseGithubRemote(url: string): GithubRemote | null {
  const text = url.trim()
  let host = ''
  let pathPart = ''
  const scp = /^(?:[^@/\s]+@)?([^:/\s]+):(?!\/\/)([^\s]+)$/.exec(text)
  if (scp && !/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    host = scp[1] as string
    pathPart = scp[2] as string
  } else {
    try {
      const u = new URL(text)
      if (!['https:', 'http:', 'ssh:', 'git:'].includes(u.protocol)) return null
      host = u.hostname
      pathPart = u.pathname
    } catch {
      return null
    }
  }
  if (!/^(www\.)?github\.com$/i.test(host)) return null
  const parts = pathPart
    .replace(/^\/+/, '')
    .replace(/\/+$/, '')
    .replace(/\.git$/i, '')
    .split('/')
  if (parts.length !== 2) return null
  const [owner, repo] = parts as [string, string]
  return NAME.test(owner) && NAME.test(repo) && owner !== '.' && repo !== '.' ? { owner, repo } : null
}

/** Vero solo per pagine https di github.com: le sole che l'app apre nel browser. */
export function isGithubPageUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && /^(www\.)?github\.com$/i.test(u.hostname) && !u.username && !u.password
  } catch {
    return false
  }
}

/** Forma minima di un token: lo si controlla davvero con una chiamata all'API. */
export function validateTokenShape(token: unknown): string | null {
  if (typeof token !== 'string') return 'Incolla il token.'
  const t = token.trim()
  if (!t) return 'Incolla il token.'
  if (/\s/.test(t)) return 'Il token non può contenere spazi.'
  if (t.length < 20 || t.length > 255 || !/^[A-Za-z0-9_]+$/.test(t))
    return 'Non sembra un token di GitHub (di solito inizia con github_pat_ o ghp_).'
  return null
}

export interface GithubTokenStatus {
  /** `safeStorage` è disponibile: senza, il token non viene salvato. */
  available: boolean
  configured: boolean
  /** Utente a cui appartiene il token, se già verificato. */
  login: string | null
}

export interface GithubRepoInfo {
  fullName: string
  defaultBranch: string
  private: boolean
  url: string
  hasIssues: boolean
}

export interface GithubLabel {
  name: string
  color: string
}

export interface GithubMeta {
  labels: GithubLabel[]
  assignees: string[]
  milestones: { number: number; title: string }[]
}

export interface GithubPull {
  number: number
  title: string
  state: 'open' | 'closed' | 'merged'
  draft: boolean
  author: string
  /** Login degli assegnatari della PR. */
  assignees: string[]
  head: string
  base: string
  url: string
  updatedAt: string
}

export interface GithubIssue {
  number: number
  title: string
  state: 'open' | 'closed'
  stateReason: 'completed' | 'not_planned' | 'reopened' | null
  body: string
  author: string
  labels: GithubLabel[]
  assignees: string[]
  milestone: string | null
  comments: number
  url: string
  createdAt: string
  updatedAt: string
}

export interface GithubComment {
  id: number
  author: string
  body: string
  createdAt: string
}

export interface PullCreateInput {
  base: string
  title: string
  body: string
  draft: boolean
  labels: string[]
  reviewers: string[]
  assignees: string[]
}

export interface PullCreateResult {
  pull: GithubPull
  /** Cose non riuscite dopo la creazione (etichette, revisori): la PR esiste comunque. */
  warnings: string[]
}

export interface IssueCreateInput {
  title: string
  body: string
  labels: string[]
  assignees: string[]
  milestone: number | null
}

export type IssueStateFilter = 'open' | 'closed' | 'all'

export interface IssueFilter {
  state: IssueStateFilter
  label: string
  assignee: string
  text: string
  page: number
}

export interface GithubPage<T> {
  items: T[]
  hasMore: boolean
}

export const PAGE_SIZE = 30

// ───────── Mapper (l'API può omettere campi: mai eccezioni) ─────────

type Raw = Record<string, unknown>
const obj = (v: unknown): Raw => (v && typeof v === 'object' ? (v as Raw) : {})
const s = (v: unknown): string => (typeof v === 'string' ? v : '')
const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const login = (v: unknown): string => s(obj(v).login) || 'sconosciuto'
const names = (v: unknown): string[] => (Array.isArray(v) ? v.map(login) : [])

export function mapLabel(raw: unknown): GithubLabel {
  const o = obj(raw)
  return {
    name: s(o.name),
    color: /^[0-9a-f]{6}$/i.test(s(o.color)) ? s(o.color) : '888888',
  }
}

export function mapRepo(raw: unknown): GithubRepoInfo {
  const o = obj(raw)
  return {
    fullName: s(o.full_name),
    defaultBranch: s(o.default_branch) || 'main',
    private: o.private === true,
    url: s(o.html_url),
    hasIssues: o.has_issues !== false,
  }
}

export function mapPull(raw: unknown): GithubPull {
  const o = obj(raw)
  const state = o.merged_at ? 'merged' : o.state === 'closed' ? 'closed' : 'open'
  return {
    number: n(o.number),
    title: s(o.title),
    state,
    draft: o.draft === true,
    author: login(o.user),
    assignees: names(o.assignees),
    head: s(obj(o.head).ref),
    base: s(obj(o.base).ref),
    url: s(o.html_url),
    updatedAt: s(o.updated_at),
  }
}

export function mapIssue(raw: unknown): GithubIssue {
  const o = obj(raw)
  const reason = s(o.state_reason)
  return {
    number: n(o.number),
    title: s(o.title),
    state: o.state === 'closed' ? 'closed' : 'open',
    stateReason: reason === 'completed' || reason === 'not_planned' || reason === 'reopened' ? reason : null,
    body: s(o.body),
    author: login(o.user),
    labels: Array.isArray(o.labels) ? o.labels.map(mapLabel).filter((l) => l.name) : [],
    assignees: names(o.assignees),
    milestone: s(obj(o.milestone).title) || null,
    comments: n(o.comments),
    url: s(o.html_url),
    createdAt: s(o.created_at),
    updatedAt: s(o.updated_at),
  }
}

export function mapComment(raw: unknown): GithubComment {
  const o = obj(raw)
  return {
    id: n(o.id),
    author: login(o.user),
    body: s(o.body),
    createdAt: s(o.created_at),
  }
}

// ───────── Validazione degli input dell'utente ─────────

export const MAX_TITLE = 256
export const MAX_BODY = 60_000

const cleanList = (v: unknown, max = 50): string[] =>
  Array.isArray(v)
    ? [
        ...new Set(
          v.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim()),
        ),
      ].slice(0, max)
    : []

const BRANCH_REF = /^(?!-)(?!.*(\.\.|@\{|\s|[~^:?*[\\]))[^/]+(\/[^/]+)*$/

export function parseBaseBranch(raw: unknown): string {
  const base = s(raw).trim()
  if (!base || base.length > 250 || !BRANCH_REF.test(base) || base.endsWith('/') || base.endsWith('.lock'))
    throw new Error('Scegli il ramo di base.')
  return base
}

export function parsePullInput(raw: unknown): PullCreateInput {
  const o = obj(raw)
  const title = s(o.title).trim()
  const base = parseBaseBranch(o.base)
  if (!title) throw new Error('Scrivi il titolo della pull request.')
  if (title.length > MAX_TITLE) throw new Error(`Titolo troppo lungo (massimo ${MAX_TITLE} caratteri).`)
  return {
    base,
    title,
    body: s(o.body).slice(0, MAX_BODY),
    draft: o.draft === true,
    labels: cleanList(o.labels),
    reviewers: cleanList(o.reviewers),
    assignees: parseAssignees(o.assignees),
  }
}

/** Assegnatari: nomi utente GitHub validi, senza doppioni, al massimo 10. */
export function parseAssignees(raw: unknown): string[] {
  const logins = cleanList(raw, 10)
  if (logins.some((l) => !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(l)))
    throw new Error('Nome utente GitHub non valido tra gli assegnatari.')
  return logins
}

export function parseIssueInput(raw: unknown): IssueCreateInput {
  const o = obj(raw)
  const title = s(o.title).trim()
  if (!title) throw new Error('Scrivi il titolo dell’issue.')
  if (title.length > MAX_TITLE) throw new Error(`Titolo troppo lungo (massimo ${MAX_TITLE} caratteri).`)
  const milestone =
    typeof o.milestone === 'number' && Number.isInteger(o.milestone) && o.milestone > 0 ? o.milestone : null
  return {
    title,
    body: s(o.body).slice(0, MAX_BODY),
    labels: cleanList(o.labels),
    assignees: cleanList(o.assignees, 10),
    milestone,
  }
}

export function parseIssueFilter(raw: unknown): IssueFilter {
  const o = obj(raw)
  const state = o.state === 'closed' || o.state === 'all' ? o.state : 'open'
  const page =
    typeof o.page === 'number' && Number.isInteger(o.page) && o.page >= 1 && o.page <= 100 ? o.page : 1
  return {
    state,
    label: s(o.label).trim().slice(0, 100),
    assignee: s(o.assignee).trim().slice(0, 100),
    text: s(o.text).trim().slice(0, 200),
    page,
  }
}

export function parseNumber(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 1) throw new Error('Numero non valido.')
  return raw
}

// ───────── Bozza di PR con l'AI ─────────

export interface PrCommit {
  shortHash: string
  subject: string
  body: string
}

export interface PrPromptInput {
  language: 'it' | 'en'
  base: string
  head: string
  commits: PrCommit[]
  files: {
    path: string
    additions: number
    deletions: number
    truncated: boolean
  }[]
  omitted: string[]
  diff: string
  /** Contenuto di `.github/pull_request_template.md`, se la repo lo ha. */
  template: string | null
  /** Note dell'utente per questa repo. */
  instructions: string
}

export interface PrDraft {
  title: string
  body: string
  /** Osservazioni per chi apre la PR (test mancanti, parti poco chiare). */
  notes: string
}

/** Cosa verrebbe inviato all'AI per la PR, più i dati per decidere. */
export interface PrPreview extends AiDiffSummary {
  base: string
  head: string
  commits: number
  hasTemplate: boolean
  /** Il ramo ha un upstream e nessun commit da pubblicare: serve per creare la PR. */
  published: boolean
  unpushed: number
}

export const PR_SYSTEM =
  'Sei un esperto di Git e GitHub. Scrivi titoli e descrizioni di pull request chiari, fedeli ai commit e al diff: ' +
  'non inventare modifiche, test eseguiti o ticket che non compaiono. Usa lo strumento fornito.'

export function buildPrPrompt(i: PrPromptInput): string {
  const lang = i.language === 'it' ? 'italiano' : 'inglese'
  const lines: string[] = [
    `Scrivi titolo e descrizione per una pull request da «${i.head}» verso «${i.base}».`,
    '',
    'Regole:',
    `- Lingua: ${lang}.`,
    '- Titolo breve (al massimo 72 caratteri), senza punto finale; se i commit seguono le Conventional Commits usa lo stesso stile.',
    '- Descrizione in Markdown: cosa cambia e perché, come testarlo, note per chi revisiona. Non elencare i file uno a uno.',
    '- Non dichiarare di aver eseguito test o verifiche: scrivi come testare, non che è stato testato.',
    '- Non aggiungere firme né righe «Co-Authored-By».',
  ]
  if (i.template)
    lines.push(
      '',
      'La repo ha un modello di descrizione: segui le sue sezioni e compilale.',
      '```markdown',
      i.template.trimEnd(),
      '```',
    )
  if (i.instructions.trim())
    lines.push('', `Istruzioni dell'utente per questa repo:\n${i.instructions.trim()}`)
  lines.push('', `Commit (${i.commits.length}):`)
  for (const c of i.commits) {
    lines.push(`- ${c.shortHash} ${c.subject}`)
    const body = c.body.trim()
    if (body)
      lines.push(
        ...body
          .split('\n')
          .slice(0, 6)
          .map((l) => `    ${l}`),
      )
  }
  lines.push('', 'File inclusi:')
  for (const f of i.files)
    lines.push(`- ${f.path} (+${f.additions} −${f.deletions})${f.truncated ? ' [diff parziale]' : ''}`)
  if (i.omitted.length)
    lines.push('', `File non inviati (non rilevanti o riservati): ${i.omitted.join(', ')}`)
  lines.push('', 'Diff:', '```diff', i.diff.trimEnd(), '```')
  return lines.join('\n')
}

export function parsePrDraft(raw: unknown): PrDraft {
  const o = obj(raw)
  return {
    title: s(o.title).replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE),
    body: s(o.body)
      .replace(/^\s*co-authored-by:.*$/gim, '')
      .trim()
      .slice(0, MAX_BODY),
    notes: s(o.notes).trim().slice(0, 2000),
  }
}

// ───────── Bozza di issue con l'AI ─────────

export interface IssueDraft {
  title: string
  body: string
  /** Solo etichette che esistono nella repo. */
  labels: string[]
}

export const ISSUE_SYSTEM =
  'Sei un esperto di gestione di progetti software. Trasformi una descrizione libera in una issue GitHub chiara: ' +
  'titolo breve e specifico, corpo in Markdown con contesto, comportamento atteso e, se è un bug, passi per riprodurlo. ' +
  'Non inventare dettagli che l’utente non ha dato: se manca un’informazione, scrivilo come domanda aperta. Usa lo strumento fornito.'

export function buildIssuePrompt(i: { language: 'it' | 'en'; text: string; labels: string[] }): string {
  return [
    `Scrivi una issue in ${i.language === 'it' ? 'italiano' : 'inglese'} a partire da questo testo dell'utente.`,
    i.labels.length
      ? `Etichette disponibili nella repo (scegline al massimo 3, solo da questo elenco): ${i.labels.join(', ')}.`
      : 'La repo non ha etichette: lascia l’elenco vuoto.',
    '',
    'Testo:',
    '"""',
    i.text.trim(),
    '"""',
  ].join('\n')
}

export function parseIssueDraft(raw: unknown, availableLabels: string[]): IssueDraft {
  const o = obj(raw)
  const known = new Map(availableLabels.map((l) => [l.toLowerCase(), l]))
  const labels = cleanList(o.labels, 10)
    .map((l) => known.get(l.toLowerCase()))
    .filter((l): l is string => !!l)
    .slice(0, 3)
  return {
    title: s(o.title).replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE),
    body: s(o.body).trim().slice(0, MAX_BODY),
    labels,
  }
}

// ───────── Release su GitHub ─────────

export interface GithubRelease {
  id: number
  tag: string
  name: string
  body: string
  draft: boolean
  prerelease: boolean
  /** Ramo o commit da cui GitHub crea il tag, se non esiste ancora. */
  target: string
  author: string
  url: string
  createdAt: string
  publishedAt: string | null
}

export function mapRelease(raw: unknown): GithubRelease {
  const o = obj(raw)
  return {
    id: n(o.id),
    tag: s(o.tag_name),
    name: s(o.name),
    body: s(o.body),
    draft: o.draft === true,
    prerelease: o.prerelease === true,
    target: s(o.target_commitish),
    author: login(o.author),
    url: s(o.html_url),
    createdAt: s(o.created_at),
    publishedAt: s(o.published_at) || null,
  }
}

export interface ReleaseInput {
  tag: string
  name: string
  body: string
  /** Vuoto = ramo predefinito (conta solo se il tag non esiste ancora). */
  target: string
  draft: boolean
  prerelease: boolean
}

export interface ReleaseUpdateInput {
  id: number
  name: string
  body: string
  draft: boolean
  prerelease: boolean
}

export interface ReleaseNotesRequest {
  tag: string
  /** Tag precedente da cui contare le modifiche; vuoto = l'ultima release. */
  previousTag: string
  target: string
}

const TAG_NAME = /^[\w][\w./@+-]*$/

function cleanTag(raw: unknown, what: string, required: boolean): string {
  const v = s(raw).trim()
  if (!v) {
    if (required) throw new Error(`Scrivi ${what}.`)
    return ''
  }
  if (v.length > 200 || !TAG_NAME.test(v) || v.includes('..') || v.endsWith('.') || v.endsWith('/'))
    throw new Error(`${what[0]?.toUpperCase()}${what.slice(1)} non è valido.`)
  return v
}

export function parseReleaseInput(raw: unknown): ReleaseInput {
  const o = obj(raw)
  const tag = cleanTag(o.tag, 'il nome del tag', true)
  const name = s(o.name).trim().slice(0, MAX_TITLE)
  return {
    tag,
    name: name || tag,
    body: s(o.body).slice(0, MAX_BODY),
    target: cleanTag(o.target, 'il ramo di partenza', false),
    draft: o.draft === true,
    prerelease: o.prerelease === true,
  }
}

export function parseReleaseUpdate(raw: unknown): ReleaseUpdateInput {
  const o = obj(raw)
  const id = n(o.id)
  if (!Number.isInteger(id) || id <= 0) throw new Error('Release non valida.')
  const name = s(o.name).trim().slice(0, MAX_TITLE)
  if (!name) throw new Error('Scrivi il titolo della release.')
  return {
    id,
    name,
    body: s(o.body).slice(0, MAX_BODY),
    draft: o.draft === true,
    prerelease: o.prerelease === true,
  }
}

export function parseNotesRequest(raw: unknown): ReleaseNotesRequest {
  const o = obj(raw)
  const tag = cleanTag(o.tag, 'il nome del tag', true)
  const previousTag = cleanTag(o.previousTag, 'il tag precedente', false)
  if (previousTag && previousTag === tag) throw new Error('Il tag precedente deve essere diverso.')
  return {
    tag,
    previousTag,
    target: cleanTag(o.target, 'il ramo di partenza', false),
  }
}

export const RELEASE_REWRITE_SYSTEM =
  'Sei un technical writer. Riscrivi le note di una release software per chi usa il prodotto, non per chi lo sviluppa: ' +
  'raggruppa per tema (Novità, Miglioramenti, Correzioni), frasi brevi e concrete, niente hash di commit né gergo interno. ' +
  'Mantieni i link a pull request e issue e i nomi di chi ha contribuito. Non inventare cambiamenti che non compaiono nel testo. ' +
  'Usa lo strumento fornito.'

export function buildReleaseRewritePrompt(i: { language: 'it' | 'en'; name: string; body: string }): string {
  return [
    `Riscrivi in ${i.language === 'it' ? 'italiano' : 'inglese'} le note della release «${i.name}».`,
    '',
    'Note attuali:',
    '"""',
    i.body.trim(),
    '"""',
  ].join('\n')
}

export function parseReleaseRewrite(raw: unknown): string {
  return s(obj(raw).body).trim().slice(0, MAX_BODY)
}
