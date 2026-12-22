/**
 * Le operazioni in corso. Ogni planning ha le sue e possono girare insieme; sulla stessa cartella
 * le operazioni che scrivono nei file del progetto (esecuzione, chiusura, comandi) si fanno una alla volta.
 */
interface Run {
  folder: string
  sessionId: string
  writes: boolean
  abort: AbortController
}

const running = new Map<string, Run>()

export function beginRun(
  runId: string,
  folder: string,
  sessionId: string,
  writes: boolean,
): { abort: AbortController; done: () => void } {
  const others = [...running.values()]
  if (running.has(runId) || others.some((r) => r.sessionId === sessionId))
    throw new Error('C’è già un’operazione in corso su questo planning.')
  if (writes && others.some((r) => r.writes && r.folder === folder))
    throw new Error('C’è già un’operazione che scrive nei file di questa cartella: aspetta che finisca.')
  const abort = new AbortController()
  const entry: Run = { folder, sessionId, writes, abort }
  running.set(runId, entry)
  return {
    abort,
    done: () => {
      if (running.get(runId) === entry) running.delete(runId)
    },
  }
}

/** Vero se il planning ha un'operazione in corso (anche di sola scrittura nella sua sessione). */
export function isRunningSession(sessionId: string): boolean {
  return [...running.values()].some((r) => r.sessionId === sessionId)
}

export function cancelRun(runId: unknown): void {
  running.get(String(runId))?.abort.abort()
}
