/** Tipi e funzioni pure della sezione Git (nessun accesso a disco o processi). */

import { normalizePullStrategy, type PullStrategy } from './git-branch'
import { normalizeSecretAllow, type SecretFinding } from './git-diff'

import { normalizeScaffold, type ScaffoldOptions } from './git-scaffold'

export type HookStage = 'preCommit' | 'commitMsg' | 'prePush'

/** Un comando che Dev Hub esegue prima di committare o pushare (scelto dall'utente, mai dall'AI). */
export interface HookCommand {
  id: string
  label: string
  /** Riga di comando eseguita in una shell nella radice della repo. In `commitMsg` `{msgFile}` è il file del messaggio. */
  command: string
  enabled: boolean
  /** Se fallisce ferma l'operazione; altrimenti è solo un avviso. */
  blocking: boolean
  timeoutSec: number
}

export type GitHooks = Record<HookStage, HookCommand[]>

export const HOOK_STAGES: { id: HookStage; label: string; text: string }[] = [
  {
    id: 'preCommit',
    label: 'pre-commit',
    text: 'Prima di creare il commit (es. lint, test).',
  },
  {
    id: 'commitMsg',
    label: 'commit-msg',
    text: 'Dopo aver scritto il messaggio: usa {msgFile} per il file che lo contiene.',
  },
  {
    id: 'prePush',
    label: 'pre-push',
    text: 'Prima di inviare i commit al remoto.',
  },
]

export const HOOK_DEFAULT_TIMEOUT = 120
/** Limiti di tempo selezionabili per un hook (secondi); 0 = nessun limite. */
export const HOOK_TIMEOUTS = [30, 60, 120, 300, 600, 900, 1800, 0] as const
/** Valore non nullo più alto selezionabile: oltre questo il limite resta a questo valore. */
const HOOK_LONGEST_TIMEOUT = 1800

/** Testo del limite di tempo nella scelta (come per gli snippet). */
export const hookTimeoutLabel = (sec: number): string =>
  sec === 0 ? 'Nessun limite' : sec < 60 ? `${sec} secondi` : sec < 3600 ? `${sec / 60} min` : '1 ora'

/**
 * Porta un tempo salvato al limite selezionabile più vicino per eccesso (0 = nessun limite).
 * Valori più alti del massimo restano al massimo; un valore non valido torna al predefinito.
 */
export function hookTimeoutSec(sec: number): number {
  if (!Number.isFinite(sec)) return HOOK_DEFAULT_TIMEOUT
  if (sec === 0) return 0
  return HOOK_TIMEOUTS.find((t) => t > 0 && t >= sec) ?? HOOK_LONGEST_TIMEOUT
}
export const MAX_HOOK_COMMANDS = 20
export const MAX_HOOK_COMMAND_LENGTH = 1000

export interface GitRepo {
  id: string
  name: string
  /** Radice della repo, assoluta. */
  path: string
  lastOpenedAt: string | null
  /** Descrizione libera, per ritrovare la repo nell'elenco. */
  description: string
  /** Etichette per raggruppare e filtrare le repo. */
  tags: string[]
  /** Progetto a cui si riferisce la repo (come «Progetti e task»), o `null`. */
  projectId: string | null
  /** Se vero, nessun dato di questa repo viene mai inviato all'AI (progetti dei clienti). */
  aiBlocked: boolean
  /** Note per l'AI quando scrive i messaggi di commit (lingua, ambiti ammessi, ticket…). */
  commitInstructions: string
  /** Glob in più (oltre a quelli predefiniti) dei file da non inviare mai all'AI. */
  aiExclude: string[]
  /** Impronte delle righe segnalate come segreto che l'utente ha indicato come falsi positivi. */
  secretAllow: string[]
  /** Come si aggiorna il ramo con «Pull». */
  pullStrategy: PullStrategy
  /** Rami su cui il push diretto è vietato: si passa da una pull request. */
  pushBlockedBranches: string[]
  hooks: GitHooks
  /** Impronta dei comandi degli hook approvata dall'utente: se non coincide, vanno riconfermati. */
  hooksTrust: string
  createdAt: string
  updatedAt: string
}

/** README della repo, per leggerlo senza uscire da Dev Hub. */
export interface RepoReadme {
  name: string
  content: string
  /** Il file era più grande del limite: è mostrata solo la parte iniziale. */
  truncated: boolean
  /** Markdown (.md, .markdown, .mdx o senza estensione) oppure testo semplice. */
  markdown: boolean
}

export const MAX_README_BYTES = 512 * 1024

/** Il file README da mostrare tra i nomi della cartella radice (preferisce Markdown); null se manca. */
export function pickReadme(names: string[]): string | null {
  const rank = (n: string): number => {
    const m = /^readme(?:\.([a-z]+))?$/i.exec(n)
    if (!m) return -1
    const ext = (m[1] ?? '').toLowerCase()
    const order = ['md', 'markdown', 'mdx', '', 'txt', 'rst', 'adoc']
    const i = order.indexOf(ext)
    return i === -1 ? -1 : order.length - i
  }
  const best = names
    .map((n) => ({ n, r: rank(n) }))
    .filter((x) => x.r > 0)
    .sort((a, b) => b.r - a.r || a.n.localeCompare(b.n))[0]
  return best?.n ?? null
}

export const isMarkdownName = (name: string): boolean => /^readme(\.(md|markdown|mdx))?$/i.test(name)

export const MAX_REPO_NAME = 100
export const MAX_COMMIT_INSTRUCTIONS = 2000
export const MAX_AI_EXCLUDES = 50
export const MAX_DESCRIPTION = 300
export const MAX_TAGS = 10
export const MAX_TAG_LENGTH = 30

/** Tag puliti: senza `#` iniziali né spazi doppi, senza doppioni (maiuscole ignorate), limitati in numero e lunghezza. */
export function normalizeTags(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(/[,\n]/) : []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of list) {
    if (typeof item !== 'string') continue
    const tag = item.trim().replace(/^#+/, '').replace(/\s+/g, ' ').trim().slice(0, MAX_TAG_LENGTH).trim()
    const key = tag.toLowerCase()
    if (!tag || seen.has(key)) continue
    seen.add(key)
    out.push(tag)
    if (out.length === MAX_TAGS) break
  }
  return out
}

/** Tutti i tag usati nell'elenco, in ordine alfabetico, con quante repo li usano. */
export function tagCounts(repos: GitRepo[]): { tag: string; count: number }[] {
  const map = new Map<string, { tag: string; count: number }>()
  for (const r of repos)
    for (const tag of r.tags) {
      const entry = map.get(tag.toLowerCase())
      if (entry) entry.count++
      else map.set(tag.toLowerCase(), { tag, count: 1 })
    }
  return [...map.values()].sort((a, b) => a.tag.localeCompare(b.tag, 'it'))
}

/** Filtra per testo (nome, percorso, descrizione, tag: tutte le parole devono comparire) e per tag. */
export function filterRepos(repos: GitRepo[], query: string, tag: string | null): GitRepo[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const wanted = tag?.toLowerCase() ?? null
  return repos.filter((r) => {
    if (wanted && !r.tags.some((t) => t.toLowerCase() === wanted)) return false
    const hay = `${r.name} ${r.path} ${r.description} ${r.tags.join(' ')}`.toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}

/** Elenco di glob ripulito: niente vuoti né doppioni, lunghezze limitate. */
export function normalizeGlobs(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const out: string[] = []
  for (const item of raw) {
    const g = typeof item === 'string' ? item.trim().slice(0, 200) : ''
    if (g && !out.includes(g)) out.push(g)
  }
  return out.slice(0, MAX_AI_EXCLUDES)
}

/** Impostazioni generali della sezione Git (Impostazioni → Git). */
export interface GitSettings {
  /** Lingua dei messaggi di commit proposti. */
  commitLanguage: 'it' | 'en'
  /** Controlla che i messaggi seguano le Conventional Commits. */
  verifyConventional: boolean
  /** Cartella in cui «Clona» crea le nuove repo; vuota = chiedere ogni volta. */
  cloneDir: string
}

export const DEFAULT_GIT_SETTINGS: GitSettings = {
  commitLanguage: 'it',
  verifyConventional: true,
  cloneDir: '',
}

export function normalizeGitSettings(raw: Partial<GitSettings> | undefined): GitSettings {
  return {
    commitLanguage: raw?.commitLanguage === 'en' ? 'en' : 'it',
    verifyConventional: raw?.verifyConventional !== false,
    cloneDir: typeof raw?.cloneDir === 'string' ? raw.cloneDir.trim().slice(0, 500) : '',
  }
}

/** Richiesta di clonazione: la cartella finale è `parentDir/name`. */
export interface CloneRequest {
  url: string
  parentDir: string
  name: string
  runId: string
}

/** Richiesta di nuova repo: la cartella finale è `parentDir/name`. Nome, email e remote sono facoltativi. */
export interface InitRequest {
  parentDir: string
  name: string
  /** Ramo iniziale. */
  branch: string
  userName: string
  userEmail: string
  /** Indirizzo di `origin`, se già noto. */
  remoteUrl: string
  /** Progetto Vite da creare e installare con pnpm; null = cartella vuota. */
  scaffold: ScaffoldOptions | null
  /** Per l'output in diretta dell'installazione. */
  runId: string
}

/** Esito della creazione: la repo e gli avvisi (es. installazione non riuscita). */
export interface InitResult {
  repo: GitRepo
  warnings: string[]
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Errore in italiano se la richiesta non è valida (nome e email vanno insieme), altrimenti null. */
export function validateInitRequest(r: InitRequest): string | null {
  if (!r.parentDir || !/^([a-zA-Z]:[\\/]|\/|\\\\)/.test(r.parentDir))
    return 'Scegli la cartella in cui creare la repo.'
  const nameError = validateFolderName(r.name)
  if (nameError) return nameError
  const branch = r.branch.trim()
  if (!branch || /[\s~^:?*[\\]|\.\.|@\{|^-|\/$|\.lock$|^\.|\.$/.test(branch))
    return 'Il nome del ramo iniziale non è valido.'
  const hasName = r.userName.trim() !== ''
  const hasEmail = r.userEmail.trim() !== ''
  if (hasName !== hasEmail) return 'Per le impostazioni dell’autore servono sia il nome sia l’email.'
  if (hasEmail && !EMAIL_PATTERN.test(r.userEmail.trim())) return 'L’email non è valida.'
  if (/[\r\n\0]/.test(r.userName)) return 'Il nome dell’autore non è valido.'
  if (r.remoteUrl.trim()) return validateCloneUrl(r.remoteUrl)
  return null
}

/** Ripulisce la richiesta ricevuta dal renderer. */
export function parseInitRequest(raw: unknown): InitRequest {
  const i = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const s = (v: unknown, max = 300) => (typeof v === 'string' ? v.slice(0, max) : '')
  return {
    parentDir: s(i.parentDir, 1000),
    name: s(i.name, 200),
    branch: s(i.branch, 100) || 'main',
    userName: s(i.userName, 200).trim(),
    userEmail: s(i.userEmail, 200).trim(),
    remoteUrl: s(i.remoteUrl, 500).trim(),
    scaffold: normalizeScaffold(i.scaffold),
    runId: s(i.runId, 100),
  }
}

/** Errore in italiano se l'indirizzo non è clonabile, altrimenti null. Niente `ext::`, `file:` o opzioni. */
export function validateCloneUrl(raw: string): string | null {
  const url = raw.trim()
  if (!url) return 'Inserisci l’indirizzo della repo.'
  if (/\s/.test(url)) return 'L’indirizzo non può contenere spazi.'
  if (/^(https?|ssh|git):\/\/[^/\s@]*@?[^/\s]+\/.+/i.test(url)) return null
  if (/^[\w.-]+@[\w.-]+:[^\s]+$/.test(url)) return null
  if (/^file:\/\/\/?.+/i.test(url)) return null
  return 'Indirizzo non valido: usa https://…, ssh://… oppure utente@host:percorso.'
}

/** Nome della cartella ricavato dall'indirizzo (`…/dev-hub.git` → `dev-hub`). */
export function repoNameFromUrl(raw: string): string {
  const last =
    raw
      .trim()
      .replace(/[/\\]+$/, '')
      .split(/[/:]/)
      .pop() ?? ''
  return last.replace(/\.git$/i, '')
}

/** Errore in italiano se il nome non è una cartella semplice (niente percorsi, niente caratteri vietati su Windows). */
export function validateFolderName(name: string): string | null {
  if (!name.trim()) return 'Indica il nome della cartella.'
  if (
    name === '.' ||
    name === '..' ||
    /[\\/:*?"<>|]/.test(name) ||
    name !== name.trim() ||
    /[. ]$/.test(name)
  )
    return 'Il nome della cartella contiene caratteri non validi.'
  if (name.length > 100) return 'Il nome della cartella è troppo lungo.'
  return null
}

export function emptyHooks(): GitHooks {
  return { preCommit: [], commitMsg: [], prePush: [] }
}

export function normalizeHook(raw: Partial<HookCommand>): HookCommand {
  const timeout =
    typeof raw.timeoutSec === 'number' && Number.isFinite(raw.timeoutSec)
      ? raw.timeoutSec
      : HOOK_DEFAULT_TIMEOUT
  return {
    id: text(raw.id, '') || crypto.randomUUID(),
    label: text(raw.label, '').slice(0, 60),
    command: text(raw.command, '').slice(0, MAX_HOOK_COMMAND_LENGTH),
    enabled: raw.enabled !== false,
    blocking: raw.blocking !== false,
    timeoutSec: hookTimeoutSec(Math.round(timeout)),
  }
}

export function normalizeHooks(
  raw: Partial<Record<HookStage, Partial<HookCommand>[]>> | undefined,
): GitHooks {
  const list = (v: unknown) =>
    (Array.isArray(v) ? (v as Partial<HookCommand>[]) : [])
      .slice(0, MAX_HOOK_COMMANDS)
      .map(normalizeHook)
      .filter((h) => h.command.trim())
  return {
    preCommit: list(raw?.preCommit),
    commitMsg: list(raw?.commitMsg),
    prePush: list(raw?.prePush),
  }
}

/** Impronta (FNV-1a) dei comandi: serve a riconoscere quando cambiano senza che l'utente li abbia rivisti. */
export function hooksHash(hooks: GitHooks): string {
  const source = HOOK_STAGES.flatMap(({ id }) =>
    hooks[id].filter((h) => h.enabled).map((h) => `${id}\u0000${h.command}\u0000${h.timeoutSec}`),
  ).join('\u0001')
  let hash = 0x811c9dc5
  for (let i = 0; i < source.length; i++) {
    hash ^= source.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return source ? hash.toString(16).padStart(8, '0') : ''
}

/** Vero se ci sono comandi attivi che l'utente non ha ancora approvato. */
export function hooksNeedTrust(repo: Pick<GitRepo, 'hooks' | 'hooksTrust'>): boolean {
  const hash = hooksHash(repo.hooks)
  return hash !== '' && hash !== repo.hooksTrust
}

const text = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback)

export const MAX_PUSH_BLOCKED = 100

/** Nomi di rami unici e senza spazi, come li ha scelti l'utente; i valori scartati spariscono. */
export function normalizeBranchNames(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const out: string[] = []
  for (const v of raw) {
    if (typeof v !== 'string') continue
    const name = v.trim()
    if (name && name.length <= 200 && !/\s/.test(name) && !out.includes(name)) out.push(name)
    if (out.length >= MAX_PUSH_BLOCKED) break
  }
  return out
}

/** File vecchi o modificati a mano: i campi mancanti o sbagliati tornano ai valori predefiniti. */
export function normalizeGitRepo(raw: Partial<GitRepo>): GitRepo {
  const created = text(raw.createdAt, new Date(0).toISOString())
  const path = text(raw.path, '')
  return {
    id: text(raw.id, ''),
    name: (text(raw.name, '').trim() || baseName(path) || 'Repo').slice(0, MAX_REPO_NAME),
    path,
    lastOpenedAt: typeof raw.lastOpenedAt === 'string' ? raw.lastOpenedAt : null,
    description: text(raw.description, '').trim().slice(0, MAX_DESCRIPTION),
    tags: normalizeTags(raw.tags),
    projectId: typeof raw.projectId === 'string' && raw.projectId ? raw.projectId : null,
    aiBlocked: raw.aiBlocked === true,
    commitInstructions: text(raw.commitInstructions, '').trim().slice(0, MAX_COMMIT_INSTRUCTIONS),
    aiExclude: normalizeGlobs(raw.aiExclude),
    secretAllow: normalizeSecretAllow(raw.secretAllow),
    pullStrategy: normalizePullStrategy(raw.pullStrategy),
    pushBlockedBranches: normalizeBranchNames(raw.pushBlockedBranches),
    hooks: normalizeHooks(raw.hooks),
    hooksTrust: text(raw.hooksTrust, ''),
    createdAt: created,
    updatedAt: text(raw.updatedAt, created),
  }
}

export function newGitRepo(path: string, now: Date, name = ''): GitRepo {
  const at = now.toISOString()
  return normalizeGitRepo({
    id: crypto.randomUUID(),
    name,
    path,
    lastOpenedAt: null,
    description: '',
    tags: [],
    projectId: null,
    aiBlocked: false,
    commitInstructions: '',
    aiExclude: [],
    secretAllow: [],
    pullStrategy: 'ff-only',
    pushBlockedBranches: [],
    hooks: emptyHooks(),
    hooksTrust: '',
    createdAt: at,
    updatedAt: at,
  })
}

/** Ultimo segmento di un percorso Windows o POSIX. */
export function baseName(path: string): string {
  const parts = path.split(/[\\/]+/).filter(Boolean)
  return parts[parts.length - 1] ?? ''
}

/** Chiave per riconoscere la stessa cartella scritta in modi diversi (maiuscole, `\` e `/`). */
/** La repo che contiene la cartella (la stessa o una sua sottocartella); con più candidate la più interna. */
export function repoForFolder<T extends { path: string }>(repos: T[], folder: string): T | null {
  const key = pathKey(folder)
  if (!key) return null
  let best: T | null = null
  for (const r of repos) {
    const p = pathKey(r.path)
    if ((key === p || key.startsWith(`${p}/`)) && (!best || p.length > pathKey(best.path).length)) best = r
  }
  return best
}

export function pathKey(path: string): string {
  return path
    .replace(/[\\/]+/g, '/')
    .replace(/\/$/, '')
    .toLowerCase()
}

export type FileState = 'modified' | 'added' | 'deleted' | 'renamed' | 'copied' | 'typechange' | 'untracked'

export interface FileChange {
  path: string
  /** Percorso precedente (solo per rinominati e copiati). */
  origPath?: string
  /** Stato in stage; null se il file non è in stage. */
  index: FileState | null
  /** Stato nell'albero di lavoro; null se uguale all'indice. */
  worktree: FileState | null
  conflict: boolean
}

export type GitOperation = 'merge' | 'rebase' | 'cherry-pick' | 'revert'

export interface GitStatus {
  /** Nome del ramo; null se HEAD è staccato. */
  branch: string | null
  /** Hash breve di HEAD; null in una repo senza commit. */
  head: string | null
  upstream: string | null
  ahead: number
  behind: number
  /**
   * Solo per un ramo senza upstream in una repo con un remoto: quanti suoi commit non sono su
   * nessun ramo remoto. Con un upstream (o senza remoti) manca e vale `ahead`.
   */
  unpublished?: number
  files: FileChange[]
  /** Operazione lasciata a metà (merge, rebase…), se c'è. */
  operation: GitOperation | null
  /** Vero se l'elenco è stato tagliato per il numero di file. */
  truncated: boolean
}

export interface GitCommit {
  hash: string
  shortHash: string
  parents: string[]
  author: string
  email: string
  /** Data ISO 8601 dell'autore. */
  date: string
  subject: string
  /** Etichette: rami, tag, HEAD. */
  refs: string[]
}

export interface CommitFile {
  path: string
  origPath?: string
  status: string
  /** null per i file binari. */
  additions: number | null
  deletions: number | null
}

export interface CommitDetail extends GitCommit {
  body: string
  files: CommitFile[]
  patch: string
  /** Vero se il diff è stato tagliato perché troppo grande. */
  truncated: boolean
}

export interface LogQuery {
  limit: number
  skip: number
  /** Testo da cercare nei messaggi. */
  search?: string
  author?: string
  /** Ramo o riferimento; assente = ramo corrente; 'all' = tutti. */
  ref?: string
  /** Ordine topologico (figli prima dei genitori), necessario per disegnare il grafo. */
  topo?: boolean
  path?: string
}

export interface GitLogPage {
  commits: GitCommit[]
  hasMore: boolean
}

export interface GitInfo {
  available: boolean
  version: string
  /** Vero se la versione è abbastanza recente (≥ 2.30). */
  supported: boolean
  /** Messaggio da mostrare se non è disponibile o non supportata. */
  problem: string
}

export const LOG_PAGE_SIZE = 100
export const LOG_MAX_PAGE = 500
export const MAX_STATUS_FILES = 5000
export const MAX_PATCH_BYTES = 500_000

export interface FileDiffRequest {
  path: string
  /** `staged` = differenze in stage; `worktree` = non in stage; `untracked` = file nuovo. */
  kind: 'staged' | 'worktree' | 'untracked'
}

export interface FileDiff {
  patch: string
  truncated: boolean
  binary: boolean
}

export type HookStatus = 'ok' | 'failed' | 'timeout' | 'skipped'

export interface HookResult {
  id: string
  label: string
  command: string
  status: HookStatus
  blocking: boolean
  code: number | null
  /** Ultime righe di output (tagliate se molto lunghe). */
  output: string
  durationMs: number
}

export interface HookRun {
  stage: HookStage
  /** Falso se un comando bloccante è fallito. */
  ok: boolean
  results: HookResult[]
}

export interface CommitInput {
  message: string
  /** Salta gli hook (come `--no-verify`): solo su richiesta esplicita dell'utente. */
  skipHooks: boolean
  /** Identifica l'operazione negli eventi di output. */
  runId: string
}

export type CommitOutcome =
  | { ok: true; hash: string; subject: string; hooks: HookResult[] }
  | {
      ok: false
      reason:
        | 'empty'
        | 'nothing-staged'
        | 'validation'
        | 'untrusted'
        | 'hook'
        | 'git'
        | 'cancelled'
        | 'secrets'
      message: string
      problems: string[]
      hooks: HookResult[]
      stage?: HookStage
      /** Possibili segreti nei file in stage (solo con `reason: 'secrets'`), con la riga oscurata. */
      secrets?: SecretFinding[]
    }

export interface GitOutputEvent {
  repoId: string
  runId: string
  hookId: string
  stream: 'stdout' | 'stderr'
  text: string
}
