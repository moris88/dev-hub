import type { TodayEvent } from '@shared/bar-events'
import { CalendarDays, Video } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ListRow, listBox } from '../../components/ui'

/** Menu a tendina dell'icona «Eventi di oggi» della barra: apre il calendario o il link della call. */
export function BarEventsPopover() {
  const [events, setEvents] = useState<TodayEvent[] | null>(null)

  useEffect(() => {
    let alive = true
    void window.desktop.barEvents.today().then((list) => {
      if (alive) setEvents(list)
    })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void window.desktop.barEvents.close()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      alive = false
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  const act = (id: string) => void window.desktop.barEvents.act(id)

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden border border-slate-700 bg-panel">
      <ul className={`${listBox} min-h-0 flex-1 overflow-y-auto border-0`}>
        <ListRow
          leading={<CalendarDays size={15} className="text-emerald-400" />}
          title="Apri il calendario"
          onSelect={() => act('calendar')}
        />
        {events === null && <li className="px-3 py-2 text-xs text-slate-500">Caricamento…</li>}
        {events?.length === 0 && <li className="px-3 py-2 text-xs text-slate-500">Nessun evento oggi</li>}
        {events?.map((e) => (
          <ListRow
            key={e.id}
            leading={e.meetLink ? <Video size={14} className="text-emerald-400" /> : undefined}
            title={e.title}
            subtitle={e.meetLink ? `${timeRange(e)} · apri la call` : `${timeRange(e)} · vai al calendario`}
            onSelect={() => act(e.id)}
          />
        ))}
      </ul>
    </div>
  )
}

function timeRange(e: TodayEvent): string {
  if (!e.start) return 'Tutto il giorno'
  return e.end ? `${e.start}–${e.end}` : e.start
}
