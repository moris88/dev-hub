// Stime create a mano (senza AI): bozza modificabile ↔ EstimateResult, sprint generati dai task.
import { normalizeEstimateResult } from './estimate'
import type { EstimateResult, EstimateSprint, EstimateTask } from './types'

/** Modello registrato sulle stime scritte a mano (al posto del nome del modello AI). */
export const MANUAL_MODEL = 'manuale'
export const DEFAULT_WEEK_HOURS = 40

export interface ManualDraft {
  objective: string
  classification: string
  complexity: string
  /** Una voce per riga. */
  features: string
  tasks: EstimateTask[]
  bufferHours: number
  changeRequestHours: number
  assumptions: string
  risks: string
  sprints: EstimateSprint[]
}

const lines = (text: string): string[] =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

export const emptyTask = (n: number): EstimateTask => ({
  id: `t${Date.now().toString(36)}${n}`,
  title: '',
  description: '',
  hours: 0,
  area: '',
})

export function draftFromResult(r: EstimateResult): ManualDraft {
  return {
    objective: r.objective,
    classification: r.classification,
    complexity: r.complexity,
    features: r.features.join('\n'),
    tasks: r.tasks,
    bufferHours: r.bufferHours,
    changeRequestHours: r.changeRequestHours,
    assumptions: r.assumptions.join('\n'),
    risks: r.risks.join('\n'),
    sprints: r.sprints,
  }
}

export const emptyDraft = (): ManualDraft => ({
  objective: '',
  classification: '',
  complexity: '',
  features: '',
  tasks: [emptyTask(1)],
  bufferHours: 0,
  changeRequestHours: 0,
  assumptions: '',
  risks: '',
  sprints: [],
})

/** Bozza → risultato coerente: task senza titolo scartati, totali sempre ricalcolati. */
export function resultFromDraft(d: ManualDraft): EstimateResult {
  const tasks = d.tasks.filter((t) => t.title.trim())
  const total =
    tasks.reduce((s, t) => s + Math.max(0, Math.round(t.hours)), 0) +
    Math.max(0, Math.round(d.bufferHours)) +
    Math.max(0, Math.round(d.changeRequestHours))
  return normalizeEstimateResult({
    objective: d.objective.trim(),
    classification: d.classification.trim(),
    complexity: d.complexity.trim(),
    features: lines(d.features),
    tasks,
    bufferHours: d.bufferHours,
    changeRequestHours: d.changeRequestHours,
    totalHours: total,
    assumptions: lines(d.assumptions),
    risks: lines(d.risks),
    sprints: d.sprints,
  })
}

/**
 * Sprint settimanali dai task, nell'ordine dato: si riempie una settimana fino a `weekHours`;
 * un task più lungo di una settimana occupa uno sprint di più settimane.
 */
export function autoSprints(tasks: EstimateTask[], weekHours = DEFAULT_WEEK_HOURS): EstimateSprint[] {
  const cap = Math.max(1, weekHours)
  const sprints: EstimateSprint[] = []
  let week = 1
  let current: EstimateTask[] = []
  let hours = 0
  const close = () => {
    if (!current.length) return
    const weeks = Math.max(1, Math.ceil(hours / cap))
    sprints.push({
      name: `Sprint ${sprints.length + 1}`,
      goal: current.map((t) => t.title).join(', '),
      outcome: '',
      weekNumber: week,
      durationWeeks: weeks,
      taskIds: current.map((t) => t.id),
    })
    week += weeks
    current = []
    hours = 0
  }
  for (const t of tasks.filter((x) => x.title.trim())) {
    const h = Math.max(0, t.hours)
    if (current.length && hours + h > cap) close()
    current.push(t)
    hours += h
  }
  close()
  return sprints
}
