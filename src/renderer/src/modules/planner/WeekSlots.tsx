import { type CalendarEvent, isAbsence, TYPE_LABELS } from '@shared/planner/scheduler'
import { Badge, SectionTitle } from '../../components/ui'
import { eventMinutes, formatDuration } from './duration'

const dayTitle = (key: string) =>
  new Date(`${key}T12:00:00`).toLocaleDateString('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })

/** Slot della settimana raggruppati per giorno: ferie, permessi e festivi non entrano nel totale. */
export function WeekSlots({ slots }: { slots: CalendarEvent[] }) {
  const days = [...new Set(slots.map((e) => e.start.slice(0, 10)))]
  const counted = slots.filter((e) => !e.declined && !isAbsence(e.type))
  const absences = slots.filter((e) => !e.declined && isAbsence(e.type))
  const total = counted.reduce((sum, e) => sum + eventMinutes(e), 0)

  return (
    <section aria-label="Slot della settimana" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <SectionTitle>Slot della settimana</SectionTitle>
          <p className="text-slate-500 text-xs">
            Ferie, permessi e festivi non sono conteggiati; gli slot rifiutati sono barrati.
          </p>
        </div>
        <div className="flex gap-px bg-slate-800 text-right">
          <div className="bg-panel px-4 py-2">
            <p className="text-[11px] text-slate-500 uppercase">Ore lavorate</p>
            <p className="font-bold tabular-nums">{formatDuration(total)}</p>
          </div>
          <div className="bg-panel px-4 py-2">
            <p className="text-[11px] text-slate-500 uppercase">Slot</p>
            <p className="font-bold tabular-nums">{counted.length}</p>
          </div>
          <div className="bg-panel px-4 py-2">
            <p className="text-[11px] text-slate-500 uppercase">Assenze</p>
            <p className="font-bold tabular-nums">{absences.length}</p>
          </div>
        </div>
      </div>
      <div className="border border-slate-800">
        {days.map((day) => {
          const items = slots.filter((e) => e.start.startsWith(day))
          const dayMinutes = items
            .filter((e) => !e.declined && !isAbsence(e.type))
            .reduce((sum, e) => sum + eventMinutes(e), 0)
          return (
            <div key={day} className="border-slate-800 border-b last:border-b-0">
              <div className="flex justify-between bg-slate-900 px-3 py-1.5 text-xs">
                <span className="font-semibold text-slate-300 capitalize">{dayTitle(day)}</span>
                <span className="text-slate-500 tabular-nums">
                  {dayMinutes ? formatDuration(dayMinutes) : '—'}
                </span>
              </div>
              <ul>
                {items.map((e) => {
                  const absence = isAbsence(e.type)
                  return (
                    <li
                      key={e.id}
                      className={`grid grid-cols-[7rem_1fr_auto_4rem] items-center gap-3 px-3 py-1.5 text-sm ${
                        e.declined
                          ? 'text-slate-600 line-through'
                          : absence
                            ? 'text-slate-500'
                            : 'text-slate-200'
                      }`}
                    >
                      <span className="text-slate-400 text-xs tabular-nums">
                        {e.type === 'VACATION' || e.type === 'HOLIDAY'
                          ? 'Giornata intera'
                          : `${e.start.slice(11, 16)}–${e.end.slice(11, 16)}`}
                      </span>
                      <span className="truncate">{e.title}</span>
                      <Badge>{TYPE_LABELS[e.type]}</Badge>
                      <span className="text-right text-xs tabular-nums">
                        {absence ? 'esclusa' : formatDuration(eventMinutes(e))}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
        {days.length === 0 && (
          <p className="px-3 py-2 text-slate-500 text-sm">Nessuno slot in questa settimana.</p>
        )}
      </div>
    </section>
  )
}
