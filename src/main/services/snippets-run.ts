import { type ChildProcess, spawn } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { SnippetOutputEvent, SnippetRunResult } from '@shared/ipc'
import { needsEsm, SNIPPET_MAX_CODE, SNIPPET_MAX_OUTPUT, SNIPPET_TIMEOUT_MS } from '@shared/snippets'

interface Run {
  child: ChildProcess
  stopped: boolean
}

const runs = new Map<string, Run>()

/** Ferma il processo e i suoi figli (su Windows serve taskkill: kill() non ucciderebbe l'albero). */
function killTree(child: ChildProcess): void {
  if (child.pid === undefined || child.exitCode !== null) return
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }).on(
      'error',
      () => child.kill(),
    )
  } else child.kill('SIGKILL')
}

export function stopSnippet(runId: string): void {
  const run = runs.get(runId)
  if (!run) return
  run.stopped = true
  killTree(run.child)
}

export function stopAllSnippets(): void {
  for (const id of [...runs.keys()]) stopSnippet(id)
}

/**
 * Esegue il codice con Node, come `node file.js` da terminale: l'eseguibile è lo stesso Electron in
 * modalità Node (ELECTRON_RUN_AS_NODE), quindi non serve avere Node installato. Cartella di lavoro
 * temporanea, nessun input da tastiera, limite di tempo e di output.
 */
export async function runSnippet(
  runId: string,
  code: string,
  emit: (event: SnippetOutputEvent) => void,
  timeoutMs = SNIPPET_TIMEOUT_MS,
): Promise<SnippetRunResult> {
  if (typeof runId !== 'string' || !/^[a-zA-Z0-9-]{1,64}$/.test(runId))
    throw new Error('Esecuzione non valida.')
  if (runs.has(runId)) throw new Error('Questo snippet è già in esecuzione.')
  if (typeof code !== 'string' || !code.trim()) throw new Error('Scrivi del codice da eseguire.')
  if (code.length > SNIPPET_MAX_CODE) throw new Error('Codice troppo lungo.')

  const startedAt = Date.now()
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'dev-hub-snippet-'))
  const file = path.join(dir, needsEsm(code) ? 'snippet.mjs' : 'snippet.cjs')
  await fs.writeFile(file, code, 'utf8')

  const cleanup = () => void fs.rm(dir, { recursive: true, force: true }).catch(() => undefined)
  let child: ChildProcess
  try {
    child = spawn(process.execPath, [file], {
      cwd: dir,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', FORCE_COLOR: '0' },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    })
  } catch (e) {
    cleanup()
    return {
      exitCode: null,
      timedOut: false,
      stopped: false,
      truncated: false,
      durationMs: 0,
      error: e instanceof Error ? e.message : String(e),
    }
  }
  const run: Run = { child, stopped: false }
  runs.set(runId, run)

  return new Promise<SnippetRunResult>((resolve) => {
    let total = 0
    let truncated = false
    let timedOut = false
    let spawnError: string | undefined
    let done = false

    // 0 = nessun limite: si ferma solo con «Ferma» o alla chiusura dell'app
    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            timedOut = true
            killTree(child)
          }, timeoutMs)
        : undefined

    const onData = (stream: 'stdout' | 'stderr') => (chunk: string) => {
      if (truncated) return
      let text = chunk
      if (total + text.length > SNIPPET_MAX_OUTPUT) {
        text = text.slice(0, Math.max(0, SNIPPET_MAX_OUTPUT - total))
        truncated = true
      }
      total += text.length
      if (text) emit({ runId, stream, text })
      if (truncated) killTree(child)
    }
    child.stdout?.setEncoding('utf8')
    child.stderr?.setEncoding('utf8')
    child.stdout?.on('data', onData('stdout'))
    child.stderr?.on('data', onData('stderr'))

    const finish = (exitCode: number | null) => {
      if (done) return
      done = true
      clearTimeout(timer)
      runs.delete(runId)
      cleanup()
      resolve({
        exitCode,
        timedOut,
        stopped: run.stopped,
        truncated,
        durationMs: Date.now() - startedAt,
        ...(spawnError ? { error: spawnError } : {}),
      })
    }
    child.on('error', (e) => {
      spawnError = e.message
      finish(null)
    })
    child.on('close', (code) => finish(code))
  })
}
