import { nextEventAfter, type TodayEvent } from '@shared/bar-events'
import { CalendarDays } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { MenuGroupsList } from '../../components/MenuButton'
import { PopoverFrame } from '../../components/PopoverFrame'
import { useBarPopoverOpen } from '../../lib/useBarPopoverOpen'

/** Ogni quanto si aggiornano l'orario e il conto alla rovescia del prossimo evento. */
const TICK_MS = 15_000

/** Menu Orologio della barra: data, ora e prossimo evento di oggi. Il calendario si apre dalla riga in fondo. */
export function BarClockPopover() {
  const [now, setNow] = useState(() => new Date())
  const [events, setEvents] = useState<TodayEvent[]>([])

  const refresh = useCallback(() => {
    setNow(new Date())
    window.desktop.barEvents
      .today()
      .then(setEvents)
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    refresh()
    const tick = window.setInterval(refresh, TICK_MS)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void window.desktop.barEvents.close()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearInterval(tick)
      window.removeEventListener('keydown', onKey)
    }
  }, [refresh])
  useBarPopoverOpen(refresh)

  const hours = String(now.getHours()).padStart(2, '0')
  const minutes = String(now.getMinutes()).padStart(2, '0')
  const date = now.toLocaleDateString('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  const next = nextEventAfter(events, now.getHours() * 60 + now.getMinutes())

  return (
    <PopoverFrame title="Orologio">
      <div className="px-3 py-2">
        <span className="block font-medium text-lg tabular-nums">{`${hours}:${minutes}`}</span>
        <span className="block text-slate-400 text-xs capitalize">{date}</span>
      </div>
      <div className="px-3 py-2 text-slate-300 text-sm">
        {next ? (
          <>
            <span className="block break-words">{next.title}</span>
            <span className="block text-slate-500 text-xs">
              {next.minutes === 0 ? 'Inizia adesso' : `Inizia tra ${next.minutes}′`}
            </span>
          </>
        ) : (
          <span className="text-slate-500 text-xs">Nessun altro evento oggi</span>
        )}
      </div>
      <MenuGroupsList
        groups={[
          {
            items: [
              {
                label: 'Apri il calendario',
                icon: CalendarDays,
                onSelect: () => void window.desktop.barEvents.act('calendar'),
              },
            ],
          },
        ]}
      />
    </PopoverFrame>
  )
}
