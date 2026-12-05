/** Un solo lavoro alla volta per cartella (scritture dell'AI, esecuzione, ripristini). */
const running = new Map<string, { folder: string; abort: AbortController }>()

export function beginRun(runId: string, folder: string): { abort: AbortController; done: () => void } {
  if (running.has(runId) || [...running.values()].some((r) => r.folder === folder))
    throw new Error('C’è già un’operazione in corso in questa cartella.')
  const abort = new AbortController()
  const entry = { folder, abort }
  running.set(runId, entry)
  return {
    abort,
    done: () => {
      if (running.get(runId) === entry) running.delete(runId)
    },
  }
}

export function cancelRun(runId: unknown): void {
  running.get(String(runId))?.abort.abort()
}
