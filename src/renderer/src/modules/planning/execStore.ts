/** Il ciclo di esecuzione dei task: vive fuori dai componenti, così continua anche cambiando sezione. */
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

let current: Execution | null = null
let loop: Promise<void> = Promise.resolve()
const listeners = new Set<() => void>()

const patch = (change: Partial<Execution>) => {
  if (!current) return
  current = { ...current, ...change }
  for (const l of listeners) l()
}
const note = (line: string) => patch({ log: [...(current?.log ?? []), line].slice(-200) })

export const useExecution = (): Execution | null =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => current,
  )

/** Un'operazione del processo principale, con il suo avanzamento in diretta; null se è fallita. */
async function follow<T extends { session: PlanningSession }>(
  folder: string,
  call: (runId: string) => Promise<T>,
): Promise<T | null> {
  const api = window.desktop.planning
  const runId = crypto.randomUUID()
  patch({ runId, status: 'Preparo…', file: '', code: '' })
  let seen = false
  const off = api.onProgress((p) => {
    if (p.runId !== runId) return
    if (!seen) {
      seen = true
      // il task è appena passato a «in esecuzione»: si mostra subito
      void api.inspect(folder).then((info) => {
        if (info.session && current?.runId === runId) patch({ session: info.session })
      })
    }
    if (p.type === 'status') {
      patch({ status: p.text })
      note(p.text)
    } else if (p.type === 'code') {
      if (p.file && p.file !== current?.file) note(p.file)
      patch({ file: p.file ?? '', code: p.text })
    }
  })
  try {
    const out = await call(runId)
    patch({ session: out.session })
    return out
  } catch (e) {
    const info = await api.inspect(folder).catch(() => null)
    patch({ error: cleanError(e), session: info?.session ?? current?.session ?? null })
    return null
  } finally {
    off()
  }
}

/** Annota l'esito di un task; vero se non c'è niente che richieda di fermarsi. */
function report(out: TaskOutcome): boolean {
  const mark = {
    done: '[X]',
    manual: '[#]',
    blocked: 'Bloccato:',
    checks: 'Controlli:',
    installs: 'Pacchetti:',
  }
  note(`${mark[out.status]} ${out.message.split('\n')[0] ?? ''}`)
  const stop: Partial<Record<TaskOutcome['status'], string>> = {
    blocked: `${out.message} L’ho annotato in BUGS.md.`,
    checks: `${out.message} L’ho annotato in BUGS.md: fai correggere, annulla il task oppure riprendi.`,
    installs: `${out.message} Decidi qui sotto, poi riprendi.`,
  }
  patch({ error: stop[out.status] ?? '' })
  return !stop[out.status]
}

async function oneTask(folder: string, sessionId: string): Promise<boolean> {
  const out = await follow(folder, (runId) => window.desktop.planning.execution.run(folder, sessionId, runId))
  if (!out || !report(out)) return false
  return !out.session.settings.pauseEachTask && out.session.tasks.some((t) => t.status === 'todo')
}

function begin(sessionId: string, kind: Execution['kind']): boolean {
  if (current?.running) return false
  current = {
    sessionId,
    kind,
    checks: null,
    running: true,
    pausing: false,
    runId: '',
    status: '',
    file: '',
    code: '',
    log: current?.sessionId === sessionId ? current.log : [],
    session: null,
    error: '',
  }
  patch({})
  return true
}

const end = () => patch({ running: false, pausing: false, status: '', code: '' })

/** Esegue i task in ordine fino alla fine, a una pausa o a un blocco; false se c'è già qualcosa in corso. */
export function startExecution(folder: string, sessionId: string): boolean {
  if (!begin(sessionId, 'tasks')) return false
  loop = (async () => {
    while (await oneTask(folder, sessionId)) {
      if (current?.pausing) break
    }
    end()
  })()
  return true
}

function command(sessionId: string, body: () => Promise<void>): boolean {
  if (!begin(sessionId, 'command')) return false
  loop = body().finally(end)
  return true
}

/** Esegue gli script approvati: per un task (`taskId`) o solo come prova. */
export const runCheck = (folder: string, sessionId: string, taskId: string): boolean =>
  command(sessionId, async () => {
    const out = await follow(folder, (runId) =>
      window.desktop.planning.execution.check(folder, sessionId, taskId, runId),
    )
    if (!out) return
    const bad = out.checks.find((c) => !c.ok)
    patch({
      checks: taskId ? null : out.checks,
      error: bad ? `Il controllo «${bad.name}» è fallito.` : '',
    })
    note(bad ? `Controlli: «${bad.name}» fallito` : 'Controlli superati')
  })

export const runFix = (folder: string, sessionId: string, taskId: string): boolean =>
  command(sessionId, async () => {
    const out = await follow(folder, (runId) =>
      window.desktop.planning.execution.fix(folder, sessionId, taskId, runId),
    )
    if (out) report(out)
  })

export const runInstall = (folder: string, sessionId: string, installId: string): boolean =>
  command(sessionId, async () => {
    const out = await follow(folder, (runId) =>
      window.desktop.planning.execution.install(folder, sessionId, installId, runId),
    )
    if (!out) return
    note(out.message.split('\n')[0] ?? '')
    patch({
      error: out.ok ? '' : `Installazione fallita (annotata in BUGS.md):\n${out.message.slice(-1500)}`,
    })
  })

/** Si ferma dopo il task in corso. */
export function pauseExecution(): void {
  patch({ pausing: true })
}

/** Interrompe subito il task in corso, senza scrivere i suoi file. */
export async function abortExecution(): Promise<void> {
  if (!current?.running) return
  patch({ pausing: true })
  await window.desktop.planning.cancel(current.runId)
  await loop
}

/** Dopo una decisione presa a mano l'esito precedente non vale più. */
export function clearExecutionResult(): void {
  if (current && !current.running) patch({ session: null, error: '' })
}
