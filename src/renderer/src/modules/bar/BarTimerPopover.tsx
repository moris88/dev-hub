import { type CountdownTimer, formatClock, remainingSec, startTimer, TIMER_PRESETS } from '@shared/timers'
import { CalendarClock, Timer, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import {
  MenuGroupsList,
  menuGroupTitleClass,
  menuInfoClass,
  menuItemClass,
} from '../../components/MenuButton'
import { PopoverFrame } from '../../components/PopoverFrame'
import { iconBtnDanger } from '../../components/ui'
import { useBarPopoverOpen } from '../../lib/useBarPopoverOpen'

/** Menu Timer rapido: i tempi pronti per avviare un countdown, quelli in corso e la sezione. */
export function BarTimerPopover() {
  const [timers, setTimers] = useState<CountdownTimer[]>([])
  const [now, setNow] = useState(() => new Date())
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(
    () =>
      window.desktop.timers
        .list()
        .then((list) => setTimers(list.filter((t) => t.state !== 'finished')))
        .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e))),
    [],
  )

  useEffect(() => {
    void load()
    const tick = window.setInterval(() => setNow(new Date()), 1000)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void window.desktop.barEvents.close()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearInterval(tick)
      window.removeEventListener('keydown', onKey)
    }
  }, [load])
  useBarPopoverOpen(load)

  const start = async (sec: number, label: string) => {
    setError(null)
    try {
      await window.desktop.timers.save(startTimer(sec, `Timer da ${label}`, new Date()))
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const remove = async (id: string) => {
    setError(null)
    try {
      await window.desktop.timers.remove(id)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <PopoverFrame title="Timer rapido">
      {error && <p className={`${menuInfoClass} text-red-300 text-xs`}>{error}</p>}
      <MenuGroupsList
        groups={[
          {
            items: [
              {
                label: 'Apri i countdown',
                icon: CalendarClock,
                onSelect: () => void window.desktop.barEvents.openSection('alarms'),
              },
            ],
          },
        ]}
      />
      {timers.length > 0 && (
        <div className="mt-1 border-slate-800 border-t pt-1">
          <div className={menuGroupTitleClass}>In corso</div>
          {timers.map((timer) => {
            const name = timer.label || 'Countdown'
            return (
              <div key={timer.id} className={`${menuItemClass} items-center`}>
                <Timer size={15} className="shrink-0 text-slate-400" aria-hidden="true" />
                <span className="min-w-0 flex-1 break-words">{name}</span>
                <span className="shrink-0 tabular-nums text-slate-400 text-xs">
                  {formatClock(remainingSec(timer, now))}
                </span>
                <button
                  type="button"
                  className={iconBtnDanger}
                  title="Annulla il countdown"
                  aria-label={`Annulla il countdown: ${name}`}
                  onClick={() => void remove(timer.id)}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            )
          })}
        </div>
      )}
      <div className="mt-1 border-slate-800 border-t pt-1">
        <MenuGroupsList
          groups={[
            {
              title: 'Avvia',
              items: TIMER_PRESETS.map((preset) => ({
                label: preset.label,
                icon: Timer,
                onSelect: () => void start(preset.sec, preset.label),
              })),
            },
          ]}
        />
      </div>
    </PopoverFrame>
  )
}
