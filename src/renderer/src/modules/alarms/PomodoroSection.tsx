import {
  POMODORO_LABEL,
  POMODORO_MAX,
  POMODORO_MIN,
  type PomodoroKind,
  type PomodoroSettings,
  pomodoroSeconds,
} from '@shared/pomodoro'
import { startTimer } from '@shared/timers'
import { Coffee, Timer } from 'lucide-react'
import { useState } from 'react'
import { btnPrimary, btnSecondary, field, Label, useToast } from '../../components/ui'
import { loadPomodoro, savePomodoro } from '../../lib/pomodoroPrefs'
import { notifyTimersChanged } from '../../lib/timerEvents'

const FIELDS: { key: keyof PomodoroSettings; label: string }[] = [
  { key: 'workMin', label: 'Lavoro (min)' },
  { key: 'shortMin', label: 'Pausa breve (min)' },
  { key: 'longMin', label: 'Pausa lunga (min)' },
]

/** Pomodoro: durate di lavoro e pausa configurabili, ogni fase parte come countdown con notifica. */
export function PomodoroSection() {
  const toast = useToast()
  const [settings, setSettings] = useState<PomodoroSettings>(loadPomodoro)
  const [drafts, setDrafts] = useState({
    workMin: String(settings.workMin),
    shortMin: String(settings.shortMin),
    longMin: String(settings.longMin),
  })

  // Il valore si applica solo quando si esce dal campo: mentre si digita non viene corretto.
  const commit = (key: keyof PomodoroSettings) => {
    const n = Number(drafts[key])
    const valid = Number.isInteger(n) && n >= POMODORO_MIN && n <= POMODORO_MAX
    if (!valid) {
      setDrafts((d) => ({ ...d, [key]: String(settings[key]) }))
      return
    }
    const next = { ...settings, [key]: n }
    setSettings(next)
    savePomodoro(next)
  }

  const start = async (kind: PomodoroKind) => {
    try {
      await window.desktop.timers.save(
        startTimer(pomodoroSeconds(settings, kind), POMODORO_LABEL[kind], new Date()),
      )
      notifyTimersChanged()
    } catch {
      toast('error', 'Avvio del pomodoro non riuscito.')
    }
  }

  return (
    <section aria-label="Pomodoro" className="space-y-3">
      <div>
        <h2 className="font-semibold text-slate-200">Pomodoro</h2>
        <p className="text-slate-400 text-sm">
          Cicli di lavoro e pausa: scegli le durate e avvia la fase. Ogni fase diventa un countdown con
          notifica.
        </p>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Avvia una fase">
        <button
          type="button"
          className={`${btnPrimary} whitespace-nowrap`}
          onClick={() => void start('work')}
        >
          <Timer size={14} /> Avvia lavoro · {settings.workMin} min
        </button>
        <button
          type="button"
          className={`${btnSecondary} whitespace-nowrap`}
          onClick={() => void start('short')}
        >
          <Coffee size={14} /> Pausa breve · {settings.shortMin} min
        </button>
        <button
          type="button"
          className={`${btnSecondary} whitespace-nowrap`}
          onClick={() => void start('long')}
        >
          <Coffee size={14} /> Pausa lunga · {settings.longMin} min
        </button>
      </div>
      <div className="grid max-w-2xl grid-cols-1 gap-3 sm:grid-cols-3">
        {FIELDS.map(({ key, label }) => (
          <Label key={key} text={label}>
            <input
              type="number"
              min={POMODORO_MIN}
              max={POMODORO_MAX}
              inputMode="numeric"
              className={field}
              value={drafts[key]}
              onChange={(e) => setDrafts((d) => ({ ...d, [key]: e.target.value }))}
              onBlur={() => commit(key)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commit(key)
              }}
            />
          </Label>
        ))}
      </div>
    </section>
  )
}
