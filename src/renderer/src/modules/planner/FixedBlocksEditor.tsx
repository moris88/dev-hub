import { isInvalidMeetLink, normalizeMeetLink } from '@shared/meet-link'
import { DAY_NAMES, type FixedBlock, type Settings } from '@shared/planner/scheduler'
import { Pencil, Plus, Save, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { btnSecondary, field, iconBtn, iconBtnDanger } from '../../components/ui'

type BlockDraft = Omit<FixedBlock, 'id' | 'meetLink'> & { meetLink: string }

const minutesOf = (value: string): number => {
  const [hours, minutes] = value.split(':').map(Number)
  return hours * 60 + minutes
}

const emptyBlock = (day: number): BlockDraft => ({
  day,
  start: '09:15',
  end: '10:00',
  title: '',
  meetLink: '',
})

/**
 * Eventi obbligatori o bloccati ricorrenti: si aggiungono, si modificano e si tolgono.
 * Salvati subito nelle impostazioni del Planner; una modifica non tocca le settimane passate già registrate.
 */
export function FixedBlocksEditor({
  settings,
  onChange,
}: {
  settings: Settings
  onChange: (next: Settings) => void
}) {
  const [block, setBlock] = useState<BlockDraft>(() => emptyBlock(settings.workDays[0] ?? 1))
  /** Id del blocco in modifica: il form in alto ne mostra i valori. */
  const [editingId, setEditingId] = useState<string | null>(null)
  const weeklyMinutes = settings.fixedBlocks.reduce(
    (total, item) => total + minutesOf(item.end) - minutesOf(item.start),
    0,
  )
  const valid = Boolean(block.title.trim()) && block.end > block.start && !isInvalidMeetLink(block.meetLink)

  const reset = () => {
    setEditingId(null)
    setBlock({ ...block, title: '', meetLink: '' })
  }

  const save = () => {
    const fields = {
      day: block.day,
      start: block.start,
      end: block.end,
      title: block.title.trim(),
      meetLink: normalizeMeetLink(block.meetLink),
    }
    if (editingId) {
      onChange({
        ...settings,
        fixedBlocks: settings.fixedBlocks.map((item) =>
          item.id === editingId ? { ...item, ...fields } : item,
        ),
      })
      setEditingId(null)
      setBlock({ ...block, title: '', meetLink: '' })
      return
    }
    onChange({ ...settings, fixedBlocks: [...settings.fixedBlocks, { ...fields, id: crypto.randomUUID() }] })
    setBlock({ ...block, title: '', meetLink: '' })
  }

  const startEdit = (item: FixedBlock) => {
    setEditingId(item.id)
    setBlock({
      day: item.day,
      start: item.start,
      end: item.end,
      title: item.title,
      meetLink: item.meetLink ?? '',
    })
  }

  return (
    <section aria-label="Eventi obbligatori e bloccati" className="space-y-3">
      <h4 className="font-semibold text-sm">
        Eventi fissi/bloccati settimanali · {(weeklyMinutes / 60).toFixed(2)} h settimanali
      </h4>
      <div className="grid gap-2 sm:grid-cols-[1fr_130px_100px_100px_auto_auto]">
        <input
          className={field}
          placeholder="Titolo"
          aria-label="Titolo evento obbligatorio"
          value={block.title}
          onChange={(event) => setBlock({ ...block, title: event.target.value })}
        />
        <select
          className={field}
          aria-label="Giorno"
          value={block.day}
          onChange={(event) => setBlock({ ...block, day: Number(event.target.value) })}
        >
          {settings.workDays.map((day) => (
            <option key={day} value={day}>
              {DAY_NAMES[day]}
            </option>
          ))}
        </select>
        <input
          className={field}
          type="time"
          step="900"
          aria-label="Dalle"
          value={block.start}
          onChange={(event) => setBlock({ ...block, start: event.target.value })}
        />
        <input
          className={field}
          type="time"
          step="900"
          aria-label="Alle"
          value={block.end}
          onChange={(event) => setBlock({ ...block, end: event.target.value })}
        />
        <button
          type="button"
          className={btnSecondary}
          aria-label={editingId ? 'Salva evento obbligatorio' : 'Aggiungi evento obbligatorio'}
          disabled={!valid}
          onClick={save}
        >
          {editingId ? <Save size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
        </button>
        {editingId && (
          <button type="button" className={btnSecondary} aria-label="Annulla modifica" onClick={reset}>
            <X size={14} aria-hidden="true" />
          </button>
        )}
      </div>
      <input
        className={field}
        type="url"
        placeholder="Link della call (facoltativo, es. meet.google.com/abc-defg-hij)"
        aria-label="Link della call"
        aria-invalid={isInvalidMeetLink(block.meetLink)}
        value={block.meetLink}
        onChange={(event) => setBlock({ ...block, meetLink: event.target.value })}
      />
      <ul className="divide-y divide-slate-800 border-slate-800 border-y">
        {[...settings.fixedBlocks]
          .sort((a, b) => a.day - b.day || a.start.localeCompare(b.start))
          .map((item) => (
            <li key={item.id} className="flex items-center justify-between py-2 text-sm">
              <span>
                {item.title}
                <span className="ml-2 font-mono text-slate-500 text-xs">
                  {DAY_NAMES[item.day]} · {item.start}–{item.end}
                </span>
                {item.meetLink && (
                  <a href={item.meetLink} className="ml-2 text-emerald-300 text-xs hover:underline">
                    Call
                  </a>
                )}
              </span>
              <span className="flex gap-1">
                <button
                  type="button"
                  aria-label={`Modifica ${item.title}`}
                  className={iconBtn}
                  onClick={() => startEdit(item)}
                >
                  <Pencil size={14} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={`Elimina ${item.title}`}
                  className={iconBtnDanger}
                  onClick={() =>
                    onChange({
                      ...settings,
                      fixedBlocks: settings.fixedBlocks.filter((v) => v.id !== item.id),
                    })
                  }
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </span>
            </li>
          ))}
      </ul>
    </section>
  )
}
