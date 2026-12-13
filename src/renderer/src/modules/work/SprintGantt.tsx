import { localDateKey } from '@shared/dates'
import { buildGantt, keyFromDay, projectSpan } from '@shared/sprint-gantt'
import type { Project, Sprint, Task } from '@shared/types'
import { useMemo, useState } from 'react'
import { chip, Empty, SectionTitle } from '../../components/ui'
import { formatHours } from '../../lib/labels'
import { SprintGanttRow } from './SprintGanttRow'

const shortDate = (key: string) =>
  new Date(`${key}T00:00`).toLocaleDateString('it-IT', {
    day: '2-digit',
    month: 'short',
  })

/** Gantt degli sprint di un progetto: quanto tempo c'è, barre nel tempo e avanzamento dei task. */
export function SprintGantt({
  projects,
  sprints,
  tasks,
}: {
  projects: Project[]
  sprints: Sprint[]
  tasks: Task[]
}) {
  const today = localDateKey()
  const withDates = (projectId: string) =>
    sprints.some((s) => s.projectId === projectId && s.startDate && s.dueDate)
  const [picked, setPicked] = useState<string | null>(null)
  const selected =
    projects.find((p) => p.id === picked) ?? projects.find((p) => withDates(p.id)) ?? projects[0]

  const model = useMemo(
    () =>
      selected
        ? buildGantt(
            sprints.filter((s) => s.projectId === selected.id && !s.deletedAt),
            tasks,
            today,
          )
        : null,
    [selected, sprints, tasks, today],
  )

  if (!selected || !model) return <Empty>Crea un progetto per vedere il Gantt degli sprint.</Empty>
  const span = projectSpan(selected, sprints, tasks, today)
  const trackSpan = model.to - model.from + 1

  return (
    <section className="space-y-3">
      <SectionTitle>Gantt degli sprint</SectionTitle>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Progetto del Gantt">
        {projects.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={p.id === selected.id}
            onClick={() => setPicked(p.id)}
            className={chip(p.id === selected.id, true)}
          >
            <span className="mr-1.5 inline-block h-2 w-2" style={{ background: p.color }} />
            {p.name}
          </button>
        ))}
      </div>
      <p className="text-slate-400 text-xs">
        {span.start && span.end ? (
          <>
            Dal {shortDate(span.start)} al {shortDate(span.end)} · {span.totalDays} giorni nel progetto ·{' '}
            {span.daysLeft} giorni alla scadenza finale · {formatHours(span.openMinutes)} stimate ancora
            aperte
          </>
        ) : (
          'Nessuno sprint con data di inizio e scadenza: il Gantt si popola quando li imposti.'
        )}
      </p>
      {model.bars.length > 0 && (
        <div className="border border-slate-800">
          <div className="flex items-center gap-3 border-slate-800 border-b px-3 py-1.5 text-slate-500 text-xs">
            <span className="w-56 shrink-0">Sprint</span>
            <div className="relative h-4 min-w-0 flex-1">
              {model.ticks.map((tick) => (
                <span
                  key={tick.day}
                  className="absolute top-0 -translate-x-1/2 whitespace-nowrap"
                  style={{ left: `${tick.pct}%` }}
                >
                  {shortDate(keyFromDay(tick.day))}
                </span>
              ))}
            </div>
          </div>
          <ul className="divide-y divide-slate-800">
            {model.bars.map((bar) => (
              <SprintGanttRow key={bar.sprint.id} bar={bar} todayPct={model.todayPct} />
            ))}
          </ul>
          <p className="border-slate-800 border-t px-3 py-1.5 text-slate-500 text-xs">
            Linea chiara: oggi ({shortDate(today)}). Barra piena: task completati. Bordo rosso: scadenza
            passata. Finestra: {trackSpan} giorni.
          </p>
        </div>
      )}
      {model.undated.length > 0 && (
        <p className="text-slate-500 text-xs">
          Senza date, quindi non nel Gantt: {model.undated.map((s) => s.name).join(', ')}.
        </p>
      )}
    </section>
  )
}
