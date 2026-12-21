import {
  addDays,
  type CalendarEvent,
  getMonday,
  type KindFilter,
  type Settings,
} from '@shared/planner/scheduler'
import { type CalendarMode, eventsInRange, rangeOf, viewOf } from '@shared/planner/views'
import type { WeekPlannerData } from '@shared/types'
import { BarChart3, CalendarDays, Clock, LayoutGrid, List } from 'lucide-react'
import type { ReactNode } from 'react'
import { type TabItem, Tabs } from '../../components/ui'
import { AgendaView } from './AgendaView'
import { DayView } from './DayView'
import { HoursView } from './HoursView'
import { MonthView } from './MonthView'
import { PlannerKindFilter } from './PlannerKindFilter'
import { ViewNav } from './ViewNav'
import { WeekNav } from './WeekNav'

const MODES: TabItem<CalendarMode>[] = [
  { id: 'week', label: 'Settimana', icon: CalendarDays },
  { id: 'day', label: 'Giorno', icon: Clock },
  { id: 'month', label: 'Mese', icon: LayoutGrid },
  { id: 'agenda', label: 'Agenda', icon: List },
  { id: 'hours', label: 'Ore per tipo', icon: BarChart3 },
]

/** Sceglie la vista del calendario (settimana, giorno, mese, agenda, ore) e mostra quella attiva. */
export function CalendarModeViews({
  mode,
  onModeChange,
  anchor,
  onNavigate,
  weeks,
  settings,
  now,
  kind,
  onKindChange,
  readOnly,
  taskTitles,
  onEventClick,
  onSlotClick,
  onOpenMeeting,
  week,
}: {
  mode: CalendarMode
  onModeChange: (next: CalendarMode) => void
  /** Giorno di riferimento della vista; la settimana in uso segue sempre questo giorno. */
  anchor: Date
  onNavigate: (day: Date) => void
  weeks: Record<string, WeekPlannerData>
  settings: Settings
  now: Date
  kind: KindFilter
  onKindChange: (next: KindFilter) => void
  readOnly: boolean
  taskTitles: Record<string, string>
  onEventClick: (event: CalendarEvent) => void
  onSlotClick: (start: Date) => void
  /** Apre la riunione nella sezione Riunioni. */
  onOpenMeeting?: (event: CalendarEvent) => void
  /** La griglia settimanale, mostrata quando la vista è «Settimana». */
  week: ReactNode
}) {
  const range = rangeOf(mode, anchor, getMonday(anchor))
  const events = mode === 'week' ? [] : eventsInRange(weeks, settings, range.from, range.to)
  const visible = events.filter((event) => viewOf(kind, event) !== 'hidden')

  const move = (step: number) => {
    if (mode === 'month') return onNavigate(new Date(anchor.getFullYear(), anchor.getMonth() + step, 1))
    if (mode === 'agenda') return onNavigate(addDays(anchor, 14 * step))
    return onNavigate(addDays(anchor, step))
  }
  const label =
    mode === 'month'
      ? anchor.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' })
      : mode === 'agenda'
        ? `Dal ${anchor.toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })}`
        : mode === 'hours'
          ? `Settimana dal ${getMonday(anchor).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })}`
          : anchor.toLocaleDateString('it-IT', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })

  return (
    <div className="space-y-4">
      <Tabs<CalendarMode>
        inline
        label="Vista del calendario"
        value={mode}
        onChange={onModeChange}
        tabs={MODES}
      />
      {mode === 'week' ? (
        week
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <WeekNav anchor={anchor} now={now} onNavigate={onNavigate} />
            <PlannerKindFilter value={kind} onChange={onKindChange} />
          </div>
          {mode !== 'hours' && <ViewNav label={label} onPrev={() => move(-1)} onNext={() => move(1)} />}
          {mode === 'day' && (
            <DayView
              day={anchor}
              events={events}
              kind={kind}
              settings={settings}
              readOnly={readOnly}
              taskTitles={taskTitles}
              onEventClick={onEventClick}
              onOpenMeeting={onOpenMeeting}
              onSlotClick={onSlotClick}
            />
          )}
          {mode === 'month' && (
            <MonthView
              anchor={anchor}
              events={events}
              kind={kind}
              settings={settings}
              now={now}
              onDayClick={(day) => {
                onNavigate(day)
                onModeChange('day')
              }}
            />
          )}
          {mode === 'agenda' && (
            <AgendaView
              from={anchor}
              count={14}
              events={events}
              kind={kind}
              taskTitles={taskTitles}
              onEventClick={onEventClick}
              onOpenMeeting={onOpenMeeting}
            />
          )}
          {mode === 'hours' && <HoursView events={visible} settings={settings} label={label} />}
        </>
      )}
    </div>
  )
}
