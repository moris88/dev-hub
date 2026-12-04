import { type ChildProcess, spawn } from 'node:child_process'
import os from 'node:os'
import {
  explainNpmError,
  globalInstallArgs,
  type NodeInstallOutput,
  type NodeInstallResult,
} from '@shared/node-packages'
import { killTree } from './git-run'

const TIMEOUT = 10 * 60_000
const MAX_OUTPUT = 2_000_000
const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;?]*[A-Za-z]`, 'g')

/** Una sola installazione alla volta: npm globale non regge bene le scritture in parallelo. */
let current: { runId: string; child: ChildProcess; stopped: boolean } | null = null

export function stopGlobalInstall(runId: string): void {
  if (!current || current.runId !== runId) return
  current.stopped = true
  killTree(current.child)
}

export function stopAllGlobalInstalls(): void {
  if (current) stopGlobalInstall(current.runId)
}

/** `npm install --global <pacchetto>`, con l'output in diretta. */
export function installGlobalPackage(
  runId: string,
  input: unknown,
  emit: (event: NodeInstallOutput) => void,
  timeoutMs = TIMEOUT,
): Promise<NodeInstallResult> {
  if (typeof runId !== 'string' || !/^[a-zA-Z0-9-]{1,64}$/.test(runId))
    return Promise.reject(new Error('Installazione non valida.'))
  if (current) return Promise.reject(new Error('Un’altra installazione è già in corso.'))
  let args: string[]
  try {
    args = globalInstallArgs(String(input ?? ''))
  } catch (e) {
    return Promise.reject(e)
  }

  const startedAt = Date.now()
  const windows = process.platform === 'win32'
  const child = spawn('npm', args, {
    // Fuori da qualunque progetto: eventuali .npmrc locali non cambiano l'installazione.
    cwd: os.homedir(),
    shell: windows,
    // Fuori da Windows npm sta in un gruppo di processi a parte, così «Interrompi» ferma anche i figli.
    detached: !windows,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
  })
  const run = { runId, child, stopped: false }
  current = run

  return new Promise((resolve) => {
    let output = ''
    let timedOut = false
    let done = false
    const timer = setTimeout(() => {
      timedOut = true
      killTree(child)
    }, timeoutMs)
    const onData = (chunk: string) => {
      const text = chunk.replace(ANSI, '')
      // Si tiene la coda: è lì che npm scrive l'errore.
      output = (output + text).slice(-MAX_OUTPUT)
      emit({ runId, text })
    }
    for (const stream of [child.stdout, child.stderr]) {
      stream?.setEncoding('utf8')
      stream?.on('data', onData)
    }
    const finish = (exitCode: number | null, spawnError?: string) => {
      if (done) return
      done = true
      clearTimeout(timer)
      if (current === run) current = null
      const failed = exitCode !== 0 && !run.stopped
      const error = !failed
        ? ''
        : timedOut
          ? 'Tempo massimo superato.'
          : spawnError || /not recognized|non è riconosciuto|command not found/i.test(output)
            ? 'npm non trovato: installa Node.js e riavvia Dev Hub.'
            : explainNpmError(output) || 'Installazione non riuscita: i dettagli sono nel terminale.'
      resolve({
        exitCode,
        stopped: run.stopped,
        timedOut,
        durationMs: Date.now() - startedAt,
        ...(error ? { error } : {}),
      })
    }
    child.on('error', (e) => finish(null, e.message))
    child.on('close', (code) => finish(code))
  })
}
