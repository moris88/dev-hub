import type { Alarm } from '@shared/alarms'
import { useCallback, useState } from 'react'
import { api } from '../api'
import { btnDanger, btnPrimary, DetailBar, errorText, field, Label, Message, row, useLoad } from '../ui'

const DAYS = [
  { day: 1, short: 'L' },
  { day: 2, short: 'M' },
  { day: 3, short: 'M' },
  { day: 4, short: 'G' },
  { day: 5, short: 'V' },
  { day: 6, short: 'S' },
  { day: 0, short: 'D' },
]

const when = (a: Alarm) =>
  a.days.length
    ? DAYS.filter((d) => a.days.includes(d.day))
        .map((d) => d.short)
        .join(' ')
    : (a.date ?? 'Una volta')

export function AlarmsView() {
  const load = useCallback(() => api.get<Alarm[]>('alarms'), [])
  const { data, error, reload } = useLoad(load)
  const [open, setOpen] = useState<Alarm | null>(null)

  if (open)
    return (
      <AlarmForm
        alarm={open}
        onClose={() => {
          setOpen(null)
          reload()
        }}
      />
    )

  const toggle = async (a: Alarm) => {
    await api.patch(`alarms/${a.id}`, { enabled: !a.enabled })
    reload()
  }

  return (
    <div>
      <div className="p-3">
        <button
          type="button"
          className={btnPrimary}
          onClick={() => void api.post<Alarm>('alarms', {}).then(setOpen)}
        >
          Nuovo allarme
        </button>
      </div>
      {error && <Message tone="error">{error}</Message>}
      {data?.length === 0 && <Message>Nessun allarme.</Message>}
      <ul>
        {data?.map((a) => (
          <li key={a.id} className="flex items-center border-slate-800 border-b">
            <button type="button" className={`${row} border-b-0`} onClick={() => setOpen(a)}>
              <span className={`font-mono text-2xl ${a.enabled ? 'text-slate-100' : 'text-slate-600'}`}>
                {a.time}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate">{a.label || 'Allarme'}</span>
                <span className="block truncate text-slate-500 text-xs">{when(a)}</span>
              </span>
            </button>
            <input
              type="checkbox"
              aria-label="Attivo"
              className="mr-4 h-6 w-6 shrink-0"
              checked={a.enabled}
              onChange={() => void toggle(a)}
            />
          </li>
        ))}
      </ul>
    </div>
  )
}

function AlarmForm({ alarm, onClose }: { alarm: Alarm; onClose: () => void }) {
  const [a, setA] = useState(alarm)
  const [error, setError] = useState<string | null>(null)
  const toggleDay = (day: number) =>
    setA((x) => ({
      ...x,
      days: x.days.includes(day) ? x.days.filter((d) => d !== day) : [...x.days, day],
    }))

  const save = async () => {
    try {
      await api.patch(`alarms/${a.id}`, {
        label: a.label,
        time: a.time,
        days: a.days,
        date: a.days.length ? null : a.date,
        enabled: a.enabled,
        sound: a.sound,
      })
      onClose()
    } catch (e) {
      setError(errorText(e))
    }
  }
  const remove = async () => {
    if (!confirm('Eliminare l’allarme?')) return
    await api.del(`alarms/${a.id}`)
    onClose()
  }

  return (
    <div>
      <DetailBar onBack={onClose}>
        <button type="button" className={btnDanger} onClick={() => void remove()}>
          Elimina
        </button>
        <button type="button" className={btnPrimary} onClick={() => void save()}>
          Salva
        </button>
      </DetailBar>
      {error && <Message tone="error">{error}</Message>}
      <div className="space-y-3 p-3">
        <Label text="Ora">
          <input
            type="time"
            className={field}
            value={a.time}
            onChange={(e) => setA({ ...a, time: e.target.value })}
          />
        </Label>
        <Label text="Etichetta">
          <input className={field} value={a.label} onChange={(e) => setA({ ...a, label: e.target.value })} />
        </Label>
        <fieldset className="space-y-1">
          <legend className="text-slate-400 text-sm">Ripeti</legend>
          <div className="flex gap-1">
            {DAYS.map((d) => (
              <button
                key={d.day}
                type="button"
                aria-pressed={a.days.includes(d.day)}
                onClick={() => toggleDay(d.day)}
                className={`h-10 flex-1 border text-sm ${
                  a.days.includes(d.day)
                    ? 'border-emerald-500 bg-emerald-500/20 text-white'
                    : 'border-slate-700'
                }`}
              >
                {d.short}
              </button>
            ))}
          </div>
        </fieldset>
        {a.days.length === 0 && (
          <Label text="Giorno (vuoto = il prossimo)">
            <input
              type="date"
              className={field}
              value={a.date ?? ''}
              onChange={(e) => setA({ ...a, date: e.target.value || null })}
            />
          </Label>
        )}
        <label className="flex items-center gap-2 text-slate-300">
          <input
            type="checkbox"
            className="h-5 w-5"
            checked={a.sound}
            onChange={(e) => setA({ ...a, sound: e.target.checked })}
          />
          Suono
        </label>
        <label className="flex items-center gap-2 text-slate-300">
          <input
            type="checkbox"
            className="h-5 w-5"
            checked={a.enabled}
            onChange={(e) => setA({ ...a, enabled: e.target.checked })}
          />
          Attivo
        </label>
        <p className="text-slate-500 text-xs">L'allarme suona sul PC.</p>
      </div>
    </div>
  )
}
