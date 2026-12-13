import { spawn } from 'node:child_process'
import type { GitOutputEvent, HookCommand, HookResult, HookRun, HookStage } from '@shared/git'
import { isRunCancelled, killTree, trackChild } from './git-run'

type Sink = (event: GitOutputEvent) => void
let sink: Sink | null = null

/** Chi riceve l'output in diretta dei comandi (il main lo gira alle finestre). */
export function setOutputSink(next: Sink | null): void {
  sink = next
}

/** Inoltra un evento di output alle finestre (usato anche da clone). */
export function emitOutput(event: GitOutputEvent): void {
  sink?.(event)
}

const MAX_KEPT_OUTPUT = 100_000
const MAX_STREAMED = 1_000_000

/** Virgolette adatte alla shell della piattaforma, per inserire un percorso in una riga di comando. */
export function quoteForShell(value: string): string {
  return process.platform === 'win32' ? `"${value.replace(/"/g, '""')}"` : `'${value.replace(/'/g, `'\\''`)}'`
}

export function fillPlaceholders(command: string, vars: Record<string, string>): string {
  return command.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in vars ? quoteForShell(vars[key] ?? '') : match,
  )
}

function runOne(
  cwd: string,
  hook: HookCommand,
  vars: Record<string, string>,
  context: { repoId: string; runId: string },
): Promise<HookResult> {
  return new Promise((resolve) => {
    const started = Date.now()
    const command = fillPlaceholders(hook.command, vars)
    const chunks: string[] = []
    let kept = 0
    let streamed = 0
    let timedOut = false
    const emit = (stream: 'stdout' | 'stderr', text: string) => {
      if (kept < MAX_KEPT_OUTPUT * 2) {
        chunks.push(text)
        kept += text.length
      }
      if (sink && streamed < MAX_STREAMED) {
        streamed += text.length
        sink({
          repoId: context.repoId,
          runId: context.runId,
          hookId: hook.id,
          stream,
          text,
        })
      }
    }
    const finish = (status: HookResult['status'], code: number | null) => {
      clearTimeout(timer)
      untrack()
      const full = chunks.join('')
      resolve({
        id: hook.id,
        label: hook.label,
        command: hook.command,
        status,
        blocking: hook.blocking,
        code,
        output: full.length > MAX_KEPT_OUTPUT ? `…\n${full.slice(-MAX_KEPT_OUTPUT)}` : full,
        durationMs: Date.now() - started,
      })
    }
    // Evento vuoto di avvio: l'interfaccia sa quale comando sta girando anche se non scrive nulla.
    sink?.({
      repoId: context.repoId,
      runId: context.runId,
      hookId: hook.id,
      stream: 'stdout',
      text: '',
    })
    const child = spawn(command, {
      cwd,
      shell: true,
      windowsHide: true,
      detached: process.platform !== 'win32',
      env: {
        ...process.env,
        DEVHUB_REPO: cwd,
        DEVHUB_HOOK: hook.label,
        FORCE_COLOR: '0',
      },
    })
    const untrack = trackChild(context.runId, child)
    // timeoutSec = 0: nessun limite, il comando può durare quanto serve (o fino all'annullamento).
    const timer =
      hook.timeoutSec > 0
        ? setTimeout(() => {
            timedOut = true
            emit('stderr', `\nTempo scaduto dopo ${hook.timeoutSec} s: comando interrotto.\n`)
            killTree(child)
          }, hook.timeoutSec * 1000)
        : undefined
    child.stdout?.on('data', (c: Buffer) => emit('stdout', c.toString('utf-8')))
    child.stderr?.on('data', (c: Buffer) => emit('stderr', c.toString('utf-8')))
    child.on('error', (e) => {
      emit('stderr', `${e.message}\n`)
      finish('failed', null)
    })
    child.on('close', (code) => finish(timedOut ? 'timeout' : code === 0 ? 'ok' : 'failed', code))
  })
}

/**
 * Esegue in sequenza i comandi attivi di una fase. Si ferma al primo comando bloccante che fallisce
 * (i successivi risultano «saltati»); i comandi non bloccanti che falliscono sono solo avvisi.
 */
export async function runHooks(
  cwd: string,
  stage: HookStage,
  hooks: HookCommand[],
  vars: Record<string, string>,
  context: { repoId: string; runId: string },
): Promise<HookRun> {
  const results: HookResult[] = []
  let ok = true
  for (const hook of hooks.filter((h) => h.enabled)) {
    if (isRunCancelled(context.runId)) ok = false
    if (!ok) {
      results.push({
        id: hook.id,
        label: hook.label,
        command: hook.command,
        status: 'skipped',
        blocking: hook.blocking,
        code: null,
        output: '',
        durationMs: 0,
      })
      continue
    }
    const result = await runOne(cwd, hook, vars, context)
    results.push(result)
    if (result.status !== 'ok' && hook.blocking) ok = false
  }
  return { stage, ok, results }
}
