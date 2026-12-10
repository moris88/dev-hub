/** Riepilogo di una sessione per l'elenco dei planning (puro). */
import type { DocName, PlanningSession, PlanningStatus, PlanningSummary } from './types'

const DOC_ORDER: DocName[] = ['PLAN', 'TODO', 'ENDING', 'TESTING', 'BUGS', 'CLAUDE', 'README']

export const STATUS_LABELS: Record<PlanningStatus, string> = {
  planning: 'In pianificazione',
  running: 'In esecuzione',
  waiting: 'In attesa',
  done: 'Concluso',
  paused: 'In pausa',
  archived: 'Archiviato',
}

/**
 * In archivio: concluso se chiuso con «Concludi», altrimenti archiviato (abbandonato o sostituito).
 * Attivo: in pausa se lasciato con «Esci», poi secondo il passo; in esecuzione con un task `[~]`
 * o nella chiusura, in attesa tra un task e l'altro.
 */
export function planningStatus(session: PlanningSession, archived: boolean): PlanningStatus {
  if (archived) return session.phase === 'completed' ? 'done' : 'archived'
  if (session.phase === 'completed') return 'done'
  if (session.phase === 'paused') return 'paused'
  if (session.step === 'closing') return 'running'
  if (session.step !== 'execution') return 'planning'
  return session.tasks.some((t) => t.status === 'running') ? 'running' : 'waiting'
}

export function summarize(session: PlanningSession, file = ''): PlanningSummary {
  const first = session.requirements.functional.split('\n').find((l) => l.trim()) ?? ''
  return {
    id: session.id,
    status: planningStatus(session, !!file),
    file,
    scenario: session.scenario,
    step: session.step,
    title: first.trim().slice(0, 120),
    tasksDone: session.tasks.filter((t) => t.status === 'done').length,
    tasksTotal: session.tasks.length,
    docs: DOC_ORDER.filter((d) => session.drafts[d]?.trim()),
    recap: !!session.recap.trim(),
    updatedAt: session.updatedAt,
  }
}

/** Percorsi unici (senza distinguere maiuscole su Windows), il più recente in testa, al massimo `max`. */
export function rememberPath(list: string[], folder: string, max = 30): string[] {
  const key = (p: string) => p.replace(/[\\/]+$/, '').toLowerCase()
  return [folder, ...list.filter((p) => key(p) !== key(folder))].slice(0, max)
}
