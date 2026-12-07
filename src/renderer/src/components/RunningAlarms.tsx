import { type ActiveCounts, countActive } from '@shared/active-counts'
import type { Alarm } from '@shared/alarms'
import type { CountdownTimer } from '@shared/timers'
import { useSetAtom } from 'jotai'
import { AlarmClock, Timer } from 'lucide-react'
import { useEffect, useState } from 'react'
import { viewAtom } from '../store/atoms'

const POLL_MS = 3000

const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many)

/** Nella barra laterale: quante sveglie sono accese e quanti countdown sono in corso, per andarci. */
export function RunningAlarms({ compact = false }: { compact?: boolean }) {
  const setView = useSetAtom(viewAtom)
  const [counts, setCounts] = useState<ActiveCounts | null>(null)

  useEffect(() => {
    let alive = true
    const load = () =>
      Promise.all([window.desktop.alarms.list(), window.desktop.timers.list()])
        .then(([alarms, timers]: [Alarm[], CountdownTimer[]]) => {
          if (alive) setCounts(countActive(alarms, timers))
        })
        .catch(() => undefined)
    void load()
    const off = window.desktop.onAlarmsChanged(() => void load())
    const id = window.setInterval(load, POLL_MS)
    return () => {
      alive = false
      off()
      window.clearInterval(id)
    }
  }, [])

  if (!counts || (counts.alarms === 0 && counts.timers === 0)) return null

  const go = () => setView('alarms')
  const alarmLabel = `${counts.alarms} ${plural(counts.alarms, 'sveglia attiva', 'sveglie attive')}`
  const timerLabel = `${counts.timers} ${plural(counts.timers, 'timer in corso', 'timer in corso')}`

  if (compact)
    return (
      <section
        aria-label="Sveglie e timer attivi"
        className="flex shrink-0 flex-col items-center gap-1 border-slate-800 border-t py-2"
      >
        {counts.alarms > 0 && (
          <button
            type="button"
            aria-label={`Vai alle sveglie: ${alarmLabel}`}
            title={alarmLabel}
            className="relative p-2 text-sky-300 hover:bg-slate-800 hover:text-white"
            onClick={go}
          >
            <AlarmClock size={24} />
            <span className="absolute top-0 right-0 min-w-4 bg-sky-400 px-1 font-semibold text-[10px] text-slate-900 leading-4">
              {counts.alarms}
            </span>
          </button>
        )}
        {counts.timers > 0 && (
          <button
            type="button"
            aria-label={`Vai ai timer: ${timerLabel}`}
            title={timerLabel}
            className="relative p-2 text-emerald-300 hover:bg-slate-800 hover:text-white"
            onClick={go}
          >
            <Timer size={24} />
            <span className="absolute top-0 right-0 min-w-4 bg-emerald-400 px-1 font-semibold text-[10px] text-slate-900 leading-4">
              {counts.timers}
            </span>
          </button>
        )}
      </section>
    )

  return (
    <section
      aria-label="Sveglie e timer attivi"
      className="shrink-0 space-y-1 border-slate-800 border-t px-2 py-2"
    >
      {counts.alarms > 0 && (
        <button
          type="button"
          onClick={go}
          className="flex w-full items-center gap-2 border border-slate-800 px-2 py-1 text-left text-xs text-slate-200 hover:bg-slate-800"
        >
          <AlarmClock size={14} className="shrink-0 text-sky-300" />
          <span className="flex-1 truncate">{alarmLabel}</span>
          <span className="bg-sky-400/20 px-1.5 font-semibold text-sky-200 tabular-nums">
            {counts.alarms}
          </span>
        </button>
      )}
      {counts.timers > 0 && (
        <button
          type="button"
          onClick={go}
          className="flex w-full items-center gap-2 border border-slate-800 px-2 py-1 text-left text-xs text-slate-200 hover:bg-slate-800"
        >
          <Timer size={14} className="shrink-0 text-emerald-300" />
          <span className="flex-1 truncate">{timerLabel}</span>
          <span className="bg-emerald-400/20 px-1.5 font-semibold text-emerald-200 tabular-nums">
            {counts.timers}
          </span>
        </button>
      )}
    </section>
  )
}
