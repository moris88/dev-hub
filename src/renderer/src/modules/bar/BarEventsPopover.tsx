import type { TodayEvent } from '@shared/bar-events'
import { CalendarDays, Video } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { type MenuGroup, MenuGroupsList, menuInfoClass } from '../../components/MenuButton'
import { PopoverFrame } from '../../components/PopoverFrame'
import { useBarPopoverOpen } from '../../lib/useBarPopoverOpen'

/** Menu a tendina dell'icona «Eventi di oggi» della barra: apre il calendario o il link della call. */
export function BarEventsPopover() {
  const [events, setEvents] = useState<TodayEvent[] | null>(null)

  const load = useCallback(() => {
    void window.desktop.barEvents
      .today()
      .then(setEvents)
      .catch(() => setEvents([]))
  }, [])

  useEffect(() => {
    load()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void window.desktop.barEvents.close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [load])
  useBarPopoverOpen(load)

  const act = (id: string) => void window.desktop.barEvents.act(id)

  const groups: MenuGroup[] = [
    {
      items: [{ label: 'Apri il calendario', icon: CalendarDays, onSelect: () => act('calendar') }],
    },
  ]
  if (events && events.length > 0)
    groups.push({
      title: 'Oggi',
      items: events.map((e) => ({
        label: e.title,
        hint: e.meetLink ? `${timeRange(e)} · apri la call` : `${timeRange(e)} · vai al calendario`,
        icon: e.meetLink ? Video : CalendarDays,
        onSelect: () => act(e.id),
      })),
    })

  return (
    <PopoverFrame title="Eventi di oggi">
      <MenuGroupsList groups={groups} />
      {events === null && <p className={`${menuInfoClass} text-slate-500 text-xs`}>Caricamento…</p>}
      {events?.length === 0 && (
        <p className={`${menuInfoClass} text-slate-500 text-xs`}>Nessun evento oggi</p>
      )}
    </PopoverFrame>
  )
}

function timeRange(e: TodayEvent): string {
  if (!e.start) return 'Tutto il giorno'
  return e.end ? `${e.start}–${e.end}` : e.start
}
