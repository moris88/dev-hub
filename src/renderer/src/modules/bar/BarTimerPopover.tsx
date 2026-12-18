import { type CountdownTimer, formatClock, remainingSec, startTimer, TIMER_PRESETS } from '@shared/timers'
import { CalendarClock, Timer } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { PopoverFrame } from '../../components/PopoverFrame'
import { ListRow, listBox } from '../../components/ui'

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
      {error && <p className="border-b border-red-800 bg-red-950/40 p-2 text-red-300 text-xs">{error}</p>}
      <ul className={`${listBox}`}>
        <ListRow
          wrap
          leading={<CalendarClock size={15} className="text-emerald-400" />}
          title="Apri i countdown"
          onSelect={() => void window.desktop.barEvents.openSection('alarms')}
        />
        {timers.map((timer) => (
          <ListRow
            wrap
            key={timer.id}
            leading={<Timer size={15} className="text-emerald-400" />}
            title={timer.label || 'Countdown'}
            actions={<span className="tabular-nums text-xs">{formatClock(remainingSec(timer, now))}</span>}
            onDelete={() => void remove(timer.id)}
            deleteLabel="Annulla il countdown"
          />
        ))}
        {TIMER_PRESETS.map((preset) => (
          <ListRow
            wrap
            key={preset.sec}
            leading={<Timer size={15} className="text-slate-400" />}
            title={`Avvia ${preset.label}`}
            onSelect={() => void start(preset.sec, preset.label)}
          />
        ))}
      </ul>
    </PopoverFrame>
  )
}
