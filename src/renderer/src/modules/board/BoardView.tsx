import {
  type BoardLayout,
  type BoardRect,
  boardNotes,
  dueState,
  eventCounts,
  moveRect,
  normalizeLayout,
  placeNotes,
  resizeRect,
  taskCounts,
  todaysEvents,
  todaysMail,
  todaysTasks,
} from '@shared/board'
import { dateKey, getMonday, weekKey } from '@shared/planner/scheduler'
import type { Note } from '@shared/types'
import { useAtomValue, useSetAtom } from 'jotai'
import { CalendarDays, ListTodo, Mail } from 'lucide-react'
import { type PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from 'react'
import { MascotTipPanel } from '../../components/MascotTipPanel'
import { SeasonBanner } from '../../components/SeasonBanner'
import { Empty, PageHeader } from '../../components/ui'
import { PRIORITY_COLOR, PRIORITY_LABEL } from '../../lib/labels'
import {
  emailTabAtom,
  focusNoteAtom,
  focusTaskAtom,
  mailMessagesAtom,
  notesAtom,
  plannerDataAtom,
  tasksAtom,
  viewAtom,
} from '../../store/atoms'
import { displayTitle, NOTE_BG } from '../../store/notes'

const STORAGE_KEY = 'dev-hub:board-layout'
const BOARD_HEIGHT = 900

const DUE_RING: Record<string, string> = {
  overdue: 'ring-2 ring-red-500',
  today: 'ring-2 ring-amber-400',
  soon: 'ring-1 ring-sky-400',
  later: '',
}

const loadLayout = (): BoardLayout => {
  try {
    return normalizeLayout(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null'))
  } catch {
    return {}
  }
}
const saveLayout = (layout: BoardLayout) => {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(layout))
  } catch {
    // La disposizione è solo una comodità: senza archivio locale si perde al riavvio.
  }
}

const hhmm = (iso: string) =>
  new Date(iso).toLocaleTimeString('it-IT', {
    hour: '2-digit',
    minute: '2-digit',
  })

/** Bacheca: task e appuntamenti di oggi + i post-it con scadenza, da spostare e ridimensionare. */
export function BoardView() {
  const tasks = useAtomValue(tasksAtom)
  const notes = useAtomValue(notesAtom)
  const mailMessages = useAtomValue(mailMessagesAtom)
  const setEmailTab = useSetAtom(emailTabAtom)
  const planner = useAtomValue(plannerDataAtom)
  const setView = useSetAtom(viewAtom)
  const setFocusTask = useSetAtom(focusTaskAtom)
  const setFocusNote = useSetAtom(focusNoteAtom)

  const today = dateKey(new Date())
  const dueTasks = useMemo(() => todaysTasks(tasks, today), [tasks, today])
  const events = useMemo(
    () => todaysEvents(planner.weeks[weekKey(getMonday(new Date()))]?.events ?? [], today),
    [planner.weeks, today],
  )
  const stickies = useMemo(() => boardNotes(notes), [notes])
  const eventStats = useMemo(() => eventCounts(events, new Date()), [events])
  const taskStats = useMemo(() => taskCounts(tasks, today), [tasks, today])
  const dateLabel = new Date().toLocaleDateString('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  const mailToday = useMemo(() => todaysMail(mailMessages, today), [mailMessages, today])

  const areaRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(800)
  const [saved, setSaved] = useState<BoardLayout>(loadLayout)
  useEffect(() => {
    const el = areaRef.current
    if (!el) return
    const update = () => setWidth(Math.max(300, el.clientWidth))
    update()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const layout = useMemo(
    () =>
      placeNotes(
        stickies.map((n) => n.id),
        saved,
        width,
        BOARD_HEIGHT,
      ),
    [stickies, saved, width],
  )

  const commit = (id: string, rect: BoardRect) =>
    setSaved((old) => {
      const next = { ...old, [id]: rect }
      saveLayout(next)
      return next
    })

  const openNote = (n: Note) => {
    setFocusNote(n.id)
    setView('notes')
  }
  const openTask = (id: string) => {
    setFocusTask(id)
    setView('work')
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-y-auto px-6 py-5">
      <section aria-label="Oggi" className="space-y-3 border border-slate-800 bg-panel p-4">
        <p className="font-semibold text-slate-300 text-sm capitalize">{dateLabel}</p>
        <MascotTipPanel bare />
      </section>
      <PageHeader
        title="Bacheca"
        text="I task di oggi, gli appuntamenti e i post-it con scadenza. Trascina i post-it per spostarli, usa l'angolo per ridimensionarli."
      />
      <SeasonBanner />
      <div className="grid gap-4 lg:grid-cols-3">
        <section aria-label="Task di oggi" className="flex h-80 min-h-0 flex-col border border-slate-800 p-4">
          <h3 className="mb-2 flex items-center gap-2 font-semibold text-sm">
            <ListTodo size={16} className="text-slate-500" /> Task di oggi
          </h3>
          <p className="mb-2 text-slate-400 text-xs">
            Chiusi {taskStats.closed} · Aperti {taskStats.open} · Da fare {taskStats.todo}
          </p>
          {dueTasks.length === 0 && <Empty>Nessun task in scadenza oggi.</Empty>}
          <ul className="min-h-0 flex-1 overflow-y-auto pr-1 flex flex-col gap-1">
            {dueTasks.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => openTask(t.id)}
                  className="flex w-full items-center gap-2 border border-slate-800 p-2 text-left text-sm hover:border-slate-600"
                >
                  <span className="min-w-0 flex-1 truncate">{t.title}</span>
                  <span className={`text-xs ${PRIORITY_COLOR[t.priority]}`}>
                    {PRIORITY_LABEL[t.priority]}
                  </span>
                  {t.dueDate && t.dueDate.slice(0, 10) < today && (
                    <span className="text-red-400 text-xs">scaduto</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section
          aria-label="Appuntamenti di oggi"
          className="flex h-80 min-h-0 flex-col border border-slate-800 p-4"
        >
          <h3 className="mb-2 flex items-center gap-2 font-semibold text-sm">
            <CalendarDays size={16} className="text-slate-500" /> Calendario di oggi
          </h3>
          <p className="mb-2 text-slate-400 text-xs">
            In programma {eventStats.planned} · Effettuati {eventStats.done}
          </p>
          {events.length === 0 && <Empty>Nessun evento in calendario oggi.</Empty>}
          <ul className="min-h-0 flex-1 overflow-y-auto pr-1 flex flex-col gap-1">
            {events.map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => setView('planner')}
                  className="flex w-full items-center gap-2 border border-slate-800 p-2 text-left text-sm hover:border-slate-600"
                >
                  <span className="w-24 shrink-0 font-mono text-slate-400 text-xs">
                    {hhmm(e.start)}–{hhmm(e.end)}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{e.title}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section
          aria-label="Email ricevute oggi"
          className="flex h-80 min-h-0 flex-col border border-slate-800 p-4"
        >
          <h3 className="mb-2 flex items-center gap-2 font-semibold text-sm">
            <Mail size={16} className="text-slate-500" /> Email ricevute oggi ({mailToday.length})
          </h3>
          {mailToday.length === 0 && <Empty>Nessuna email ricevuta oggi.</Empty>}
          <ul className="min-h-0 flex-1 overflow-y-auto pr-1 flex flex-col gap-1">
            {mailToday.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => {
                    setEmailTab('posta')
                    setView('email')
                  }}
                  className="flex w-full items-center gap-2 border border-slate-800 p-2 text-left text-sm hover:border-slate-600"
                >
                  <span className="w-12 shrink-0 font-mono text-slate-400 text-xs">{hhmm(m.receivedAt)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{m.subject.trim() || '(senza oggetto)'}</span>
                    <span className="block truncate text-slate-500 text-xs">
                      {m.from || '(mittente sconosciuto)'}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <section aria-label="Post-it con scadenza" className="min-h-0">
        <h3 className="mb-2 font-semibold text-sm">Post-it con scadenza</h3>
        {stickies.length === 0 && (
          <Empty>Nessun post-it con scadenza: aggiungine una a una nota adesiva per vederla qui.</Empty>
        )}
        <div
          ref={areaRef}
          className="relative w-full overflow-hidden border border-slate-800 bg-slate-950/60"
          style={{
            height: stickies.length ? BOARD_HEIGHT : 0,
            backgroundImage: 'radial-gradient(rgba(148,163,184,.12) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        >
          {stickies.map((n, i) => {
            const rect = layout[n.id]
            return rect ? (
              <Sticky
                key={n.id}
                note={n}
                rect={rect}
                today={today}
                index={i}
                width={width}
                onChange={(r) => commit(n.id, r)}
                onOpen={() => openNote(n)}
              />
            ) : null
          })}
        </div>
      </section>
    </div>
  )
}

function Sticky({
  note,
  rect,
  today,
  index,
  width,
  onChange,
  onOpen,
}: {
  note: Note
  rect: BoardRect
  today: string
  index: number
  width: number
  onChange: (r: BoardRect) => void
  onOpen: () => void
}) {
  const [live, setLive] = useState<BoardRect | null>(null)
  const latest = useRef<BoardRect | null>(null)
  const shown = live ?? rect
  const drag = useRef<{
    x: number
    y: number
    mode: 'move' | 'resize'
    moved: boolean
  } | null>(null)
  const state = note.dueDate ? dueState(note.dueDate, today) : 'later'
  // Leggera inclinazione stabile per ogni post-it, come su una bacheca vera.
  const tilt = ((index * 37) % 5) - 2

  const start = (mode: 'move' | 'resize') => (e: ReactPointerEvent<HTMLElement>) => {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, mode, moved: false }
  }
  const move = (e: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true
    latest.current = (d.mode === 'move' ? moveRect : resizeRect)(rect, dx, dy, width, BOARD_HEIGHT)
    setLive(latest.current)
  }
  const end = () => {
    const d = drag.current
    drag.current = null
    if (latest.current && d?.moved) onChange(latest.current)
    latest.current = null
    setLive(null)
  }

  return (
    <article
      aria-label={`Post-it ${displayTitle(note)}`}
      className={`absolute flex flex-col text-slate-900 shadow-lg ${DUE_RING[state]} ${live ? 'z-20 shadow-2xl' : 'board-sticky transition-shadow hover:shadow-2xl'}`}
      style={{
        left: shown.x,
        top: shown.y,
        width: shown.w,
        height: shown.h,
        background: NOTE_BG[note.color],
        transform: live ? 'rotate(0deg) scale(1.02)' : `rotate(${tilt}deg)`,
        animationDelay: `${Math.min(index, 12) * 45}ms`,
      }}
    >
      <header
        className="flex cursor-grab touch-none select-none items-center justify-between gap-2 border-black/10 border-b px-2 py-1 active:cursor-grabbing"
        onPointerDown={start('move')}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <span className="truncate font-semibold text-sm">{displayTitle(note)}</span>
        <span className="shrink-0 text-xs">
          {note.dueDate ? new Date(`${note.dueDate.slice(0, 10)}T00:00`).toLocaleDateString('it-IT') : ''}
        </span>
      </header>
      <button
        type="button"
        onClick={onOpen}
        className="min-h-0 flex-1 overflow-hidden whitespace-pre-wrap p-2 text-left text-xs"
        aria-label={`Apri ${displayTitle(note)}`}
      >
        {note.content}
      </button>
      <div
        role="presentation"
        aria-hidden="true"
        className="absolute right-0 bottom-0 h-4 w-4 cursor-se-resize touch-none"
        style={{
          background: 'linear-gradient(135deg, transparent 50%, rgba(0,0,0,.35) 50%)',
        }}
        onPointerDown={start('resize')}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      />
    </article>
  )
}
