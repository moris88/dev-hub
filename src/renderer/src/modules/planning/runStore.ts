/**
 * La scrittura dell'AI in corso, per planning: vive fuori dai componenti, così continua anche
 * cambiando sezione. Più planning possono scrivere insieme, uno per sessione.
 */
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

/** Ogni quanto si aggiorna il testo in arrivo: abbastanza fluido, senza un ridisegno per parola. */
const FLUSH_MS = 120

const all = new Map<string, PlanningRun>()
const listeners = new Set<() => void>()

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const emit = () => {
  for (const l of listeners) l()
}
const set = (sessionId: string, run: PlanningRun | null) => {
  if (run) all.set(sessionId, run)
  else all.delete(sessionId)
  emit()
}
const patch = (sessionId: string, runId: string, change: (run: PlanningRun) => Partial<PlanningRun>) => {
  const cur = all.get(sessionId)
  if (cur?.runId === runId) set(sessionId, { ...cur, ...change(cur) })
}

/** La scrittura in corso (o l'ultima, finché non si chiude) del planning. */
export const usePlanningRun = (sessionId: string | null): PlanningRun | null =>
  useSyncExternalStore(subscribe, () => (sessionId ? (all.get(sessionId) ?? null) : null))

/** Gli id dei planning con una scrittura in corso (una stringa, per una lettura stabile). */
export const useWritingSessions = (): string[] =>
  useSyncExternalStore(subscribe, () =>
    [...all.values()]
      .filter((r) => !r.done)
      .map((r) => r.sessionId)
      .join(','),
  )
    .split(',')
    .filter(Boolean)

/** Avvia una scrittura per il planning; false se ne ha già una in corso. */
export function startRun(
  folder: string,
  sessionId: string,
  kind: GenerateKind,
  instruction: string,
): boolean {
  if (all.get(sessionId) && !all.get(sessionId)?.done) return false
  const runId = crypto.randomUUID()
  set(sessionId, {
    runId,
    sessionId,
    kind,
    status: 'Preparo…',
    text: '',
    done: false,
    result: null,
    error: '',
  })
  // I frammenti dell'AI arrivano uno per uno: si raggruppano per non ridisegnare la vista a ogni parola.
  let buffered = ''
  let timer: ReturnType<typeof setTimeout> | null = null
  const flush = () => {
    if (timer !== null) clearTimeout(timer)
    timer = null
    if (!buffered) return
    const chunk = buffered
    buffered = ''
    patch(sessionId, runId, (r) => ({ text: r.text + chunk }))
  }
  const off = window.desktop.planning.onProgress((p) => {
    if (p.runId !== runId) return
    if (p.type === 'status') {
      flush()
      patch(sessionId, runId, () => ({ status: p.text }))
      return
    }
    buffered += p.text
    timer ??= setTimeout(flush, FLUSH_MS)
  })
  window.desktop.planning
    .generate(folder, sessionId, { runId, kind, instruction })
    .then((result) => {
      flush()
      patch(sessionId, runId, () => ({ done: true, result }))
    })
    .catch((e) => {
      flush()
      patch(sessionId, runId, () => ({ done: true, error: cleanError(e) }))
    })
    .finally(off)
  return true
}

export async function cancelRun(sessionId: string): Promise<void> {
  const cur = all.get(sessionId)
  if (cur && !cur.done) await window.desktop.planning.cancel(cur.runId)
}

/** Toglie l'esito di una scrittura finita (già mostrato o non più utile). */
export function clearRun(sessionId: string): void {
  if (all.get(sessionId)?.done) set(sessionId, null)
}
