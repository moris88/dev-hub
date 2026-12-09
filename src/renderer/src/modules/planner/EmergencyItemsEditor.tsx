import type { WeekItem } from '@shared/planner/scheduler'
import { Plus, Trash2 } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { field, iconBtn, iconBtnDanger } from '../../components/ui'

const toMinutes = (hours: string) => Math.round(Number(hours.replace(',', '.')) * 60)
const validMinutes = (minutes: number) => Number.isFinite(minutes) && minutes >= 15 && minutes <= 2400

/** Task della card Emergenze: nome + ore, valgono solo per questa settimana (non sono task dell'app). */
export function EmergencyItemsEditor({
  items,
  disabled,
  onChange,
}: {
  items: WeekItem[]
  disabled: boolean
  onChange: (items: WeekItem[]) => void
}) {
  const [title, setTitle] = useState('')
  const [hours, setHours] = useState('')

  const add = (event: FormEvent) => {
    event.preventDefault()
    const minutes = toMinutes(hours)
    if (!title.trim() || !validMinutes(minutes)) return
    onChange([...items, { id: crypto.randomUUID(), title: title.trim(), minutes }])
    setTitle('')
    setHours('')
  }

  return (
    <div className="space-y-1.5">
      <p className="font-medium text-slate-400 text-xs">Task di emergenza della settimana</p>
      {items.length === 0 && (
        <p className="text-slate-500 text-xs">Nessun task: le emergenze non entrano nel calendario.</p>
      )}
      {items.map((item) => (
        <div key={item.id} className="flex items-center gap-1.5">
          <span className="min-w-0 flex-1 truncate text-sm" title={item.title}>
            {item.title}
          </span>
          <input
            key={item.minutes}
            className={`${field} !w-16 py-1 text-xs`}
            type="number"
            min={0.25}
            step={0.25}
            defaultValue={item.minutes / 60}
            disabled={disabled}
            aria-label={`Ore di ${item.title}`}
            onBlur={(e) => {
              const minutes = toMinutes(e.target.value)
              if (validMinutes(minutes) && minutes !== item.minutes)
                onChange(items.map((other) => (other.id === item.id ? { ...other, minutes } : other)))
            }}
          />
          <span className="text-slate-500 text-xs">h</span>
          {!disabled && (
            <button
              type="button"
              className={iconBtnDanger}
              aria-label={`Togli ${item.title}`}
              onClick={() => onChange(items.filter((other) => other.id !== item.id))}
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      ))}
      {!disabled && (
        <form onSubmit={add} className="flex items-center gap-1.5">
          <input
            className={`${field} min-w-0 flex-1 py-1 text-xs`}
            placeholder="Nuovo task di emergenza…"
            value={title}
            maxLength={200}
            aria-label="Titolo del task di emergenza"
            onChange={(e) => setTitle(e.target.value)}
          />
          <input
            className={`${field} !w-16 py-1 text-xs`}
            type="number"
            min={0.25}
            step={0.25}
            placeholder="ore"
            value={hours}
            aria-label="Ore del task di emergenza"
            onChange={(e) => setHours(e.target.value)}
          />
          <button
            type="submit"
            className={iconBtn}
            aria-label="Aggiungi il task di emergenza"
            disabled={!title.trim() || !validMinutes(toMinutes(hours))}
          >
            <Plus size={14} />
          </button>
        </form>
      )}
    </div>
  )
}
