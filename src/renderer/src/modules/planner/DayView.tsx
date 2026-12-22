import {
  type CalendarEvent,
  dateKey,
  dayEnd,
  dayIndex,
  dayStart,
  type KindFilter,
  type Settings,
  TYPE_LABELS,
  toMinutes,
} from '@shared/planner/scheduler'
import { dayItems, viewOf } from '@shared/planner/views'
import { Video } from 'lucide-react'
import { useMemo } from 'react'
import { OpenMeetingLink } from './OpenMeetingLink'

const HOUR_PX = 56

/** Altezza minima di un blocco in pixel: con il link della call serve spazio per «Entra». */
const MIN_BLOCK_PX = 24
const MIN_LINK_BLOCK_PX = 46

interface Block {
  event: CalendarEvent
  /** Minuto di inizio e di fine come vengono disegnati, minimo di altezza incluso. */
  from: number
  to: number
}

/** Estensione visiva di un evento: la stessa usata per disegnarlo e per le colonne. */
function blockOf(event: CalendarEvent, occupied: boolean): Block {
  const from = toMinutes(event.start.slice(11, 16))
  const end = toMinutes(event.end.slice(11, 16))
  const minPx = (event.meetLink || event.type === 'MEETING') && !occupied ? MIN_LINK_BLOCK_PX : MIN_BLOCK_PX
  return { event, from, to: Math.max(end, from + (minPx / HOUR_PX) * 60) }
}

/** Colonne per gli eventi che si sovrappongono (anche per l'altezza minima): ogni blocco va nella prima colonna libera. */
function lanesOf(blocks: Block[]): Map<string, { lane: number; lanes: number }> {
  const result = new Map<string, { lane: number; lanes: number }>()
  let group: Block[] = []
  let groupEnd = 0
  const flush = () => {
    const laneEnds: number[] = []
    const placed = group.map((block) => {
      let lane = laneEnds.findIndex((end) => end <= block.from)
      if (lane === -1) lane = laneEnds.push(block.to) - 1
      else laneEnds[lane] = block.to
      return { id: block.event.id, lane }
    })
    for (const item of placed) result.set(item.id, { lane: item.lane, lanes: laneEnds.length })
    group = []
  }
  for (const block of blocks) {
    if (group.length && block.from >= groupEnd) flush()
    group.push(block)
    groupEnd = Math.max(groupEnd, block.to)
  }
  if (group.length) flush()
  return result
}

/** Vista di un solo giorno: ore di lavoro in colonna, eventi posizionati per orario. */
export function DayView({
  day,
  events,
  kind,
  settings,
  readOnly,
  taskTitles,
  onEventClick,
  onSlotClick,
  onOpenMeeting,
}: {
  day: Date
  events: CalendarEvent[]
  kind: KindFilter
  settings: Settings
  readOnly: boolean
  taskTitles: Record<string, string>
  onEventClick: (event: CalendarEvent) => void
  onSlotClick: (start: Date) => void
  onOpenMeeting?: (event: CalendarEvent) => void
}) {
  const key = dateKey(day)
  const items = useMemo(() => dayItems(events, kind, key), [events, kind, key])
  const blocks = useMemo(
    () => items.map((event) => blockOf(event, viewOf(kind, event) === 'occupied')),
    [items, kind],
  )
  const lanes = useMemo(() => lanesOf(blocks), [blocks])
  // La griglia del giorno va dall'inizio alla fine di quel giorno (con gli orari ridotti, se impostati).
  const startMinute = toMinutes(dayStart(settings, dayIndex(day)))
  const endMinute = toMinutes(dayEnd(settings, dayIndex(day)))
  const hours: number[] = []
  for (let minute = startMinute; minute < endMinute; minute += 60) hours.push(minute)
  const topOf = (minute: number) => ((minute - startMinute) / 60) * HOUR_PX
  // Ferie e festività oscurano tutto il giorno; un permesso oscura solo le ore che copre.
  const absentDay = items.some((event) => event.type === 'VACATION' || event.type === 'HOLIDAY')
  const leaveAt = (minute: number) =>
    blocks.some(({ event, from, to }) => event.type === 'LEAVE' && from < minute + 60 && to > minute)

  return (
    <div className="relative ml-14" style={{ height: hours.length * HOUR_PX }}>
      {hours.map((minute) => {
        const start = new Date(day)
        start.setHours(Math.floor(minute / 60), minute % 60, 0, 0)
        return (
          <button
            key={minute}
            type="button"
            disabled={readOnly || absentDay || leaveAt(minute)}
            onClick={() => onSlotClick(start)}
            aria-label={`Aggiungi slot alle ${String(Math.floor(minute / 60)).padStart(2, '0')}:00`}
            className="absolute inset-x-0 border-slate-800 border-t text-left enabled:hover:bg-slate-900/40 disabled:cursor-default disabled:bg-slate-950/70"
            style={{ top: topOf(minute), height: HOUR_PX }}
          />
        )
      })}
      {hours.map((minute) => (
        <span
          key={`label-${minute}`}
          className="-left-14 absolute w-12 text-right text-slate-500 text-xs"
          style={{ top: topOf(minute) - 7 }}
        >
          {String(Math.floor(minute / 60)).padStart(2, '0')}:00
        </span>
      ))}
      {blocks.map(({ event, from, to }) => {
        const occupied = viewOf(kind, event) === 'occupied'
        const lane = lanes.get(event.id) ?? { lane: 0, lanes: 1 }
        const width = 100 / lane.lanes
        const top = topOf(from)
        const height = ((to - from) / 60) * HOUR_PX
        const title = occupied
          ? 'Occupato'
          : `${TYPE_LABELS[event.type]} · ${event.title}${taskTitles[event.id] ? ` → ${taskTitles[event.id]}` : ''}`
        return (
          <button
            key={event.id}
            type="button"
            disabled={occupied || readOnly}
            onClick={() => onEventClick(event)}
            title={`${title} · ${event.start.slice(11, 16)}–${event.end.slice(11, 16)}`}
            className={`schedule-event absolute overflow-hidden text-left ${occupied ? 'schedule-event--muted' : ''}`}
            style={{
              top,
              height,
              left: `calc(${lane.lane * width}% + 2px)`,
              width: `calc(${width}% - 4px)`,
              zIndex: 3,
            }}
          >
            <span className="schedule-event-title schedule-event-title--full">{title}</span>
            {event.meetLink && !occupied && (
              <span
                role="link"
                tabIndex={0}
                aria-label={`Entra nella call di «${event.title}»`}
                className="schedule-event-join inline-flex shrink-0 items-center gap-1"
                onClick={(click) => {
                  // Il clic apre solo la call, non l'editor dello slot.
                  click.stopPropagation()
                  window.open(event.meetLink, '_blank')
                }}
                onKeyDown={(key) => {
                  if (key.key !== 'Enter') return
                  key.stopPropagation()
                  window.open(event.meetLink, '_blank')
                }}
              >
                <Video size={10} aria-hidden /> Entra
              </span>
            )}
            {event.type === 'MEETING' && !occupied && onOpenMeeting && (
              <OpenMeetingLink title={event.title} onOpen={() => onOpenMeeting(event)} />
            )}
          </button>
        )
      })}
    </div>
  )
}
