import { filterMeetingGroups, type MeetingGroup } from '@shared/meeting-groups'
import type { ProjectMeetings } from '@shared/meetings'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { askConfirm, btnPrimary, Empty, field, ListRow, listBox, SectionTitle } from '../../components/ui'
import type { MeetingSelection } from './MeetingsView'

const subtitleOf = (date: string, transcripts: number): string => {
  const pdf = transcripts === 1 ? '1 PDF' : `${transcripts} PDF`
  return `${date || 'data non nota'} · ${transcripts === 0 ? 'nessun PDF' : pdf}`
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
  const shown = filterMeetingGroups(groups, projectKey, text)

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
          placeholder="Cerca per nome o PDF…"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </div>
      {shown.length === 0 && <Empty>Nessuna riunione corrisponde alla ricerca.</Empty>}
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
  )
}
