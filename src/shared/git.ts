/** Tipi e funzioni pure della sezione Git (nessun accesso a disco o processi). */

export interface GitRepo {
  id: string
  name: string
  /** Radice della repo, assoluta. */
  path: string
  lastOpenedAt: string | null
  /** Se vero, nessun dato di questa repo viene mai inviato all'AI (progetti dei clienti). */
  aiBlocked: boolean
  createdAt: string
  updatedAt: string
}

export const MAX_REPO_NAME = 100

const text = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback)

/** File vecchi o modificati a mano: i campi mancanti o sbagliati tornano ai valori predefiniti. */
export function normalizeGitRepo(raw: Partial<GitRepo>): GitRepo {
  const created = text(raw.createdAt, new Date(0).toISOString())
  const path = text(raw.path, '')
  return {
    id: text(raw.id, ''),
    name: (text(raw.name, '').trim() || baseName(path) || 'Repo').slice(0, MAX_REPO_NAME),
    path,
    lastOpenedAt: typeof raw.lastOpenedAt === 'string' ? raw.lastOpenedAt : null,
    aiBlocked: raw.aiBlocked === true,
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
    aiBlocked: false,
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
