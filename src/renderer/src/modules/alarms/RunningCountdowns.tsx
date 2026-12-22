import type { CountdownTimer } from '@shared/timers'
import { useEffect, useState } from 'react'
import { TIMERS_CHANGED_EVENT } from '../../lib/timerEvents'

/** Quanti countdown sono in esecuzione: solo il conteggio, senza tempi che scorrono. */
export function RunningCountdowns() {
  const [timers, setTimers] = useState<CountdownTimer[]>([])

  useEffect(() => {
    const load = async () => {
      try {
        setTimers(await window.desktop.timers.list())
      } catch {
        setTimers([])
      }
    }
    void load()
    window.addEventListener(TIMERS_CHANGED_EVENT, load)
    const off = window.desktop.onAlarmsChanged(() => void load())
    return () => {
      window.removeEventListener(TIMERS_CHANGED_EVENT, load)
      off?.()
    }
  }, [])

  const running = timers.filter((t) => t.state === 'running').length
  if (running === 0) return null

  return (
    <div className="flex items-center gap-2 border border-emerald-500/20 bg-slate-950/40 px-3 py-2 text-sm">
      <span className="text-slate-400 text-xs uppercase tracking-wide">Countdown in corso</span>
      <span className="font-semibold text-emerald-400 tabular-nums">{running}</span>
    </div>
  )
}
