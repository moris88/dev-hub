import { type ChildProcess, spawn } from 'node:child_process'
import { GITHUB_TOKEN_ENV, githubCredentialArgs, isNetworkGitCommand } from '@shared/git-auth'
import { explainGitError } from '@shared/git-parse'

export interface RunOptions {
  /** Millisecondi prima di interrompere il comando. */
  timeoutMs?: number
  /** Byte massimi di output: oltre, il comando viene fermato e `truncated` è vero. */
  maxOutput?: number
  /** Le operazioni che scrivono nella repo si mettono in coda una alla volta (evita index.lock). */
  exclusive?: boolean
  /** Riceve in diretta ciò che git scrive su stderr (avanzamento di clone, fetch…). */
  onStderr?: (text: string) => void
  /** Riceve in diretta lo stdout (es. quello degli hook di Git lanciati da `push`). */
  onStdout?: (text: string) => void
  /**
   * Predefinito vero (`GIT_LITERAL_PATHSPECS=1`). Va spento per `stash push -u`: il `git clean` interno
   * usa un pathspec «magico» che in modalità letterale non trova niente e lascia i file non tracciati.
   */
  literalPathspecs?: boolean
  /** Variabili d'ambiente in più (ad esempio l'editor del todo del rebase). */
  env?: Record<string, string>
  /** Operazione da poter interrompere con `cancelRun` (anche i suoi processi figli). */
  runId?: string
}

export interface RunResult {
  stdout: string
  /** Lo stdout così com'è, per i contenuti binari (es. `git show HEAD:file`). */
  raw?: Buffer
  stderr: string
  code: number | null
  truncated: boolean
  timedOut: boolean
}

const DEFAULT_TIMEOUT = 30_000
const DEFAULT_MAX_OUTPUT = 20 * 1024 * 1024

let gitCommand = 'git'
/** Permette di indicare un git.exe diverso da quello nel PATH. */
export function setGitCommand(command: string): void {
  gitCommand = command.trim() || 'git'
}

/** Opzioni sempre attive: nomi file leggibili, UTF-8, niente blocchi su prompt o lock facoltativi. */
const BASE_ARGS = ['-c', 'core.quotepath=off', '-c', 'i18n.logOutputEncoding=UTF-8', '--no-optional-locks']

const runChildren = new Map<string, Set<ChildProcess>>()
const cancelledRuns = new Set<string>()

/** Registra un processo di un'operazione; la funzione restituita lo toglie dal registro. */
export function trackChild(runId: string | undefined, child: ChildProcess): () => void {
  if (!runId) return () => undefined
  let set = runChildren.get(runId)
  if (!set) {
    set = new Set()
    runChildren.set(runId, set)
  }
  set.add(child)
  const owned = set
  return () => {
    owned.delete(child)
    if (!owned.size && runChildren.get(runId) === owned) runChildren.delete(runId)
  }
}

/** Vero se l'operazione è stata interrotta: i passi successivi non devono partire. */
export function isRunCancelled(runId: string | undefined): boolean {
  return !!runId && cancelledRuns.has(runId)
}

/** Interrompe l'operazione: ferma i processi in corso (hook compresi) e blocca quelli successivi. */
export function cancelRun(runId: string): void {
  if (!runId) return
  cancelledRuns.add(runId)
  for (const child of runChildren.get(runId) ?? []) killTree(child)
}

export function killTree(child: ChildProcess): void {
  if (!child.pid) return
  if (process.platform === 'win32')
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }).on(
      'error',
      () => undefined,
    )
  else {
    // I comandi lanciati da una shell stanno in un gruppo di processi a parte: si ferma tutto il gruppo.
    try {
      process.kill(-child.pid, 'SIGKILL')
    } catch {
      child.kill('SIGKILL')
    }
  }
}

const queues = new Map<string, Promise<unknown>>()

/** Esegue `fn` dopo le operazioni già in coda per la stessa repo. */
function enqueue<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const previous = queues.get(key) ?? Promise.resolve()
  const next = previous.then(fn, fn)
  const tail = next.catch(() => undefined)
  queues.set(key, tail)
  void tail.then(() => {
    if (queues.get(key) === tail) queues.delete(key)
  })
  return next
}

type TokenSource = () => Promise<string | null>

/** Il token GitHub salvato in Impostazioni → Git (import dinamico: i test non caricano Electron). */
let tokenSource: TokenSource = async () => {
  try {
    return await (await import('./github-token')).readToken()
  } catch {
    return null
  }
}

/** Solo per i test: sostituisce la lettura del token. */
export function setGithubTokenSource(source: TokenSource): void {
  tokenSource = source
}

/** Per fetch/pull/push/clone/ls-remote con un token salvato: helper per github.com e token nell'ambiente. */
export async function githubAuth(args: string[]): Promise<{ args: string[]; env: Record<string, string> }> {
  if (!isNetworkGitCommand(args)) return { args: [], env: {} }
  const token = await tokenSource().catch(() => null)
  if (!token) return { args: [], env: {} }
  return { args: githubCredentialArgs(), env: { [GITHUB_TOKEN_ENV]: token } }
}

async function execute(cwd: string, args: string[], options: RunOptions): Promise<RunResult> {
  const auth = await githubAuth(args)
  return new Promise((resolve, reject) => {
    const child = spawn(gitCommand, [...BASE_ARGS, ...auth.args, ...args], {
      cwd,
      windowsHide: true,
      env: {
        ...process.env,
        GIT_TERMINAL_PROMPT: '0',
        LC_ALL: 'C',
        GIT_LITERAL_PATHSPECS: options.literalPathspecs === false ? '0' : '1',
        ...options.env,
        ...auth.env,
      },
    })
    const untrack = trackChild(options.runId, child)
    const maxOutput = options.maxOutput ?? DEFAULT_MAX_OUTPUT
    const out: Buffer[] = []
    const err: Buffer[] = []
    let size = 0
    let truncated = false
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      killTree(child)
    }, options.timeoutMs ?? DEFAULT_TIMEOUT)
    child.stdout.on('data', (chunk: Buffer) => {
      if (truncated) return
      options.onStdout?.(chunk.toString('utf-8'))
      size += chunk.length
      if (size > maxOutput) {
        truncated = true
        out.push(chunk.subarray(0, Math.max(0, chunk.length - (size - maxOutput))))
        killTree(child)
      } else out.push(chunk)
    })
    child.stderr.on('data', (chunk: Buffer) => {
      options.onStderr?.(chunk.toString('utf-8'))
      if (err.reduce((n, b) => n + b.length, 0) < 64 * 1024) err.push(chunk)
    })
    child.on('error', (e) => {
      clearTimeout(timer)
      untrack()
      reject(new Error(explainGitError(e.message)))
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      untrack()
      const raw = Buffer.concat(out)
      resolve({
        stdout: raw.toString('utf-8'),
        raw,
        stderr: Buffer.concat(err).toString('utf-8'),
        code,
        truncated,
        timedOut,
      })
    })
  })
}

/** Esegue git senza lanciare errori per i codici di uscita diversi da zero. */
export function runGit(cwd: string, args: string[], options: RunOptions = {}): Promise<RunResult> {
  return options.exclusive ? enqueue(cwd, () => execute(cwd, args, options)) : execute(cwd, args, options)
}

/** Come `runGit`, ma un errore di git diventa un'eccezione con un messaggio in italiano. */
export async function runGitOk(cwd: string, args: string[], options: RunOptions = {}): Promise<RunResult> {
  const result = await runGit(cwd, args, options)
  if (result.timedOut) throw new Error('Git ha impiegato troppo tempo ed è stato interrotto.')
  if (result.code !== 0 && !result.truncated) throw new Error(explainGitError(result.stderr || result.stdout))
  return result
}
