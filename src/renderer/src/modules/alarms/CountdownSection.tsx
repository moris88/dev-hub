import {
  addTime,
  type CountdownTimer,
  describeDuration,
  formatClock,
  pauseTimer,
  remainingSec,
  restartTimer,
  resumeTimer,
  startTimer,
  TIMER_MAX_SEC,
  TIMER_PRESETS,
} from '@shared/timers'
import { Pause, Play, Plus, RotateCcw, Timer, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { btnPrimary, btnSecondary, field, iconBtnDanger, useToast } from '../../components/ui'
import { notifyTimersChanged, TIMERS_CHANGED_EVENT } from '../../lib/timerEvents'

/** Una cifra a pannello: al cambio la metà alta cade e quella nuova si alza, come sui tabelloni a palette. */
function Flap({ ch, color }: { ch: string; color: string }) {
  const [shown, setShown] = useState(ch)
  const animating = ch !== shown
  useEffect(() => {
    if (ch === shown) return
    const id = setTimeout(() => setShown(ch), 620)
    return () => clearTimeout(id)
  }, [ch, shown])
  const half = (cls: string, digit: string, real = false) => (
    <div className={`flap-half ${cls}`} aria-hidden="true">
      {real ? <span>{digit}</span> : <span data-d={digit} className="before:content-[attr(data-d)]" />}
    </div>
  )
  return (
    <span
      aria-hidden="true"
      className={`flap relative inline-block h-14 w-10 border border-neutral-800 font-bold text-4xl tabular-nums ${color}`}
    >
      {half('flap-top', ch, !animating)}
      {half('flap-bottom', animating ? shown : ch)}
      {animating && half('flap-top flap-fall-top', shown)}
      {animating && half('flap-bottom flap-rise-bottom', ch)}
      <span className="absolute inset-x-0 top-1/2 z-10 h-px bg-black" />
    </span>
  )
}

/** Cifre a pannelli come il tabellone di una stazione: fondo scuro, ambra, linea di cerniera al centro. */
function Board({ clock, state }: { clock: string; state: 'run' | 'pause' | 'done' }) {
  const color = state === 'done' ? 'text-red-400' : state === 'pause' ? 'text-amber-200/50' : 'text-amber-300'
  return (
    <div
      role="timer"
      aria-label={`Tempo rimasto ${clock}`}
      className="inline-flex items-center gap-1 border border-black bg-black p-2 font-mono"
    >
      {clock.split('').map((ch, i) =>
        ch === ':' ? (
          <span key={i} aria-hidden="true" className={`px-0.5 font-bold text-3xl ${color}`}>
            :
          </span>
        ) : (
          <Flap key={i} ch={ch} color={color} />
        ),
      )}
    </div>
  )
}

function TimerCard({
  timer,
  now,
  onChange,
  onDelete,
}: {
  timer: CountdownTimer
  now: Date
  onChange: (t: CountdownTimer) => void
  onDelete: () => void
}) {
  const left = Math.min(timer.durationSec, remainingSec(timer, now))
  const done = timer.state === 'finished' || (timer.state === 'running' && left === 0)
  const running = timer.state === 'running' && !done
  const percent = done
    ? 100
    : Math.min(100, Math.max(0, ((timer.durationSec - left) / timer.durationSec) * 100))
  return (
    <article
      aria-label={`Countdown ${timer.label || describeDuration(timer.durationSec)}`}
      className={`flex flex-col gap-3 border p-4 ${
        done
          ? 'border-amber-400/60 bg-gradient-to-br from-amber-400/15 to-slate-900'
          : running
            ? 'border-emerald-500/40 bg-gradient-to-br from-emerald-500/10 to-slate-900'
            : 'border-slate-700 bg-slate-900/60'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <Board
          clock={done ? '0:00' : formatClock(left)}
          state={done ? 'done' : timer.state === 'paused' ? 'pause' : 'run'}
        />
        <Timer size={20} className={done ? 'text-amber-300' : 'text-emerald-400'} />
      </div>
      <div className="h-1.5 w-full bg-slate-800" role="presentation">
        <div
          className={`h-full transition-[width] duration-1000 ease-linear ${done ? 'bg-amber-400' : 'bg-emerald-400'}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="truncate text-slate-400 text-xs">
        {timer.label.trim() && (
          <span className="mr-2 font-medium text-slate-100 text-sm">{timer.label.trim()}</span>
        )}
        {done
          ? `Tempo scaduto · durata ${describeDuration(timer.durationSec)}`
          : `${timer.state === 'paused' ? 'In pausa · ' : ''}durata ${describeDuration(timer.durationSec)}`}
      </p>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-slate-800 border-t pt-2">
        <div className="flex flex-wrap gap-1">
          {!done && (
            <button
              type="button"
              className={btnSecondary}
              title={running ? 'Pausa' : 'Riprendi'}
              aria-label={running ? 'Pausa' : 'Riprendi'}
              onClick={() =>
                onChange(running ? pauseTimer(timer, new Date()) : resumeTimer(timer, new Date()))
              }
            >
              {running ? <Pause size={14} /> : <Play size={14} />}
            </button>
          )}
          {!done && (
            <button
              type="button"
              className={btnSecondary}
              title="Aggiungi un minuto"
              aria-label="Aggiungi un minuto"
              onClick={() => onChange(addTime(timer, 60, new Date()))}
            >
              <Plus size={14} />
            </button>
          )}
          <button
            type="button"
            className={done ? btnPrimary : btnSecondary}
            title="Riavvia"
            aria-label="Riavvia"
            onClick={() => onChange(restartTimer(timer, new Date()))}
          >
            <RotateCcw size={14} />
          </button>
        </div>
        <button
          type="button"
          className={iconBtnDanger}
          title="Elimina"
          aria-label="Elimina il countdown"
          onClick={onDelete}
        >
          <Trash2 size={15} />
        </button>
      </div>
    </article>
  )
}

/** Countdown: tempi pronti a un clic o durata personalizzata; la notifica arriva anche a finestra chiusa. */
export function CountdownSection({ now }: { now: Date }) {
  const toast = useToast()
  const [timers, setTimers] = useState<CountdownTimer[]>([])
  const [minutes, setMinutes] = useState('')
  const [seconds, setSeconds] = useState('')
  const [label, setLabel] = useState('')

  const load = useCallback(async () => {
    try {
      setTimers(await window.desktop.timers.list())
    } catch {
      toast('error', 'Impossibile leggere i countdown.')
    }
  }, [toast])

  useEffect(() => {
    void load()
    const reload = () => void load()
    window.addEventListener(TIMERS_CHANGED_EVENT, reload)
    const off = window.desktop.onAlarmsChanged(reload)
    return () => {
      window.removeEventListener(TIMERS_CHANGED_EVENT, reload)
      off()
    }
  }, [load])

  const save = async (t: CountdownTimer) => {
    try {
      await window.desktop.timers.save(t)
      notifyTimersChanged()
    } catch {
      toast('error', 'Salvataggio non riuscito.')
    }
  }

  const start = (sec: number, name = '') => void save(startTimer(sec, name, new Date()))

  const custom = Number(minutes || 0) * 60 + Number(seconds || 0)
  const customValid = Number.isFinite(custom) && custom >= 1 && custom <= TIMER_MAX_SEC

  const sorted = useMemo(() => {
    const rank = (t: CountdownTimer) => (t.state === 'running' ? 0 : t.state === 'paused' ? 1 : 2)
    return [...timers].sort((a, b) => rank(a) - rank(b) || remainingSec(a, now) - remainingSec(b, now))
  }, [timers, now])

  return (
    <section aria-label="Countdown" className="space-y-3">
      <div>
        <h2 className="font-semibold text-slate-200">Countdown</h2>
        <p className="text-slate-400 text-sm">
          Scegli un tempo e parte subito: alla fine arriva la notifica di sistema.
        </p>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Tempi pronti">
        {TIMER_PRESETS.map((p) => (
          <button key={p.sec} type="button" className={btnSecondary} onClick={() => start(p.sec)}>
            <Timer size={14} /> {p.label}
          </button>
        ))}
      </div>
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!customValid) return
          start(custom, label.trim())
          setMinutes('')
          setSeconds('')
          setLabel('')
        }}
      >
        <input
          type="number"
          min={0}
          max={1440}
          inputMode="numeric"
          aria-label="Minuti"
          placeholder="min"
          className={`${field} !w-24 shrink-0`}
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
        />
        <input
          type="number"
          min={0}
          max={59}
          inputMode="numeric"
          aria-label="Secondi"
          placeholder="sec"
          className={`${field} !w-24 shrink-0`}
          value={seconds}
          onChange={(e) => setSeconds(e.target.value)}
        />
        <input
          aria-label="Nome del countdown"
          placeholder="Nome (facoltativo)"
          maxLength={100}
          className={`${field} min-w-0 flex-1`}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <button type="submit" className={`${btnPrimary} shrink-0`} disabled={!customValid}>
          <Plus size={14} /> Avvia
        </button>
      </form>
      {sorted.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-4">
          {sorted.map((t) => (
            <TimerCard
              key={t.id}
              timer={t}
              now={now}
              onChange={(next) => void save(next)}
              onDelete={() =>
                void window.desktop.timers
                  .remove(t.id)
                  .then(notifyTimersChanged)
                  .catch(() => toast('error', 'Eliminazione non riuscita.'))
              }
            />
          ))}
        </div>
      )}
    </section>
  )
}
