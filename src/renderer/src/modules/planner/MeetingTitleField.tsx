import { useState } from 'react'
import { field } from '../../components/ui'

/** Titoli proposti per un meeting; «Altro» lascia scrivere un titolo libero. */
export const MEETING_TITLES = [
  'Riunione interna',
  'Riunione esterna',
  'Formazione personale',
  'Formazione aziendale',
  'Stand-up straordinaria',
  'Assessment',
  'Riunione dev straordinaria',
] as const

const OTHER = '__altro__'
const preset = (value: string) =>
  MEETING_TITLES.find((item) => item.toLowerCase() === value.trim().toLowerCase())

/** Scelta del titolo di un meeting tra quelli proposti, oppure libero con «Altro». */
export function MeetingTitleField({
  value,
  onChange,
  inputClass = field,
}: {
  value: string
  onChange: (title: string) => void
  inputClass?: string
}) {
  const [other, setOther] = useState(value.trim() !== '' && !preset(value))
  const selected = other ? OTHER : (preset(value) ?? '')
  return (
    <div className="space-y-2">
      <select
        className={inputClass}
        value={selected}
        aria-label="Titolo meeting"
        onChange={(event) => {
          const next = event.target.value
          setOther(next === OTHER)
          onChange(next === OTHER ? '' : next)
        }}
      >
        <option value="">Scegli un titolo…</option>
        {MEETING_TITLES.map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
        <option value={OTHER}>Altro (titolo libero)</option>
      </select>
      {other && (
        <input
          className={inputClass}
          value={value}
          maxLength={200}
          placeholder="Titolo del meeting"
          aria-label="Titolo libero del meeting"
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </div>
  )
}
