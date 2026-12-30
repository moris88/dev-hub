/** Un task del Planning eseguito da Claude Code in background (`claude -p`), solo con gli strumenti sui file. */
import { execFile, spawn } from 'node:child_process'
import os from 'node:os'
import { parseTaskResult, type TaskResult, writeRefusal } from '@shared/planning/changes'
import {
  CLAUDE_SYSTEM,
  CLAUDE_TIMEOUT_MS,
  type ClaudeUsage,
  claudeArgs,
  parseClaudeLine,
  statusPaths,
  toolStatus,
} from '@shared/planning/claude-exec'
import { packageJsonRefusal } from '@shared/planning/commands'
import { mergeSystem } from '@shared/system-prompt'
import { recordUsage } from '../ai-usage'
import { getStorage } from '../app-config'
import { claudeCodeState } from '../claude-terminal'
import { killTree, runGit, runGitOk } from '../git-run'
import { refreshWindowsPath } from '../windows-path'
import { readTarget, revertWrites, type Write } from './files'
import type { AiRules } from './workspace'

/** Il task viola le regole o Claude Code non ha finito: l'esecuzione si ferma e finisce in BUGS.md. */
export class ClaudeBlocked extends Error {}

const TEXT_TAIL = 6000

/**
 * Percorso dell'eseguibile. Su Windows serve `claude.exe` (installazione nativa): un `claude.cmd`
 * richiederebbe la shell, che altererebbe gli argomenti (schema e regole in JSON).
 */
export async function claudeBinary(): Promise<string | null> {
  await refreshWindowsPath().catch(() => undefined)
  if (process.platform !== 'win32') return (await claudeCodeState()).installed ? 'claude' : null
  return new Promise((resolve) => {
    // dalla cartella utente: `where` cerca anche nella cartella corrente
    execFile(
      'where',
      ['claude'],
      { cwd: os.homedir(), windowsHide: true, timeout: 10_000 },
      (error, stdout) => {
        const found = error ? [] : String(stdout).split(/\r?\n/)
        resolve(found.map((l) => l.trim()).find((l) => /\.exe$/i.test(l)) ?? null)
      },
    )
  })
}

/** Stato per l'interfaccia: installato vale solo se si può lanciare senza shell. */
export async function claudeExecState(): Promise<{
  installed: boolean
  version: string
}> {
  const [bin, state] = await Promise.all([claudeBinary(), claudeCodeState()])
  return { installed: !!bin && state.installed, version: state.version }
}

const same = (a: Buffer | null, b: Buffer | null) => (a === null || b === null ? a === b : a.equals(b))

async function dirtyPaths(folder: string): Promise<string[]> {
  const r = await runGitOk(folder, ['status', '--porcelain=v1', '-z', '--untracked-files=all'], {
    timeoutMs: 30_000,
  })
  return statusPaths(r.stdout)
}

async function headContent(folder: string, rel: string): Promise<Buffer | null> {
  const r = await runGit(folder, ['show', `HEAD:${rel}`], {
    timeoutMs: 30_000,
  })
  return r.code === 0 && r.raw ? r.raw : null
}

/** Cosa è cambiato rispetto all'istantanea: per i file puliti il «prima» è quello di HEAD. */
async function collectWrites(folder: string, snapshot: Map<string, Buffer | null>): Promise<Write[]> {
  const touched = new Set([...snapshot.keys(), ...(await dirtyPaths(folder))])
  const writes: Write[] = []
  for (const rel of touched) {
    const before = snapshot.has(rel) ? (snapshot.get(rel) as Buffer | null) : await headContent(folder, rel)
    const after = await readTarget(folder, rel).catch(() => {
      throw new ClaudeBlocked(`«${rel}» è diventato un link o una cartella: controlla a mano.`)
    })
    if (!same(before, after)) writes.push({ path: rel, before, after })
  }
  return writes
}

/** Le stesse regole dell'esecutore via API, controllate a posteriori sui file scritti. */
function refusalOf(writes: Write[], rules: AiRules): string | null {
  for (const w of writes) {
    const refusal = writeRefusal(w.path, rules.aiExclude)
    if (refusal) return `Non poteva modificare «${w.path}»: ${refusal}.`
    if (/(^|\/)package\.json$/i.test(w.path)) {
      if (w.after === null) return `«${w.path}» non si cancella.`
      const bad = packageJsonRefusal(w.before?.toString('utf-8') ?? null, w.after.toString('utf-8'))
      if (bad) return `In «${w.path}» ${bad}`
    }
  }
  return null
}

interface RunOutcome {
  ok: boolean
  output: unknown
  error: string
  usage: ClaudeUsage | null
  model: string
}

export function runClaude(
  bin: string,
  folder: string,
  args: string[],
  prompt: string,
  signal: AbortSignal,
  send: (type: 'status' | 'code', text: string, file?: string) => void,
): Promise<RunOutcome> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, {
      cwd: folder,
      windowsHide: true,
      detached: process.platform !== 'win32',
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    let buffer = ''
    let text = ''
    let stderr = ''
    let model = ''
    let result: RunOutcome | null = null
    let stopped = ''
    const stop = (why: string) => {
      stopped = why
      killTree(child)
    }
    const timer = setTimeout(
      () => stop('Claude Code ha superato il tempo massimo per un task.'),
      CLAUDE_TIMEOUT_MS,
    )
    const onAbort = () => stop('Esecuzione interrotta.')
    signal.addEventListener('abort', onAbort, { once: true })
    const handle = (line: string) => {
      for (const e of parseClaudeLine(line, folder)) {
        if (e.kind === 'model') model = e.model
        else if (e.kind === 'text') {
          text = (text + e.text).slice(-TEXT_TAIL)
          send('code', text, 'Claude Code')
        } else if (e.kind === 'tool') send('status', toolStatus(e.name, e.file))
        else
          result = {
            ok: e.ok,
            output: e.output,
            error: e.error,
            usage: e.usage,
            model,
          }
      }
    }
    child.stdout.on('data', (chunk: Buffer) => {
      buffer += chunk.toString('utf-8')
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) if (line.trim()) handle(line)
    })
    child.stderr.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString('utf-8')).slice(-4000)
    })
    const finish = () => {
      clearTimeout(timer)
      signal.removeEventListener('abort', onAbort)
    }
    child.on('error', (e) => {
      finish()
      reject(new Error(`Claude Code non si avvia: ${e.message}`))
    })
    child.on('close', () => {
      finish()
      if (buffer.trim()) handle(buffer)
      if (stopped) return reject(new Error(stopped))
      resolve(
        result ?? {
          ok: false,
          output: null,
          error: stderr.trim() || 'Nessun risultato.',
          usage: null,
          model,
        },
      )
    })
    child.stdin.on('error', () => undefined)
    child.stdin.end(prompt)
    send('status', 'Avvio Claude Code…')
  })
}

/** Esegue il task con Claude Code e restituisce il riepilogo e le modifiche fatte (già scritte su disco). */
export async function claudeWork(
  folder: string,
  prompt: string,
  rules: AiRules,
  signal: AbortSignal,
  send: (type: 'status' | 'code', text: string, file?: string) => void,
): Promise<{ result: TaskResult; writes: Write[] }> {
  const bin = await claudeBinary()
  if (!bin)
    throw new Error(
      'Claude Code non risulta installato come eseguibile nativo («claude.exe»): installalo o usa l’esecutore API.',
    )
  const snapshot = new Map<string, Buffer | null>()
  for (const rel of await dirtyPaths(folder)) snapshot.set(rel, await readTarget(folder, rel))
  const userSystem = (await getStorage().readSettings()).ai.systemPrompt
  const system = mergeSystem(userSystem, CLAUDE_SYSTEM)
  const args = claudeArgs(typeof system === 'string' ? system : CLAUDE_SYSTEM, rules.aiExclude)

  let outcome: RunOutcome
  try {
    outcome = await runClaude(bin, folder, args, prompt, signal, send)
  } catch (error) {
    // interrotto a metà: si torna allo stato di prima, così il task resta da fare
    await revertWrites(folder, await collectWrites(folder, snapshot), true)
    throw error
  }
  if (outcome.usage) recordUsage('planning', outcome.model || 'claude-code', outcome.usage)
  send('status', 'Controllo le modifiche…')
  const writes = await collectWrites(folder, snapshot)
  const refusal = refusalOf(writes, rules)
  if (refusal || !outcome.ok) {
    await revertWrites(folder, writes, true)
    throw new ClaudeBlocked(refusal ?? `Claude Code non ha completato il task: ${outcome.error}`)
  }
  const raw = outcome.output && typeof outcome.output === 'object' ? outcome.output : {}
  let result: TaskResult
  try {
    result = parseTaskResult({ ...raw, files: [] })
  } catch {
    result = parseTaskResult({
      files: [],
      summary: `Modificati ${writes.length} file.`,
    })
  }
  return { result, writes }
}
