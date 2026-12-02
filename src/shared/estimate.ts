import { addDaysToKey } from './dates'
import { newId, newSprint, newTask, nowIso, PALETTE } from './factories'
import type { Estimate, EstimateResult, Sprint, Task } from './types'

const table = (header: string[], rows: string[][]): string =>
  [
    `| ${header.join(' | ')} |`,
    `| ${header.map(() => '---').join(' | ')} |`,
    ...rows.map((row) => `| ${row.map((c) => c.replace(/\|/g, '\\|').replace(/\n/g, ' ')).join(' | ')} |`),
  ].join('\n')

const list = (items: string[]): string => items.map((i) => `- ${i}`).join('\n')

/** Documento Markdown (stima + pianificazione) generato dalla stima strutturata. */
export function estimateToMarkdown(name: string, r: EstimateResult): string {
  const taskHours = r.tasks.reduce((sum, t) => sum + t.hours, 0)
  const byId = new Map(r.tasks.map((t) => [t.id, t]))
  const parts: string[] = [
    `# Stima del Progetto${name ? `: ${name}` : ''}`,
    '## Obiettivo del Progetto',
    r.objective,
    '## Classificazione Progetto',
    `${r.classification} · complessità: ${r.complexity}`,
    '## Funzionalità Principali',
    list(r.features),
    '## Stima Effort',
    table(
      ['Task', 'Area', 'Ore'],
      [
        ...r.tasks.map((t) => [t.title, t.area, String(t.hours)]),
        ['Buffer imprevisti', '', String(r.bufferHours)],
        ['Richieste di modifica', '', String(r.changeRequestHours)],
        ['**Totale**', '', `**${r.totalHours}** (${r.totalDays} gg)`],
      ],
    ),
    `Ore di sviluppo dei soli task: ${taskHours}.`,
    '## Vincoli e Assunzioni',
    list(r.assumptions),
    '## Criticità e Rischi',
    list(r.risks),
    '# Pianificazione Settimanale',
    ...r.sprints.flatMap((s, i) => {
      const hours = s.taskIds.reduce((sum, id) => sum + (byId.get(id)?.hours ?? 0), 0)
      return [
        `## Sprint ${i + 1}: ${s.name}`,
        `**Settimana ${s.weekNumber}${s.durationWeeks > 1 ? `–${s.weekNumber + s.durationWeeks - 1}` : ''}** · ${hours} h`,
        `**Obiettivo:** ${s.goal}`,
        list(s.taskIds.map((id) => byId.get(id)?.title ?? id)),
        `**Risultato atteso:** ${s.outcome}`,
      ]
    }),
  ]
  return `${parts.join('\n\n')}\n`
}

/**
 * Trasforma una stima in sprint e task pronti da salvare.
 * `startDate` è il lunedì della prima settimana ('YYYY-MM-DD').
 */
export function planFromEstimate(
  estimate: Estimate,
  options: { projectId: string; startDate: string },
): { sprints: Sprint[]; tasks: Task[] } {
  const { result } = estimate
  const sprints: Sprint[] = []
  const tasks: Task[] = []
  const placed = new Set<string>()

  result.sprints.forEach((es, index) => {
    const startDate = addDaysToKey(options.startDate, (Math.max(es.weekNumber, 1) - 1) * 7)
    const dueDate = addDaysToKey(startDate, Math.max(es.durationWeeks, 1) * 7 - 3) // venerdì dell'ultima settimana
    const sprint = newSprint(options.projectId, {
      id: newId(),
      name: es.name,
      description: [es.goal, es.outcome && `Risultato atteso: ${es.outcome}`].filter(Boolean).join('\n\n'),
      color: PALETTE[(index + 1) % PALETTE.length],
      startDate,
      dueDate,
      status: index === 0 ? 'active' : 'planning',
      estimateId: estimate.id,
    })
    sprints.push(sprint)
    for (const taskId of es.taskIds) {
      const et = result.tasks.find((t) => t.id === taskId)
      if (!et || placed.has(taskId)) continue
      placed.add(taskId)
      tasks.push(toTask(et, estimate.id, options.projectId, sprint.id, dueDate, index === 0))
    }
  })

  // Task non assegnati a nessuno sprint: finiscono nel backlog del progetto.
  for (const et of result.tasks) {
    if (!placed.has(et.id)) tasks.push(toTask(et, estimate.id, options.projectId, null, null, false))
  }
  return { sprints, tasks }
}

function toTask(
  et: EstimateResult['tasks'][number],
  estimateId: string,
  projectId: string,
  sprintId: string | null,
  dueDate: string | null,
  active: boolean,
): Task {
  return newTask({
    title: et.title,
    description: et.description,
    projectId,
    sprintId,
    estimateId,
    dueDate,
    estimateMinutes: Math.round(et.hours * 60),
    status: sprintId ? (active ? 'todo' : 'backlog') : 'backlog',
    tags: et.area ? [et.area] : [],
    createdAt: nowIso(),
  })
}

// ───────────── Normalizzazione dell'output AI ─────────────

type Loose = Record<string, unknown>
const asStr = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v.trim() : fallback)
const asNum = (v: unknown, fallback = 0): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback
const asStrList = (v: unknown): string[] =>
  Array.isArray(v)
    ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim())
    : []
const asObjList = (v: unknown): Loose[] =>
  Array.isArray(v) ? (v.filter((x) => x && typeof x === 'object') as Loose[]) : []

/**
 * Rende coerente l'output dell'AI: id dei task unici, sprint che puntano solo a task esistenti,
 * totali ricalcolati se mancano o non tornano.
 */
export function normalizeEstimateResult(raw: unknown): EstimateResult {
  const r = (raw ?? {}) as Loose
  const seen = new Set<string>()
  const tasks = asObjList(r.tasks).map((t, i) => {
    let id = asStr(t.id) || `t${i + 1}`
    while (seen.has(id)) id = `${id}-${i + 1}`
    seen.add(id)
    return {
      id,
      title: asStr(t.title, `Task ${i + 1}`),
      description: asStr(t.description),
      hours: Math.max(0, Math.round(asNum(t.hours))),
      area: asStr(t.area),
    }
  })
  const sprints = asObjList(r.sprints).map((s, i) => ({
    name: asStr(s.name, `Sprint ${i + 1}`),
    goal: asStr(s.goal),
    outcome: asStr(s.outcome),
    weekNumber: Math.max(1, Math.round(asNum(s.weekNumber, i + 1))),
    durationWeeks: Math.max(1, Math.round(asNum(s.durationWeeks, 1))),
    taskIds: asStrList(s.taskIds).filter((id) => seen.has(id)),
  }))
  const taskHours = tasks.reduce((sum, t) => sum + t.hours, 0)
  const bufferHours = Math.max(0, Math.round(asNum(r.bufferHours)))
  const changeRequestHours = Math.max(0, Math.round(asNum(r.changeRequestHours)))
  const computedTotal = taskHours + bufferHours + changeRequestHours
  const declaredTotal = Math.round(asNum(r.totalHours))
  const totalHours = declaredTotal >= taskHours ? declaredTotal : computedTotal
  return {
    objective: asStr(r.objective),
    classification: asStr(r.classification),
    complexity: asStr(r.complexity),
    features: asStrList(r.features),
    tasks,
    bufferHours,
    changeRequestHours,
    totalHours,
    totalDays: Math.ceil(totalHours / 8),
    assumptions: asStrList(r.assumptions),
    risks: asStrList(r.risks),
    sprints,
  }
}
