import {
  applyMeetingFilters,
  DATE_PRESETS,
  type DatePreset,
  localIsoDate,
  rangeOf,
} from '@shared/meeting-date'
import { filterMeetingGroups, type MeetingGroup } from '@shared/meeting-groups'
import type { ProjectMeetings } from '@shared/meetings'
import { Plus, Video } from 'lucide-react'
import { useState } from 'react'
import { Checkbox } from '../../components/Checkbox'
import {
  askConfirm,
  btnPrimary,
  Empty,
  field,
  iconBtn,
  ListRow,
  listBox,
  SectionTitle,
} from '../../components/ui'
import type { MeetingSelection } from './MeetingsView'

const subtitleOf = (date: string, transcripts: number): string => {
  const count = transcripts === 1 ? '1 trascrizione' : `${transcripts} trascrizioni`
  return `${date || 'data non nota'} · ${transcripts === 0 ? 'nessuna trascrizione' : count}`
}

/** Elenco delle riunioni per progetto (solo i progetti con riunioni). Il form «Riunione a mano» sta sopra, a tutta larghezza. */
export function MeetingsList({
  groups,
  selection,
  onSelect,
  onAdd,
  run,
}: {
  groups: MeetingGroup[]
  selection: MeetingSelection | null
  onSelect: (s: MeetingSelection | null) => void
  onAdd: () => void
  run: (op: () => Promise<ProjectMeetings>) => Promise<ProjectMeetings | null>
}) {
  const [projectKey, setProjectKey] = useState('all')
  const [text, setText] = useState('')
  const [datePreset, setDatePreset] = useState<DatePreset>('any')
  const [exactDate, setExactDate] = useState('')
  const [pdfOnly, setPdfOnly] = useState(true)
  const range = rangeOf(datePreset, localIsoDate(new Date()), exactDate)
  const shown = applyMeetingFilters(filterMeetingGroups(groups, projectKey, text), { range, pdfOnly })

  const removeMeeting = async (key: string, id: string, title: string) => {
    const ok = await askConfirm({
      title: 'Togli la riunione',
      text: `«${title}» e le sue trascrizioni saranno eliminate dall'app. L'evento del Planner, se c'è, resta.`,
      confirmLabel: 'Togli',
      danger: true,
    })
    if (!ok) return
    const pm = await run(() => window.desktop.meetings.remove(key, id))
    if (pm && selection?.id === id) onSelect(null)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <SectionTitle>Riunioni per progetto</SectionTitle>
        <button type="button" className={`${btnPrimary} whitespace-nowrap`} onClick={onAdd}>
          <Plus size={14} aria-hidden="true" />
          Riunione a mano
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        <select
          aria-label="Filtra per progetto"
          className={`${field} max-w-xs`}
          value={projectKey}
          onChange={(event) => setProjectKey(event.target.value)}
        >
          <option value="all">Tutti i progetti</option>
          {groups.map((g) => (
            <option key={g.key} value={g.key}>
              {g.name}
            </option>
          ))}
        </select>
        <input
          type="search"
          className={`${field} max-w-xs`}
          aria-label="Cerca riunione per nome"
          placeholder="Cerca per nome o trascrizione…"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <select
          aria-label="Filtra per data"
          className={`${field} max-w-xs`}
          value={datePreset}
          onChange={(event) => setDatePreset(event.target.value as DatePreset)}
        >
          {DATE_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
        {datePreset === 'exact' && (
          <input
            type="date"
            className={`${field} max-w-xs`}
            aria-label="Data della riunione"
            value={exactDate}
            onChange={(event) => setExactDate(event.target.value)}
          />
        )}
        <label className="flex items-center gap-2 px-2 text-sm text-slate-300">
          <Checkbox checked={pdfOnly} onChange={setPdfOnly} label="Solo riunioni con trascrizione" />
          Solo con trascrizione
        </label>
      </div>
      {shown.length === 0 && <Empty>Nessuna riunione corrisponde alla ricerca.</Empty>}
      <div className="h-[54vh] space-y-4 overflow-y-auto">
        {shown.map((group) => (
          <section key={group.key} aria-label={group.name} className="space-y-2">
            <h3 className="text-xs font-medium tracking-wide text-slate-400 uppercase">{group.name}</h3>
            <ul className={listBox}>
              {group.meetings.map((m) => (
                <ListRow
                  key={`${m.key}:${m.id}`}
                  active={selection?.key === m.key && selection?.id === m.id}
                  title={m.title}
                  subtitle={subtitleOf(m.date, m.transcripts.length)}
                  onSelect={() => onSelect({ key: m.key, id: m.id })}
                  actions={
                    m.meetLink ? (
                      <button
                        type="button"
                        className={iconBtn}
                        title="Apri il meet"
                        aria-label={`Apri il meet di «${m.title}»`}
                        onClick={() => window.open(m.meetLink, '_blank')}
                      >
                        <Video size={14} />
                      </button>
                    ) : undefined
                  }
                  onDelete={
                    m.transcripts.length > 0 || m.source === 'manual'
                      ? () => removeMeeting(m.key, m.id, m.title)
                      : undefined
                  }
                  deleteLabel="Togli la riunione"
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
