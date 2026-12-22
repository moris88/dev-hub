import {
  addDays,
  type CalendarEvent,
  dateKey,
  dayEnd,
  dayStart,
  type EventType,
  type KindFilter,
  keepsKind,
  localDateTime,
  type Settings,
  TASK_CREATE_TYPES,
  TYPE_LABELS,
  toMinutes,
  weekDays,
} from '@shared/planner/scheduler'
import {
  Ban,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Flag,
  GripVertical,
  Lock,
  Pencil,
  Plus,
  StickyNote,
  Video,
} from 'lucide-react'
import { useState } from 'react'
import { btnSecondary } from '../../components/ui'
import { GoogleEventBlock } from './GoogleEventBlock'
import { OpenMeetingLink } from './OpenMeetingLink'
import { PlannerKindFilter } from './PlannerKindFilter'

const copyKey = (event: CalendarEvent) => `${event.title}|${event.start}|${event.end}`

interface CalendarViewProps {
  weekStart: Date
  settings: Settings
  events: CalendarEvent[]
  now: Date
  readOnly: boolean
  readOnlyReason?: string
  canGoPrevious: boolean
  canGoNext: boolean
  conflictIds: Set<string>
  onWeekChange: (date: Date) => void
  /** Cella libera: il filtro attivo decide cosa si può inserire (solo task, solo meeting, tutto). */
  onSelect: (start: Date, kind: KindFilter) => void
  onEventClick: (event: CalendarEvent) => void
  /** Apre la riunione nella sezione Riunioni. */
  onOpenMeeting?: (event: CalendarEvent) => void
  /** Copia un evento di Google Calendar nel Planner (solo Meeting o Emergenza). */
  onCopyGoogle?: (event: CalendarEvent) => void
  /** Pulsante Google nei filtri, se il calendario Google è attivo. */
  google?: { on: boolean; count: number; onToggle: () => void }
  /** File .ics: esporta la settimana e importa meeting (accanto ai filtri). */
  /** Filtro Tutto / Riunioni / Task, tenuto da chi mostra il calendario. */
  kind: KindFilter
  onKindChange: (next: KindFilter) => void
  onExportIcs?: () => void
  onImportIcs?: () => void
  onEventMove: (event: CalendarEvent) => void
  /** Titolo del task su cui si lavora in ogni slot (id slot → titolo). */
  taskTitles?: Record<string, string>
  /** Note adesive con scadenza, per giorno (AAAA-MM-GG). */
  dueNotes?: Record<string, { id: string; title: string }[]>
  /** Scadenze degli sprint attivi o in pianificazione, per giorno (AAAA-MM-GG). */
  dueSprints?: Record<string, { id: string; label: string; color: string }[]>
  onOpenNotes?: () => void
}

const SLOT_MINUTES = 15
const SLOT_HEIGHT = 30

export const eventClasses: Record<EventType, string> = {
  VACATION: 'schedule-event--vacation',
  LEAVE: 'schedule-event--leave',
  HOLIDAY: 'schedule-event--holiday',
  FIXED: 'schedule-event--fixed',
  MEETING: 'schedule-event--meeting',
  EMERGENCY: 'schedule-event--emergency',
  PROJECT_P1: 'schedule-event--p1',
  PROJECT_P2: 'schedule-event--p2',
  PROJECT_P3: 'schedule-event--p3',
  CUSTOM: 'schedule-event--custom',
  BREAK: 'schedule-event--break',
  SETUP: 'schedule-event--gap',
}

function minutesIntoDay(value: string): number {
  const date = new Date(value)
  return date.getHours() * 60 + date.getMinutes()
}

function timeLabel(date: Date): string {
  return date.toLocaleTimeString('it-IT', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

/** Assegna una colonna a ogni evento sovrapposto, così i conflitti restano visibili. */
function layoutLanes(events: CalendarEvent[]) {
  const sorted = [...events].sort((a, b) => a.start.localeCompare(b.start))
  const lanes: string[] = []
  const result = new Map<string, { lane: number; lanes: number }>()
  let group: CalendarEvent[] = []
  let groupEnd = ''
  const flush = () => {
    const count = Math.max(1, ...group.map((event) => (result.get(event.id)?.lane ?? 0) + 1))
    for (const event of group) {
      const entry = result.get(event.id)
      if (entry) entry.lanes = count
    }
    group = []
    lanes.length = 0
  }
  for (const event of sorted) {
    if (group.length && event.start >= groupEnd) flush()
    let lane = lanes.findIndex((end) => end <= event.start)
    if (lane < 0) {
      lane = lanes.length
      lanes.push(event.end)
    } else lanes[lane] = event.end
    result.set(event.id, { lane, lanes: 1 })
    group.push(event)
    groupEnd = group.length === 1 || event.end > groupEnd ? event.end : groupEnd
  }
  flush()
  return result
}

export function CustomCalendarView({
  weekStart,
  settings,
  events,
  now,
  readOnly,
  readOnlyReason,
  canGoPrevious,
  canGoNext,
  conflictIds,
  onWeekChange,
  onSelect,
  onEventClick,
  onOpenMeeting,
  onCopyGoogle,
  google,
  kind,
  onKindChange,
  onExportIcs,
  onImportIcs,
  onEventMove,
  taskTitles = {},
  dueNotes = {},
  dueSprints = {},
  onOpenNotes,
}: CalendarViewProps) {
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const startMinutes = toMinutes(settings.workStart)
  const endMinutes = toMinutes(settings.workEnd)
  const totalSlots = Math.max(1, Math.ceil((endMinutes - startMinutes) / SLOT_MINUTES))
  const days = weekDays(settings, weekStart)

  // Un evento Google risulta già copiato se nel Planner c'è lo stesso titolo con lo stesso orario.
  const copiedKeys = new Set(events.filter((e) => e.origin !== 'google').map(copyKey))
  const isEditable = (event: CalendarEvent) => !readOnly && !event.display && event.origin !== 'google'

  const moveEventTo = (event: CalendarEvent, day: Date, minuteOfDay: number) => {
    // Gli obbligatori si modificano dal form, non si trascinano: il blocco ricorrente resta fermo.
    if (!isEditable(event) || event.type === 'VACATION' || event.type === 'FIXED') return
    const duration = new Date(event.end).getTime() - new Date(event.start).getTime()
    const nextStart = new Date(day)
    nextStart.setHours(Math.floor(minuteOfDay / 60), minuteOfDay % 60, 0, 0)
    onEventMove({
      ...event,
      source: 'manual',
      start: localDateTime(nextStart),
      end: localDateTime(new Date(nextStart.getTime() + duration)),
    })
  }

  return (
    <section aria-label="Calendario settimanale" className="min-w-0 border border-slate-800 bg-panel">
      <header className="flex flex-wrap items-center justify-between gap-3 border-slate-800 border-b px-3 py-3 sm:px-5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Settimana precedente"
            title="Settimana precedente"
            disabled={!canGoPrevious}
            onClick={() => onWeekChange(addDays(weekStart, -7))}
            className="schedule-nav-button disabled:opacity-30"
          >
            <ChevronLeft size={18} />
          </button>
          <button type="button" onClick={() => onWeekChange(now)} className="schedule-today-button">
            Oggi
          </button>
          <button
            type="button"
            aria-label="Settimana successiva"
            title="Settimana successiva"
            disabled={!canGoNext}
            onClick={() => onWeekChange(addDays(weekStart, 7))}
            className="schedule-nav-button disabled:opacity-30"
          >
            <ChevronRight size={18} />
          </button>
          <h3 className="ml-3 font-semibold text-slate-200 text-sm">
            {new Intl.DateTimeFormat('it-IT', {
              month: 'long',
              year: 'numeric',
            }).format(weekStart)}
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PlannerKindFilter value={kind} onChange={onKindChange} google={google} />
          {onExportIcs && (
            <button
              type="button"
              onClick={onExportIcs}
              className={btnSecondary}
              title="Esporta gli slot della settimana in .ics (Google Calendar, Outlook)"
            >
              Esporta .ics
            </button>
          )}
          {onImportIcs && (
            <button
              type="button"
              disabled={readOnly}
              onClick={onImportIcs}
              className={btnSecondary}
              title="Importa meeting da un file .ics (solo della settimana corrente)"
            >
              Importa .ics
            </button>
          )}
        </div>
        <p className="text-slate-500 text-xs">
          {readOnly
            ? (readOnlyReason ?? 'Sola lettura')
            : 'Clicca uno spazio libero per aggiungere uno slot · trascina per spostarlo.'}
        </p>
      </header>

      <div className="overflow-x-auto overflow-y-hidden">
        <div
          className="schedule-grid"
          style={{
            gridTemplateColumns: `64px repeat(${days.length}, minmax(142px, 1fr))`,
          }}
        >
          <div className="schedule-corner" />
          {days.map(({ name, date, key, holiday }) => (
            <div
              key={key}
              className={`schedule-day-heading ${key === dateKey(now) ? 'schedule-day-heading--today' : ''}`}
            >
              <span>
                {name}
                {holiday ? ' · festivo' : ''}
              </span>
              {(dueNotes[key]?.length ?? 0) > 0 && (
                <button
                  type="button"
                  className="inline-flex items-center gap-0.5 bg-amber-300 px-1 py-0.5 font-semibold text-[10px] text-[#020618] hover:bg-amber-200"
                  title={`Note in scadenza:\n${dueNotes[key]?.map((note) => note.title).join('\n')}`}
                  aria-label={`${dueNotes[key]?.length} note in scadenza il ${key}`}
                  onClick={onOpenNotes}
                >
                  <StickyNote size={11} />
                  {dueNotes[key]?.length}
                </button>
              )}
              {(dueSprints[key]?.length ?? 0) > 0 && (
                <span
                  className="inline-flex items-center gap-1 border border-slate-400 px-1 py-0.5 font-semibold text-[10px] text-slate-200"
                  title={`Scadenza sprint:\n${dueSprints[key]?.map((sprint) => sprint.label).join('\n')}`}
                  role="img"
                  aria-label={`${dueSprints[key]?.length} scadenze di sprint il ${key}`}
                >
                  <span className="h-2 w-2" style={{ background: dueSprints[key]?.[0]?.color }} />
                  <Flag size={11} />
                  {dueSprints[key]?.length}
                </span>
              )}
              <time dateTime={key}>
                {date.toLocaleDateString('it-IT', {
                  day: '2-digit',
                  month: 'short',
                })}
              </time>
            </div>
          ))}
          <div className="schedule-time-axis" style={{ height: totalSlots * SLOT_HEIGHT }}>
            {Array.from({ length: Math.floor(totalSlots / 2) + 1 }, (_, index) => {
              const minute = startMinutes + index * 30
              return (
                <span key={index} style={{ top: index * SLOT_HEIGHT * 2 - 8 }}>
                  {timeLabel(new Date(2000, 0, 1, Math.floor(minute / 60), minute % 60))}
                </span>
              )
            })}
          </div>
          {days.map(({ index: weekday, name, date, key, holiday }) => {
            // Nella vista Riunioni i task non compaiono; nella vista Task le riunioni restano come slot «Occupato».
            const dayEvents = events.filter(
              (event) =>
                dateKey(new Date(event.start)) === key &&
                !(kind === 'meetings' && TASK_CREATE_TYPES.includes(event.type)),
            )
            const foreground = dayEvents.filter((event) => !event.display)
            const lanes = layoutLanes(foreground)
            // Festività e ferie oscurano tutto il giorno; un permesso solo il suo orario (vedi `unavailable`).
            const absentDay =
              holiday || dayEvents.some((event) => event.type === 'VACATION' || event.type === 'HOLIDAY')
            // Lo slot è oscurato se non si può usare: festività, ferie, permessi, pausa, occupazioni.
            const blockedAt = (minute: number): boolean => {
              const from = new Date(date)
              from.setHours(Math.floor(minute / 60), minute % 60, 0, 0)
              const to = new Date(from.getTime() + SLOT_MINUTES * 60_000)
              return (
                readOnly ||
                absentDay ||
                dayEvents.some(
                  (item) =>
                    (item.display === 'background' || item.type === 'LEAVE' || !keepsKind(kind, item.type)) &&
                    new Date(item.start) < to &&
                    new Date(item.end) > from,
                )
              )
            }
            const openMinutes = toMinutes(dayStart(settings, weekday))
            const closeMinutes = toMinutes(dayEnd(settings, weekday))
            const isToday = key === dateKey(now)
            const nowMinute = now.getHours() * 60 + now.getMinutes()
            return (
              // biome-ignore lint/a11y/noStaticElementInteractions: area di drop per il drag & drop
              <div
                key={key}
                title={`Calendario ${name}`}
                className={`schedule-day-column ${absentDay ? 'schedule-day-column--holiday' : ''}`}
                style={{ height: totalSlots * SLOT_HEIGHT }}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault()
                  const id = event.dataTransfer.getData('text/plain') || draggedId
                  const moving = events.find((item) => item.id === id)
                  if (!moving) return
                  const bounds = event.currentTarget.getBoundingClientRect()
                  const slot = Math.max(
                    0,
                    Math.min(totalSlots - 1, Math.floor((event.clientY - bounds.top) / SLOT_HEIGHT)),
                  )
                  const minute = startMinutes + slot * SLOT_MINUTES
                  // Fuori dall'orario del giorno non si sposta nulla: quelle ore non esistono per quella colonna.
                  if (!absentDay && minute >= openMinutes && minute < closeMinutes)
                    moveEventTo(moving, date, minute)
                  setDraggedId(null)
                }}
              >
                {absentDay ? (
                  <div className="schedule-day-closed" />
                ) : (
                  <div
                    className="schedule-day-open"
                    style={{
                      top: Math.max(0, ((openMinutes - startMinutes) / SLOT_MINUTES) * SLOT_HEIGHT),
                      height: Math.max(0, ((closeMinutes - openMinutes) / SLOT_MINUTES) * SLOT_HEIGHT),
                    }}
                  />
                )}
                {Array.from({ length: totalSlots }, (_, slot) => {
                  const minute = startMinutes + slot * SLOT_MINUTES
                  // Orari prima dell'inizio o dopo la fine del giorno: non si mostrano.
                  if (absentDay || minute < openMinutes || minute >= closeMinutes) return null
                  const startsAt = new Date(date)
                  startsAt.setHours(Math.floor(minute / 60), minute % 60, 0, 0)
                  const unavailable = blockedAt(minute)
                  return (
                    <button
                      key={minute}
                      type="button"
                      disabled={unavailable}
                      title={unavailable ? 'Indisponibile' : undefined}
                      aria-label={`${name} ${timeLabel(startsAt)}: ${unavailable ? 'non disponibile' : 'aggiungi slot'}`}
                      className={`schedule-cell ${minute % 60 === 0 ? 'schedule-cell--hour' : ''}`}
                      style={{ top: slot * SLOT_HEIGHT, height: SLOT_HEIGHT }}
                      onClick={() => onSelect(startsAt, kind)}
                    >
                      {!unavailable && <Plus className="schedule-cell-plus" size={13} />}
                    </button>
                  )
                })}
                {dayEvents.map((event) => {
                  const startMinute = minutesIntoDay(event.start)
                  const endMinute = minutesIntoDay(event.end)
                  // Ferie e festivi coprono tutta la colonna, anche se salvati con orari vuoti (00:00–00:00).
                  const fullDay = event.type === 'VACATION' || event.type === 'HOLIDAY'
                  const top = fullDay
                    ? 0
                    : Math.max(0, ((startMinute - startMinutes) / SLOT_MINUTES) * SLOT_HEIGHT)
                  const height = fullDay
                    ? totalSlots * SLOT_HEIGHT
                    : Math.max(SLOT_HEIGHT, ((endMinute - startMinute) / SLOT_MINUTES) * SLOT_HEIGHT)
                  const background = event.display === 'background'
                  // Lo sfondo (pausa, preparazione) si taglia alla fascia oraria del giorno: fuori non si vede.
                  const clipFrom = Math.max(startMinute, openMinutes)
                  const clipTo = Math.min(endMinute, closeMinutes)
                  // Festività dalle impostazioni: sullo sfondo, ma occupa tutta la colonna come le ferie.
                  if (background && absentDay && event.type === 'HOLIDAY')
                    return (
                      <div
                        key={event.id}
                        className={`schedule-event schedule-event--background ${eventClasses[event.type]}`}
                        style={{ top: 0, height: totalSlots * SLOT_HEIGHT, zIndex: 3 }}
                      >
                        <span className="schedule-background-label">{event.title}</span>
                      </div>
                    )
                  if (background)
                    return absentDay || clipTo <= clipFrom ? null : (
                      <div
                        key={event.id}
                        className={`schedule-event schedule-event--background ${eventClasses[event.type]}`}
                        style={{
                          top: ((clipFrom - startMinutes) / SLOT_MINUTES) * SLOT_HEIGHT,
                          height: ((clipTo - clipFrom) / SLOT_MINUTES) * SLOT_HEIGHT,
                          zIndex: 1,
                        }}
                      >
                        <span className="schedule-background-label">{event.title}</span>
                      </div>
                    )
                  const past = new Date(event.end) <= now
                  const inProgress = !past && new Date(event.start) <= now
                  const muted = !keepsKind(kind, event.type)
                  const editable = !muted && isEditable(event)
                  const movable = editable && event.type !== 'VACATION' && event.type !== 'FIXED'
                  const lane = lanes.get(event.id) ?? { lane: 0, lanes: 1 }
                  const width = 100 / lane.lanes
                  const conflict = conflictIds.has(event.id)
                  const google = event.origin === 'google'
                  const badge = google
                    ? 'GOOGLE'
                    : event.declined
                      ? 'RIFIUTATO'
                      : past
                        ? 'DONE'
                        : inProgress
                          ? 'IN PROGRESS'
                          : 'TODO'
                  if (google)
                    return (
                      <GoogleEventBlock
                        key={event.id}
                        event={event}
                        readOnly={readOnly}
                        copied={copiedKeys.has(copyKey(event))}
                        onCopy={(item) => onCopyGoogle?.(item)}
                        style={{
                          top,
                          height,
                          // Sopra le celle ma trasparente ai clic, tranne il pulsante «Copia».
                          zIndex: 4,
                          left: `calc(${lane.lane * width}% + 3px)`,
                          width: `calc(${width}% - 6px)`,
                          right: 'auto',
                        }}
                      />
                    )
                  return (
                    <button
                      type="button"
                      key={event.id}
                      className={`schedule-event ${eventClasses[event.type]} ${past ? 'schedule-event--past' : ''} ${inProgress ? 'schedule-event--in-progress' : ''} ${event.declined ? 'schedule-event--declined' : ''} ${conflict ? 'schedule-event--conflict' : ''} ${movable ? 'schedule-event--movable' : ''} ${google ? 'schedule-event--google' : ''} ${muted ? 'schedule-event--muted' : ''}`}
                      disabled={muted}
                      style={{
                        top,
                        height,
                        zIndex: event.type === 'VACATION' ? 2 : 3,
                        left: `calc(${lane.lane * width}% + 3px)`,
                        width: `calc(${width}% - 6px)`,
                        right: 'auto',
                      }}
                      draggable={movable}
                      onDragStart={(dragEvent) => {
                        if (!movable) {
                          dragEvent.preventDefault()
                          return
                        }
                        setDraggedId(event.id)
                        dragEvent.dataTransfer.setData('text/plain', event.id)
                        dragEvent.dataTransfer.effectAllowed = 'move'
                      }}
                      onDragEnd={() => setDraggedId(null)}
                      onClick={() => onEventClick(event)}
                      title={
                        muted
                          ? `Occupato · ${timeLabel(new Date(event.start))}–${timeLabel(new Date(event.end))}`
                          : `${event.title}${taskTitles[event.id] ? ` → ${taskTitles[event.id]}` : ''}${event.meetLink ? ` · ${event.meetLink}` : ''} · ${TYPE_LABELS[event.type]} · ${timeLabel(new Date(event.start))}–${timeLabel(new Date(event.end))} · ${badge}${conflict ? ' · IN CONFLITTO' : ''}`
                      }
                    >
                      <div className="schedule-event-topline">
                        <span className="schedule-event-time">
                          {timeLabel(new Date(event.start))}–{timeLabel(new Date(event.end))}
                        </span>
                        {google ? (
                          <CalendarDays size={11} aria-label="Google Calendar" />
                        ) : event.declined ? (
                          <Ban size={11} aria-label="Rifiutato" />
                        ) : movable ? (
                          <GripVertical size={12} aria-label="Modificabile" />
                        ) : editable ? (
                          <Pencil size={11} aria-label="Modificabile dal form" />
                        ) : (
                          <Lock size={11} aria-label="Bloccato" />
                        )}
                      </div>
                      <span className="schedule-event-title">
                        {muted
                          ? 'Occupato'
                          : google
                            ? event.title
                            : `${TYPE_LABELS[event.type]} · ${event.title}`}
                        {!muted && taskTitles[event.id] ? ` → ${taskTitles[event.id]}` : ''}
                      </span>
                      {event.meetLink && !muted && (
                        <span
                          role="link"
                          tabIndex={0}
                          aria-label={`Entra nella call di «${event.title}»`}
                          title={event.meetLink}
                          className="schedule-event-join"
                          onClick={(joinEvent) => {
                            // Il clic non deve aprire anche l'editor del meeting: apre solo la call.
                            joinEvent.stopPropagation()
                            window.open(event.meetLink, '_blank')
                          }}
                          onKeyDown={(keyEvent) => {
                            if (keyEvent.key !== 'Enter') return
                            keyEvent.preventDefault()
                            keyEvent.stopPropagation()
                            window.open(event.meetLink, '_blank')
                          }}
                        >
                          <Video size={10} aria-hidden />
                          <span className="schedule-event-label">Entra</span>
                        </span>
                      )}
                      {event.type === 'MEETING' && !muted && onOpenMeeting && (
                        <OpenMeetingLink title={event.title} onOpen={() => onOpenMeeting(event)} />
                      )}
                      <span className="schedule-event-badge">{badge}</span>
                    </button>
                  )
                })}
                {isToday && nowMinute >= startMinutes && nowMinute <= endMinutes && (
                  <div
                    className="schedule-now-line"
                    style={{
                      top: ((nowMinute - startMinutes) / SLOT_MINUTES) * SLOT_HEIGHT,
                    }}
                    title={`Ora attuale ${timeLabel(now)}`}
                  />
                )}
              </div>
            )
          })}
        </div>
      </div>
      <CalendarLegend />
    </section>
  )
}

function CalendarLegend() {
  const colors: { color: string; label: string }[] = [
    {
      color: 'event-color-vacation',
      label: 'Ferie (giornata intera) · priorità 1',
    },
    { color: 'event-color-leave', label: 'Permesso · priorità 1' },
    { color: 'event-color-fixed', label: 'Obbligatorio/bloccato · priorità 2' },
    { color: 'event-color-meeting', label: 'Meeting · priorità 2' },
    { color: 'event-color-emergency', label: 'Emergenza · priorità 3' },
    { color: 'event-color-p1', label: 'P1 · priorità 4' },
    { color: 'event-color-p2', label: 'P2 · priorità 5' },
    { color: 'event-color-p3', label: 'P3 · priorità 6' },
    { color: 'event-color-custom', label: 'Altro · priorità 7' },
    { color: 'event-color-break', label: 'Pausa / preparazione / festivo' },
  ]
  return (
    <footer className="space-y-3 border-slate-800 border-t px-4 py-3 text-[11px] text-slate-400">
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {colors.map(({ color, label }) => (
          <span key={label} className="inline-flex items-center gap-2">
            <span className={`h-2.5 w-2.5 ${color}`} />
            {label}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        <span>
          <b className="text-slate-200">TODO</b> slot futuro
        </span>
        <span>
          <b className="text-emerald-300">IN PROGRESS</b> slot in corso
        </span>
        <span>
          <b className="text-slate-300">DONE</b> slot passato (oscurato)
        </span>
        <span>
          <b className="text-slate-300">RIFIUTATO</b> non partecipi: escluso dal report
        </span>
        <span>
          <b className="text-red-300">Bordo rosso</b> conflitto da risolvere
        </span>
        <span>
          <b className="text-red-400">Linea rossa</b> ora attuale
        </span>
      </div>
      <ul className="list-disc space-y-0.5 pl-4">
        <li>Clicca uno spazio libero per creare uno slot; l'orario scelto viene sempre rispettato.</li>
        <li>
          Clicca uno slot per modificarlo (anche obbligatori e meeting); eliminarlo o rifiutarlo. Trascina gli
          slot per spostarli: gli obbligatori no.
        </li>
        <li>
          Non puoi inserire uno slot sopra uno di priorità superiore; i conflitti vanno risolti dal pannello
          dedicato.
        </li>
        <li>
          Riunioni e task non si sovrappongono: spostando una riunione sopra un task, il task si sposta da
          solo nel primo spazio libero. Un task non può essere spostato sopra una riunione.
        </li>
        <li>
          Ogni evento si modifica ed elimina, anche se passato o di una settimana passata. Retrospettiva e
          totali si ricalcolano dagli eventi attuali.
        </li>
        <li>
          Il filtro «Riunioni» / «Task» mostra solo una delle due famiglie; le altre voci restano visibili.
        </li>
        <li>Pausa pranzo, preparazione postazione e festivi sono sempre bloccati.</li>
      </ul>
    </footer>
  )
}
