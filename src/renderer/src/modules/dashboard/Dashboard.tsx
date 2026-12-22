import { getMonday, TYPE_LABELS, weekKey } from '@shared/planner/scheduler'
import { burndown, computeStats, minutesByType } from '@shared/stats'
import { useAtomValue, useSetAtom } from 'jotai'
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileQuestion,
  Gauge,
  Hourglass,
  ListTodo,
  Timer,
} from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import {
  type BarRow,
  ChartCard,
  CRITICAL,
  GroupedBars,
  HBars,
  LineChart,
  Meter,
} from '../../components/charts'
import { SeasonBanner } from '../../components/SeasonBanner'
import { Badge, chip, Empty, PageHeader } from '../../components/ui'
import { PRIORITY_COLOR, PRIORITY_LABEL, STATUS_LABEL } from '../../lib/labels'
import { useChartColors } from '../../lib/useChartColors'
import {
  focusTaskAtom,
  plannerDataAtom,
  projectsAtom,
  sprintsAtom,
  tasksAtom,
  viewAtom,
} from '../../store/atoms'

const hours = (minutes: number) => `${Math.round((minutes / 60) * 10) / 10} h`
const dayMonth = (key: string) => `${key.slice(8, 10)}/${key.slice(5, 7)}`
const DUE_LABEL: Record<string, string> = {
  overdue: 'Scaduti',
  today: 'Oggi',
  week: 'Entro 7 giorni',
  later: 'Più avanti',
  none: 'Senza scadenza',
}
const TYPE_ORDER = [
  'PROJECT_P1',
  'PROJECT_P2',
  'PROJECT_P3',
  'MEETING',
  'EMERGENCY',
  'FIXED',
  'LEAVE',
  'VACATION',
  'CUSTOM',
]
const WEEK_OPTIONS = [4, 8, 12]

function Tile({
  icon: Icon,
  label,
  value,
  note,
  tone = 'text-white',
  onClick,
  children,
}: {
  icon: typeof ListTodo
  label: string
  value: string | number
  note?: string
  tone?: string
  onClick?: () => void
  children?: ReactNode
}) {
  const body = (
    <>
      <Icon size={16} className="text-slate-500" />
      <div className={`mt-1.5 font-semibold text-2xl ${tone}`}>{value}</div>
      <div className="text-slate-400 text-xs">{label}</div>
      {note && <div className="mt-0.5 text-slate-500 text-xs">{note}</div>}
      {children && <div className="mt-2">{children}</div>}
    </>
  )
  const cls = 'border border-slate-800 bg-slate-900 p-3.5 text-left'
  return onClick ? (
    <button type="button" onClick={onClick} className={`${cls} hover:border-slate-600`}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  )
}

export function Dashboard() {
  const tasks = useAtomValue(tasksAtom)
  const projects = useAtomValue(projectsAtom)
  const sprints = useAtomValue(sprintsAtom)
  const planner = useAtomValue(plannerDataAtom)
  const setView = useSetAtom(viewAtom)
  const setFocus = useSetAtom(focusTaskAtom)
  const [weeks, setWeeks] = useState(8)
  const [sprintId, setSprintId] = useState('')
  const colors = useChartColors()

  const now = useMemo(() => new Date(), [])
  const stats = useMemo(
    () => computeStats(tasks, projects, sprints, now, weeks),
    [tasks, projects, sprints, now, weeks],
  )
  const calendar = useMemo(() => {
    const events = planner.weeks[weekKey(getMonday(now))]?.events ?? []
    const byType = minutesByType(events)
    return TYPE_ORDER.filter((t) => byType[t]).map((t) => ({
      type: t,
      minutes: byType[t] ?? 0,
    }))
  }, [planner.weeks, now])

  const today = new Date().toISOString().slice(0, 10)
  const dueList = useMemo(
    () =>
      tasks
        .filter((t) => !t.deletedAt && !t.completed && t.status !== 'archived' && t.dueDate)
        .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
        .slice(0, 8),
    [tasks],
  )
  const openTask = (id: string) => {
    setFocus(id)
    setView('work')
  }

  const activeSprints = sprints.filter((sp) => !sp.deletedAt && sp.status === 'active')
  const selectedSprint = activeSprints.find((sp) => sp.id === sprintId) ?? activeSprints[0]
  const burn = useMemo(
    () => (selectedSprint ? burndown(selectedSprint, tasks, now) : []),
    [selectedSprint, tasks, now],
  )
  const h = (m: number | null) => (m === null ? null : Math.round((m / 60) * 10) / 10)

  const trend = stats.completedLast7 - stats.createdLast7
  const weeklyPoints = stats.weekly.map((w) => ({
    label: dayMonth(w.start),
    values: [w.completed, w.created],
  }))
  const weeklySeries = [
    { label: 'Completati', color: colors.primary },
    { label: 'Creati', color: colors.secondary },
  ]
  const statusRows: BarRow[] = stats.byStatus.map((s) => ({
    label: STATUS_LABEL[s.key as keyof typeof STATUS_LABEL],
    value: s.count,
    text: `${s.count}`,
    hint: `${STATUS_LABEL[s.key as keyof typeof STATUS_LABEL]}: ${s.count} task · ${hours(s.minutes)}`,
  }))
  const priorityRows: BarRow[] = stats.byPriority.map((s) => ({
    label: PRIORITY_LABEL[s.key as keyof typeof PRIORITY_LABEL],
    value: s.minutes,
    text: hours(s.minutes),
    hint: `${PRIORITY_LABEL[s.key as keyof typeof PRIORITY_LABEL]}: ${s.count} task · ${hours(s.minutes)}`,
  }))
  const dueRows: BarRow[] = stats.dueBuckets.map((s) => ({
    label: DUE_LABEL[s.key] ?? s.key,
    value: s.count,
    text: `${s.count}`,
    color: s.key === 'overdue' ? CRITICAL : undefined,
  }))
  const projectRows: BarRow[] = stats.projects
    .filter((p) => p.openMinutes > 0)
    .slice(0, 8)
    .map((p) => ({
      label: p.name,
      value: p.openMinutes,
      text: hours(p.openMinutes),
      hint: `${p.name}: ${p.open} task aperti · ${p.done} completati · ${hours(p.openMinutes)} residue`,
    }))
  const calendarRows: BarRow[] = calendar.map((c) => ({
    label: TYPE_LABELS[c.type as keyof typeof TYPE_LABELS] ?? c.type,
    value: c.minutes,
    text: hours(c.minutes),
  }))
  const calendarTotal = calendar.reduce((s, c) => s + c.minutes, 0)

  return (
    <div className="h-full overflow-y-auto px-6 py-5">
      <div className="space-y-4">
        <PageHeader title="Dashboard" text="Quadro d'insieme di progetti, sprint, task, calendario e note." />
        <SeasonBanner />

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 2xl:grid-cols-8">
          <Tile
            icon={ListTodo}
            label="Task aperti"
            value={stats.open}
            note={`${stats.completedTotal} completati in tutto`}
            onClick={() => setView('work')}
          />
          <Tile
            icon={AlertTriangle}
            label="In ritardo"
            value={stats.overdue}
            tone={stats.overdue ? 'text-red-400' : 'text-white'}
            note={stats.overdue ? 'scadenza superata' : 'nessun ritardo'}
            onClick={() => setView('work')}
          />
          <Tile
            icon={CheckCircle2}
            label="Completati (7 giorni)"
            value={stats.completedLast7}
            note={`${stats.createdLast7} creati · ${trend >= 0 ? '+' : ''}${trend} saldo`}
          />
          <Tile
            icon={Clock}
            label="Ore residue stimate"
            value={hours(stats.openMinutes)}
            note="sui task aperti"
          />
          <Tile icon={Gauge} label="Completamento" value={`${stats.completionRate}%`}>
            <Meter value={stats.completionRate} label="Completamento task" />
          </Tile>
          <Tile
            icon={Hourglass}
            label="Ore registrate (7 giorni)"
            value={hours(stats.trackedLast7)}
            note="dal cronometro"
          />
          <Tile
            icon={Timer}
            label="Tempo medio di chiusura"
            value={
              stats.avgCompletionDays === null ? '—' : `${Math.round(stats.avgCompletionDays * 10) / 10} g`
            }
            note="ultimi 30 giorni"
          />
          <Tile
            icon={FileQuestion}
            label="Senza stima"
            value={stats.unestimated}
            note="task aperti da stimare"
          />
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <ChartCard
            className="xl:col-span-2"
            title="Task completati e creati per settimana"
            subtitle="Settimane dal lunedì indicato"
            legend={weeklySeries}
            actions={
              <div role="group" aria-label="Numero di settimane" className="flex gap-1">
                {WEEK_OPTIONS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={weeks === n}
                    onClick={() => setWeeks(n)}
                    className={chip(weeks === n, true)}
                  >
                    {n} sett.
                  </button>
                ))}
              </div>
            }
            table={{
              head: ['Settimana dal', 'Completati', 'Creati'],
              rows: stats.weekly.map((w) => [dayMonth(w.start), w.completed, w.created]),
            }}
          >
            <GroupedBars points={weeklyPoints} series={weeklySeries} />
          </ChartCard>

          <ChartCard
            title="Ore registrate per settimana"
            subtitle="Dal cronometro e dagli inserimenti manuali"
            legend={[{ label: 'Ore', color: colors.tertiary }]}
            table={{
              head: ['Settimana dal', 'Ore'],
              rows: stats.weekly.map((w, i) => [dayMonth(w.start), h(stats.weeklyTracked[i] ?? 0) ?? 0]),
            }}
          >
            <GroupedBars
              points={stats.weekly.map((w, i) => ({
                label: dayMonth(w.start),
                values: [h(stats.weeklyTracked[i] ?? 0) ?? 0],
              }))}
              series={[{ label: 'Ore', color: colors.tertiary }]}
              unit=" h"
            />
          </ChartCard>

          <ChartCard
            title="Stima contro tempo reale"
            subtitle="Task chiusi con tempo registrato, per progetto (ore)"
            legend={[
              { label: 'Stimate', color: colors.primary },
              { label: 'Reali', color: colors.secondary },
            ]}
            table={{
              head: ['Progetto', 'Stimate', 'Reali'],
              rows: stats.accuracy.map((a) => [a.name, hours(a.estimate), hours(a.actual)]),
            }}
          >
            {stats.accuracy.length === 0 ? (
              <p className="py-6 text-center text-slate-500 text-sm">
                Completa task con il cronometro per vedere il confronto.
              </p>
            ) : (
              <GroupedBars
                points={stats.accuracy.map((a) => ({
                  label: a.name.slice(0, 9),
                  values: [h(a.estimate) ?? 0, h(a.actual) ?? 0],
                }))}
                series={[
                  { label: 'Stimate', color: colors.primary },
                  { label: 'Reali', color: colors.secondary },
                ]}
                unit=" h"
              />
            )}
          </ChartCard>

          <ChartCard
            className="xl:col-span-2"
            title="Burndown dello sprint"
            subtitle="Ore residue: linea ideale contro andamento reale"
            legend={[
              { label: 'Ideale', color: colors.primary },
              { label: 'Reale', color: colors.secondary },
            ]}
            actions={
              activeSprints.length > 1 ? (
                <select
                  aria-label="Sprint"
                  value={selectedSprint?.id ?? ''}
                  onChange={(e) => setSprintId(e.target.value)}
                  className="border border-slate-700 bg-slate-950 px-2 py-1 text-slate-200 text-xs"
                >
                  {activeSprints.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.name}
                    </option>
                  ))}
                </select>
              ) : undefined
            }
            table={{
              head: ['Giorno', 'Ideale (h)', 'Reale (h)'],
              rows: burn.map((b) => [dayMonth(b.date), h(b.ideal) ?? 0, h(b.actual) ?? '—']),
            }}
          >
            {burn.length === 0 ? (
              <p className="py-6 text-center text-slate-500 text-sm">Nessuno sprint attivo con task.</p>
            ) : (
              <LineChart
                points={burn.map((b) => ({
                  label: dayMonth(b.date),
                  values: [h(b.ideal), h(b.actual)],
                }))}
                series={[
                  { label: 'Ideale', color: colors.primary, dashed: true },
                  { label: 'Reale', color: colors.secondary },
                ]}
                unit=" h"
              />
            )}
          </ChartCard>

          <ChartCard
            title="Task aperti per stato"
            subtitle="Passa sopra una barra per ore e dettagli"
            table={{
              head: ['Stato', 'Task', 'Ore'],
              rows: stats.byStatus.map((s) => [
                STATUS_LABEL[s.key as keyof typeof STATUS_LABEL],
                s.count,
                hours(s.minutes),
              ]),
            }}
          >
            <HBars rows={statusRows} empty="Nessun task aperto." />
          </ChartCard>

          <ChartCard
            title="Ore residue per priorità"
            table={{
              head: ['Priorità', 'Task', 'Ore'],
              rows: stats.byPriority.map((s) => [
                PRIORITY_LABEL[s.key as keyof typeof PRIORITY_LABEL],
                s.count,
                hours(s.minutes),
              ]),
            }}
          >
            <HBars rows={priorityRows} color={colors.secondary} empty="Nessun task aperto." />
          </ChartCard>

          <ChartCard
            title="Scadenze"
            subtitle="Task aperti per data di scadenza"
            table={{
              head: ['Quando', 'Task'],
              rows: stats.dueBuckets.map((s) => [DUE_LABEL[s.key] ?? s.key, s.count]),
            }}
          >
            <HBars rows={dueRows} color={colors.primary} empty="Nessun task aperto." />
          </ChartCard>

          <ChartCard
            title="Ore residue per progetto"
            subtitle="I 8 progetti con più lavoro aperto"
            table={{
              head: ['Progetto', 'Aperti', 'Completati', 'Ore residue'],
              rows: stats.projects.map((p) => [p.name, p.open, p.done, hours(p.openMinutes)]),
            }}
          >
            <HBars rows={projectRows} color={colors.tertiary} empty="Nessun progetto con task aperti." />
          </ChartCard>

          <ChartCard
            title="Ore in calendario questa settimana"
            subtitle={calendar.length ? `Totale ${hours(calendarTotal)} (slot rifiutati esclusi)` : undefined}
            table={{
              head: ['Tipo', 'Ore'],
              rows: calendarRows.map((r) => [r.label, r.text]),
            }}
          >
            <HBars rows={calendarRows} color={colors.primary} empty="Nessuno slot questa settimana." />
          </ChartCard>

          <ChartCard
            title="Sprint attivi"
            table={{
              head: ['Sprint', 'Progetto', 'Task', 'Ore'],
              rows: stats.sprints.map((s) => [
                s.name,
                s.project,
                `${s.done}/${s.total}`,
                `${hours(s.doneMinutes)}/${hours(s.totalMinutes)}`,
              ]),
            }}
          >
            {stats.sprints.length === 0 ? (
              <p className="py-6 text-center text-slate-500 text-sm">Nessuno sprint attivo.</p>
            ) : (
              <ul className="space-y-3">
                {stats.sprints.map((s) => {
                  const pct = s.total ? Math.round((s.done / s.total) * 100) : 0
                  return (
                    <li key={s.id}>
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="truncate text-slate-100">
                          {s.name}{' '}
                          {s.project && <span className="text-slate-500 text-xs">· {s.project}</span>}
                        </span>
                        <span className="shrink-0 text-slate-400 text-xs tabular-nums">
                          {s.done}/{s.total} task · {pct}%
                          {s.dueDate && (
                            <> · scade {new Date(`${s.dueDate}T00:00`).toLocaleDateString('it-IT')}</>
                          )}
                        </span>
                      </div>
                      <div className="mt-1">
                        <Meter value={pct} label={`Avanzamento ${s.name}`} />
                      </div>
                      <div className="mt-0.5 text-slate-500 text-xs">
                        {hours(s.doneMinutes)} di {hours(s.totalMinutes)} stimate
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </ChartCard>

          <ChartCard title="Prossime scadenze" className="xl:col-span-2">
            {dueList.length === 0 ? (
              <Empty>Nessuna scadenza in programma.</Empty>
            ) : (
              <ul className="divide-y divide-slate-800 border border-slate-800">
                {dueList.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => openTask(t.id)}
                      className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-slate-900"
                    >
                      <CalendarDays size={14} className="shrink-0 text-slate-500" />
                      <span className="min-w-0 flex-1 truncate text-slate-100 text-sm">{t.title}</span>
                      <Badge color={PRIORITY_COLOR[t.priority]}>{PRIORITY_LABEL[t.priority]}</Badge>
                      <span
                        className={`w-24 text-right text-xs ${t.dueDate && t.dueDate < today ? 'text-red-400' : 'text-slate-400'}`}
                      >
                        {t.dueDate && new Date(`${t.dueDate}T00:00`).toLocaleDateString('it-IT')}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </ChartCard>
        </div>
      </div>
    </div>
  )
}
