/**
 * Il ciclo di esecuzione dei task, per planning: vive fuori dai componenti, così continua anche
 * cambiando sezione. Ogni planning ha il suo ciclo: possono girare più planning insieme.
 */
import type { CheckResult, PlanningSession, TaskOutcome } from '@shared/planning/types'
import { useSyncExternalStore } from 'react'
import { cleanError } from '../git/HistoryTab'

export interface Execution {
  sessionId: string
  /** `tasks` = il ciclo dei task; `command` = un controllo, una correzione o un'installazione. */
  kind: 'tasks' | 'command'
  /** L'esito dell'ultima prova degli script. */
  checks: CheckResult[] | null
  running: boolean
  pausing: boolean
  runId: string
  status: string
  file: string
  code: string
  log: string[]
  /** L'ultima versione della sessione tornata dal processo principale. */
  session: PlanningSession | null
  error: string
}

/** Un'esecuzione per planning, cambiata a ogni avanzamento (così la lettura è stabile). */
const all = new Map<string, Execution>()
const loops = new Map<string, Promise<void>>()
const listeners = new Set<() => void>()

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const emit = () => {
  for (const l of listeners) l()
}
const patch = (sessionId: string, change: Partial<Execution>) => {
  const cur = all.get(sessionId)
  if (!cur) return
  all.set(sessionId, { ...cur, ...change })
  emit()
}
const note = (sessionId: string, line: string) =>
  patch(sessionId, { log: [...(all.get(sessionId)?.log ?? []), line].slice(-200) })

/** L'esecuzione del planning, o null se non ne ha. */
export const useExecution = (sessionId: string | null): Execution | null =>
  useSyncExternalStore(subscribe, () => (sessionId ? (all.get(sessionId) ?? null) : null))

/** Gli id dei planning con un'esecuzione in corso (una stringa, per una lettura stabile). */
export const useRunningExecutions = (): string[] =>
  useSyncExternalStore(subscribe, () =>
    [...all.values()]
      .filter((e) => e.running)
      .map((e) => e.sessionId)
      .join(','),
  )
    .split(',')
    .filter(Boolean)

/** Un'operazione del processo principale, con il suo avanzamento in diretta; null se è fallita. */
async function follow<T extends { session: PlanningSession }>(
  folder: string,
  sessionId: string,
  call: (runId: string) => Promise<T>,
): Promise<T | null> {
  const api = window.desktop.planning
  const runId = crypto.randomUUID()
  patch(sessionId, { runId, status: 'Preparo…', file: '', code: '' })
  let seen = false
  const off = api.onProgress((p) => {
    if (p.runId !== runId) return
    if (!seen) {
      seen = true
      // il task è appena passato a «in esecuzione»: si mostra subito
      void api.inspect(folder).then((info) => {
        const fresh = info.sessions.find((s) => s.id === sessionId)
        if (fresh && all.get(sessionId)?.runId === runId) patch(sessionId, { session: fresh })
      })
    }
    if (p.type === 'status') {
      patch(sessionId, { status: p.text })
      note(sessionId, p.text)
    } else if (p.type === 'code') {
      const file = all.get(sessionId)?.file
      if (p.file && p.file !== file) note(sessionId, p.file)
      patch(sessionId, { file: p.file ?? '', code: p.text })
    }
  })
  try {
    const out = await call(runId)
    patch(sessionId, { session: out.session })
    return out
  } catch (e) {
    const info = await api.inspect(folder).catch(() => null)
    const fresh = info?.sessions.find((s) => s.id === sessionId) ?? null
    patch(sessionId, { error: cleanError(e), session: fresh ?? all.get(sessionId)?.session ?? null })
    return null
  } finally {
    off()
  }
}

/** Annota l'esito di un task; vero se non c'è niente che richieda di fermarsi. */
function report(sessionId: string, out: TaskOutcome): boolean {
  const mark = {
    done: '[X]',
    manual: '[#]',
    blocked: 'Bloccato:',
    checks: 'Controlli:',
    installs: 'Pacchetti:',
  }
  note(sessionId, `${mark[out.status]} ${out.message.split('\n')[0] ?? ''}`)
  const stop: Partial<Record<TaskOutcome['status'], string>> = {
    blocked: `${out.message} L’ho annotato in BUGS.md.`,
    checks: `${out.message} L’ho annotato in BUGS.md: fai correggere, annulla il task oppure riprendi.`,
    installs: `${out.message} Decidi qui sotto, poi riprendi.`,
  }
  patch(sessionId, { error: stop[out.status] ?? '' })
  return !stop[out.status]
}

async function oneTask(folder: string, sessionId: string): Promise<boolean> {
  const out = await follow(folder, sessionId, (runId) =>
    window.desktop.planning.execution.run(folder, sessionId, runId),
  )
  if (!out || !report(sessionId, out)) return false
  return !out.session.settings.pauseEachTask && out.session.tasks.some((t) => t.status === 'todo')
}

/** Apre un'esecuzione per il planning; false se ne ha già una in corso. */
function begin(sessionId: string, kind: Execution['kind']): boolean {
  if (all.get(sessionId)?.running) return false
  all.set(sessionId, {
    sessionId,
    kind,
    checks: null,
    running: true,
    pausing: false,
    runId: '',
    status: '',
    file: '',
    code: '',
    log: all.get(sessionId)?.log ?? [],
    session: null,
    error: '',
  })
  emit()
  return true
}

const end = (sessionId: string) => patch(sessionId, { running: false, pausing: false, status: '', code: '' })

/** Esegue i task del planning in ordine fino alla fine, a una pausa o a un blocco; false se è già in corso. */
export function startExecution(folder: string, sessionId: string): boolean {
  if (!begin(sessionId, 'tasks')) return false
  loops.set(
    sessionId,
    (async () => {
      while (await oneTask(folder, sessionId)) {
        if (all.get(sessionId)?.pausing) break
      }
      end(sessionId)
    })(),
  )
  return true
}

function command(sessionId: string, body: () => Promise<void>): boolean {
  if (!begin(sessionId, 'command')) return false
  loops.set(
    sessionId,
    body().finally(() => end(sessionId)),
  )
  return true
}

/** Esegue gli script approvati: per un task (`taskId`) o solo come prova. */
export const runCheck = (folder: string, sessionId: string, taskId: string): boolean =>
  command(sessionId, async () => {
    const out = await follow(folder, sessionId, (runId) =>
      window.desktop.planning.execution.check(folder, sessionId, taskId, runId),
    )
    if (!out) return
    const bad = out.checks.find((c) => !c.ok)
    patch(sessionId, {
      checks: taskId ? null : out.checks,
      error: bad ? `Il controllo «${bad.name}» è fallito.` : '',
    })
    note(sessionId, bad ? `Controlli: «${bad.name}» fallito` : 'Controlli superati')
  })

export const runFix = (folder: string, sessionId: string, taskId: string): boolean =>
  command(sessionId, async () => {
    const out = await follow(folder, sessionId, (runId) =>
      window.desktop.planning.execution.fix(folder, sessionId, taskId, runId),
    )
    if (out) report(sessionId, out)
  })

export const runInstall = (folder: string, sessionId: string, installId: string): boolean =>
  command(sessionId, async () => {
    const out = await follow(folder, sessionId, (runId) =>
      window.desktop.planning.execution.install(folder, sessionId, installId, runId),
    )
    if (!out) return
    note(sessionId, out.message.split('\n')[0] ?? '')
    patch(sessionId, {
      error: out.ok ? '' : `Installazione fallita (annotata in BUGS.md):\n${out.message.slice(-1500)}`,
    })
  })

/** Si ferma dopo il task in corso. */
export function pauseExecution(sessionId: string): void {
  patch(sessionId, { pausing: true })
}

/** Interrompe subito il task in corso, senza scrivere i suoi file. */
export async function abortExecution(sessionId: string): Promise<void> {
  const cur = all.get(sessionId)
  if (!cur?.running) return
  patch(sessionId, { pausing: true })
  await window.desktop.planning.cancel(cur.runId)
  await loops.get(sessionId)
}

/** Dopo una decisione presa a mano l'esito precedente non vale più. */
export function clearExecutionResult(sessionId: string): void {
  const cur = all.get(sessionId)
  if (cur && !cur.running) patch(sessionId, { session: null, error: '' })
}
