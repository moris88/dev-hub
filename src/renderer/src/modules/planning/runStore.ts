/** La scrittura dell'AI in corso: vive fuori dai componenti, così continua anche cambiando sezione. */
import type { GenerateKind, GenerateResult } from '@shared/planning/types'
import { useSyncExternalStore } from 'react'
import { cleanError } from '../git/HistoryTab'

export interface PlanningRun {
  runId: string
  sessionId: string
  kind: GenerateKind
  status: string
  text: string
  done: boolean
  result: GenerateResult | null
  error: string
}

let current: PlanningRun | null = null
const listeners = new Set<() => void>()
const publish = (next: PlanningRun | null) => {
  current = next
  for (const l of listeners) l()
}
const patch = (runId: string, change: (run: PlanningRun) => Partial<PlanningRun>) => {
  if (current?.runId === runId) publish({ ...current, ...change(current) })
}

export const usePlanningRun = (): PlanningRun | null =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => current,
  )

/** Avvia una scrittura; false se ce n'è già una in corso. */
export function startRun(
  folder: string,
  sessionId: string,
  kind: GenerateKind,
  instruction: string,
): boolean {
  if (current && !current.done) return false
  const runId = crypto.randomUUID()
  publish({ runId, sessionId, kind, status: 'Preparo…', text: '', done: false, result: null, error: '' })
  const off = window.desktop.planning.onProgress((p) => {
    if (p.runId !== runId) return
    patch(runId, (r) => (p.type === 'status' ? { status: p.text } : { text: r.text + p.text }))
  })
  window.desktop.planning
    .generate(folder, sessionId, { runId, kind, instruction })
    .then((result) => patch(runId, () => ({ done: true, result })))
    .catch((e) => patch(runId, () => ({ done: true, error: cleanError(e) })))
    .finally(off)
  return true
}

export async function cancelRun(): Promise<void> {
  if (current && !current.done) await window.desktop.planning.cancel(current.runId)
}

export function clearRun(): void {
  if (current?.done) publish(null)
}
