import { newDoc } from '@shared/factories'
import { compareEstimates, groupHours, newRetroReport, retroMarkdown } from '@shared/planner/retro-stats'
import { type CalendarEvent, isAbsence, TYPE_LABELS } from '@shared/planner/scheduler'
import type { Task } from '@shared/types'
import { BarChart3, CalendarDays } from 'lucide-react'
import { type ComponentProps, useMemo, useState } from 'react'
import { askConfirm, Tabs, useToast } from '../../components/ui'
import { eventMinutes, formatDuration } from './duration'
import { RetrospectiveView } from './ManagementViews'
import { RetroReports } from './RetroReports'

type ViewProps = Omit<ComponentProps<typeof RetrospectiveView>, 'comparison' | 'onSaveReport' | 'onCreateDoc'>

/** Retrospettiva con due schede: la settimana (stima vs reale, salva report, documento) e i report salvati. */
export function RetroSection({
  weekKey,
  weekStart,
  weekLabel,
  tasks,
  projectName,
  ...view
}: ViewProps & {
  weekKey: string
  weekStart: Date
  weekLabel: string
  tasks: Task[]
  projectName: (id: string | null) => string
}) {
  const toast = useToast()
  const [tab, setTab] = useState<'week' | 'reports'>('week')
  const [refresh, setRefresh] = useState(0)
  const comparison = useMemo(() => {
    const to = new Date(weekStart)
    to.setDate(to.getDate() + 7)
    return compareEstimates(tasks, projectName, weekStart, to, view.now)
  }, [tasks, projectName, weekStart, view.now])

  const reported = (events: CalendarEvent[]) =>
    events.filter(
      (e) =>
        !e.display && !e.declined && !isAbsence(e.type) && !['BREAK', 'SETUP', 'HOLIDAY'].includes(e.type),
    )

  const saveReport = async () => {
    const existing = (await window.desktop.retroReports.list()).filter((r) => r.weekKey === weekKey)
    if (
      existing.length > 0 &&
      !(await askConfirm({
        title: 'Sostituire il report?',
        text: 'Esiste già un report per questa settimana: viene sostituito con i dati di adesso.',
        confirmLabel: 'Sostituisci',
      }))
    )
      return
    const slots = reported(view.events)
    const report = newRetroReport({
      weekKey,
      weekLabel,
      hoursByType: groupHours(slots.map((e) => ({ label: TYPE_LABELS[e.type], minutes: eventMinutes(e) }))),
      slotMinutes: slots.reduce((sum, e) => sum + eventMinutes(e), 0),
      comparison,
      completedCount: view.completed.length,
      note: view.value.nextWeek,
    })
    await window.desktop.retroReports.save(report)
    for (const old of existing) await window.desktop.retroReports.remove(old.id)
    setRefresh((n) => n + 1)
    toast('info', 'Report salvato: lo trovi in «Report salvati».')
  }

  const createDoc = async () => {
    const content = retroMarkdown({
      weekLabel,
      completed: view.completed.map((r) => ({ title: r.title, project: r.project, minutes: r.minutes })),
      comparison,
      note: view.value.nextWeek,
      format: formatDuration,
    })
    await window.desktop.documents.save(
      newDoc({ title: `Retrospettiva ${weekLabel}`, content, tags: ['retrospettiva'] }),
    )
    toast('info', 'Documento creato con tag «retrospettiva».')
  }

  return (
    <div className="space-y-4">
      <Tabs
        inline
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'week', icon: CalendarDays, label: 'Settimana' },
          { id: 'reports', icon: BarChart3, label: 'Report salvati' },
        ]}
      />
      {tab === 'week' ? (
        <RetrospectiveView
          {...view}
          comparison={comparison}
          onSaveReport={() => void saveReport()}
          onCreateDoc={() => void createDoc()}
        />
      ) : (
        <RetroReports refresh={refresh} />
      )}
    </div>
  )
}
