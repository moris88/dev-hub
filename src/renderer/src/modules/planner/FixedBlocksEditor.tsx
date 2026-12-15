import { isInvalidMeetLink, normalizeMeetLink } from '@shared/meet-link'
import { DAY_NAMES, type FixedBlock, type Settings } from '@shared/planner/scheduler'
import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { btnSecondary, field, iconBtnDanger } from '../../components/ui'

type BlockDraft = Omit<FixedBlock, 'id' | 'meetLink'> & { meetLink: string }

const minutesOf = (value: string): number => {
  const [hours, minutes] = value.split(':').map(Number)
  return hours * 60 + minutes
}

/** Eventi obbligatori o bloccati della settimana: si aggiungono e si tolgono, salvati subito nelle impostazioni del Planner. */
export function FixedBlocksEditor({
  settings,
  onChange,
}: {
  settings: Settings
  onChange: (next: Settings) => void
}) {
  const [block, setBlock] = useState<BlockDraft>({
    day: settings.workDays[0] ?? 1,
    start: '09:15',
    end: '10:00',
    title: '',
    meetLink: '',
  })
  const weeklyMinutes = settings.fixedBlocks.reduce(
    (total, item) => total + minutesOf(item.end) - minutesOf(item.start),
    0,
  )

  const add = () => {
    onChange({
      ...settings,
      fixedBlocks: [
        ...settings.fixedBlocks,
        {
          ...block,
          title: block.title.trim(),
          meetLink: normalizeMeetLink(block.meetLink),
          id: crypto.randomUUID(),
        },
      ],
    })
    setBlock({ ...block, title: '', meetLink: '' })
  }

  return (
    <section aria-label="Eventi obbligatori e bloccati" className="space-y-3">
      <h4 className="font-semibold text-sm">
        Eventi fissi/bloccati settimanali · {(weeklyMinutes / 60).toFixed(2)} h settimanali
      </h4>
      <div className="grid gap-2 sm:grid-cols-[1fr_130px_100px_100px_auto]">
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
          aria-label="Aggiungi evento obbligatorio"
          disabled={!block.title.trim() || block.end <= block.start || isInvalidMeetLink(block.meetLink)}
          onClick={add}
        >
          <Plus size={14} aria-hidden="true" />
        </button>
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
            </li>
          ))}
      </ul>
    </section>
  )
}
