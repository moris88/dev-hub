// Registrazione del tempo reale sui task e confronto stima vs reale della settimana. Puro e testato.
import { newId, nowIso } from '../factories'
import { DEFAULT_TASK_MINUTES } from '../taskSlots'
import { entryMinutes } from '../time'
import type { Task } from '../types'

/** Una riga del popup «Registra»: ore reali (minuti) e se il task è terminato. */
export interface TaskLogItem {
  taskId: string
  minutes: number
  done: boolean
}

/** Righe valide: minuti interi tra 1 e 24 h, oppure 0 con «terminato»; un task una volta sola. */
export function cleanLogItems(items: TaskLogItem[]): TaskLogItem[] {
  const seen = new Set<string>()
  return items.flatMap((item) => {
    const minutes = Number.isFinite(item.minutes) ? Math.round(item.minutes) : 0
    if (!item.taskId || seen.has(item.taskId) || minutes < 0 || minutes > 24 * 60) return []
    if (minutes === 0 && !item.done) return []
    seen.add(item.taskId)
    return [{ taskId: item.taskId, minutes, done: item.done }]
  })
}

/**
 * Applica la registrazione al task: un intervallo nel giorno indicato (dalle 09:00, ora locale, come
 * l'aggiunta a mano) e, con «terminato», lo stato completato. La ricorrenza la gestisce lo store.
 */
export function logTask(task: Task, day: string, item: TaskLogItem, at = nowIso()): Task {
  const start = new Date(`${day}T09:00:00`)
  const entries =
    item.minutes > 0
      ? [
          ...task.timeEntries,
          {
            id: newId(),
            start: start.toISOString(),
            end: new Date(start.getTime() + item.minutes * 60_000).toISOString(),
          },
        ]
      : task.timeEntries
  return {
    ...task,
    timeEntries: entries,
    ...(item.done
      ? {
          completed: true,
          status: 'done' as const,
          completedAt: task.completedAt ?? at,
        }
      : {}),
    updatedAt: at,
  }
}

/** Minuti registrati sul task tra `from` (incluso) e `to` (escluso), per data di inizio dell'intervallo. */
export function minutesBetween(
  task: Pick<Task, 'timeEntries'>,
  from: Date,
  to: Date,
  now = new Date(),
): number {
  return task.timeEntries
    .filter((e) => {
      const t = new Date(e.start).getTime()
      return t >= from.getTime() && t < to.getTime()
    })
    .reduce((sum, e) => sum + entryMinutes(e, now), 0)
}

export interface EstimateRow {
  taskId: string
  title: string
  project: string
  estimateMinutes: number
  /** true se la stima è quella predefinita (task senza stima). */
  defaultEstimate: boolean
  /** Tempo registrato nella settimana. */
  actualMinutes: number
  /** Tempo registrato in tutto (anche nelle settimane precedenti). */
  totalMinutes: number
  completed: boolean
}

export interface EstimateComparison {
  rows: EstimateRow[]
  estimateMinutes: number
  actualMinutes: number
  /** (reale − stima) / stima in %, arrotondato; null se la stima totale è 0. */
  deviationPct: number | null
}

export const deviation = (estimate: number, actual: number): number | null =>
  estimate > 0 ? Math.round(((actual - estimate) / estimate) * 100) : null

/**
 * Stima vs reale della settimana: i task con tempo registrato nella settimana o completati in essa.
 * La stima di un task completato si confronta col suo totale, quella di un task aperto col tempo della settimana.
 */
export function compareEstimates(
  tasks: Task[],
  projectName: (id: string | null) => string,
  from: Date,
  to: Date,
  now = new Date(),
): EstimateComparison {
  const inWeek = (iso: string | null) => {
    if (!iso) return false
    const t = new Date(iso).getTime()
    return t >= from.getTime() && t < to.getTime()
  }
  const rows = tasks
    .filter((t) => !t.deletedAt)
    .map((t): EstimateRow => {
      const actual = minutesBetween(t, from, to, now)
      const total = t.timeEntries.reduce((sum, e) => sum + entryMinutes(e, now), 0)
      return {
        taskId: t.id,
        title: t.title,
        project: projectName(t.projectId),
        estimateMinutes: t.estimateMinutes ?? DEFAULT_TASK_MINUTES,
        defaultEstimate: t.estimateMinutes === null,
        actualMinutes: Math.round(actual),
        totalMinutes: Math.round(total),
        completed: t.completed && inWeek(t.completedAt),
      }
    })
    .filter((r) => r.actualMinutes > 0 || r.completed)
    .sort((a, b) => a.project.localeCompare(b.project) || a.title.localeCompare(b.title))
  const estimateMinutes = rows.reduce((sum, r) => sum + r.estimateMinutes, 0)
  const actualMinutes = rows.reduce((sum, r) => sum + (r.completed ? r.totalMinutes : r.actualMinutes), 0)
  return {
    rows,
    estimateMinutes,
    actualMinutes,
    deviationPct: deviation(estimateMinutes, actualMinutes),
  }
}

/** Istantanea salvata della retrospettiva di una settimana (`retroreports/<id>.json`): non si ricalcola. */
export interface RetroReport {
  id: string
  /** Lunedì della settimana (AAAA-MM-GG). */
  weekKey: string
  weekLabel: string
  createdAt: string
  updatedAt: string
  /** Ore per tipologia di slot del calendario (assenze escluse). */
  hoursByType: { label: string; minutes: number }[]
  slotMinutes: number
  comparison: EstimateComparison
  completedCount: number
  note: string
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : 0)
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
const rec = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' ? (v as Record<string, unknown>) : {}

export function newRetroReport(
  input: Omit<RetroReport, 'id' | 'createdAt' | 'updatedAt'>,
  at = nowIso(),
): RetroReport {
  return { ...input, id: newId(), createdAt: at, updatedAt: at }
}

/** Lettura difensiva di un report salvato (file modificati a mano o di versioni future). */
export function normalizeRetroReport(raw: unknown): RetroReport {
  const o = rec(raw)
  const c = rec(o.comparison)
  const rows = (Array.isArray(c.rows) ? c.rows : []).map(rec).map(
    (r): EstimateRow => ({
      taskId: text(r.taskId, 64),
      title: text(r.title, 300),
      project: text(r.project, 200),
      estimateMinutes: num(r.estimateMinutes),
      defaultEstimate: r.defaultEstimate === true,
      actualMinutes: num(r.actualMinutes),
      totalMinutes: num(r.totalMinutes),
      completed: r.completed === true,
    }),
  )
  const estimateMinutes = num(c.estimateMinutes)
  const actualMinutes = num(c.actualMinutes)
  const createdAt = text(o.createdAt, 40) || nowIso()
  return {
    id: text(o.id, 64) || newId(),
    weekKey: /^\d{4}-\d{2}-\d{2}$/.test(text(o.weekKey, 10)) ? text(o.weekKey, 10) : '',
    weekLabel: text(o.weekLabel, 100),
    createdAt,
    updatedAt: text(o.updatedAt, 40) || createdAt,
    hoursByType: (Array.isArray(o.hoursByType) ? o.hoursByType : [])
      .map(rec)
      .map((h) => ({ label: text(h.label, 100), minutes: num(h.minutes) }))
      .filter((h) => h.label),
    slotMinutes: num(o.slotMinutes),
    comparison: {
      rows,
      estimateMinutes,
      actualMinutes,
      deviationPct: deviation(estimateMinutes, actualMinutes),
    },
    completedCount: num(o.completedCount),
    note: text(o.note, 20_000),
  }
}

/** Ore per tipologia a partire da coppie (etichetta, minuti), nell'ordine della prima comparsa. */
export function groupHours(
  items: { label: string; minutes: number }[],
): { label: string; minutes: number }[] {
  const map = new Map<string, number>()
  for (const item of items) map.set(item.label, (map.get(item.label) ?? 0) + item.minutes)
  return [...map].map(([label, minutes]) => ({ label, minutes: Math.round(minutes) }))
}

export interface RetroTrendPoint {
  weekKey: string
  weekLabel: string
  estimateMinutes: number
  actualMinutes: number
  deviationPct: number | null
  slotMinutes: number
  completedCount: number
}

/** Statistiche sui report salvati: una riga per settimana (l'ultimo report salvato), in ordine di data. */
export function retroTrend(reports: RetroReport[]): {
  points: RetroTrendPoint[]
  estimateMinutes: number
  actualMinutes: number
  deviationPct: number | null
} {
  const latest = new Map<string, RetroReport>()
  for (const r of reports) {
    const prev = latest.get(r.weekKey)
    if (!prev || prev.createdAt < r.createdAt) latest.set(r.weekKey, r)
  }
  const points = [...latest.values()]
    .sort((a, b) => a.weekKey.localeCompare(b.weekKey))
    .map((r) => ({
      weekKey: r.weekKey,
      weekLabel: r.weekLabel,
      estimateMinutes: r.comparison.estimateMinutes,
      actualMinutes: r.comparison.actualMinutes,
      deviationPct: r.comparison.deviationPct,
      slotMinutes: r.slotMinutes,
      completedCount: r.completedCount,
    }))
  const estimateMinutes = points.reduce((s, p) => s + p.estimateMinutes, 0)
  const actualMinutes = points.reduce((s, p) => s + p.actualMinutes, 0)
  return { points, estimateMinutes, actualMinutes, deviationPct: deviation(estimateMinutes, actualMinutes) }
}

/** Documento Markdown della retrospettiva (per «Crea documento»). */
export function retroMarkdown(input: {
  weekLabel: string
  completed: { title: string; project: string; minutes: number | null }[]
  comparison: EstimateComparison
  note: string
  format: (minutes: number) => string
}): string {
  const { comparison: c, format } = input
  const lines = [
    `# Retrospettiva ${input.weekLabel}`,
    '',
    `## Task completati (${input.completed.length})`,
    '',
  ]
  const projects = [...new Set(input.completed.map((r) => r.project))].sort()
  for (const project of projects) {
    lines.push(`### ${project}`, '')
    for (const r of input.completed.filter((x) => x.project === project))
      lines.push(`- ${r.title}${r.minutes ? ` (stima ${format(r.minutes)})` : ''}`)
    lines.push('')
  }
  if (input.completed.length === 0) lines.push('Nessun task completato.', '')
  lines.push('## Stima vs reale', '')
  if (c.rows.length === 0) lines.push('Nessun tempo registrato sui task.', '')
  else {
    lines.push('| Task | Progetto | Stima | Reale |', '| --- | --- | ---: | ---: |')
    for (const r of c.rows)
      lines.push(
        `| ${r.title.replace(/\|/g, '/')} | ${r.project.replace(/\|/g, '/')} | ${format(r.estimateMinutes)} | ${format(r.completed ? r.totalMinutes : r.actualMinutes)} |`,
      )
    const dev = c.deviationPct === null ? '—' : `${c.deviationPct > 0 ? '+' : ''}${c.deviationPct}%`
    lines.push(
      `| **Totale** | | **${format(c.estimateMinutes)}** | **${format(c.actualMinutes)}** (${dev}) |`,
      '',
    )
  }
  if (input.note.trim()) lines.push('## Nota per la prossima settimana', '', input.note.trim(), '')
  return lines.join('\n')
}
