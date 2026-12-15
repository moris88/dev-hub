import type { MeetingGroup } from '@shared/meeting-groups'
import type { ProjectMeetings } from '@shared/meetings'
import { CalendarDays } from 'lucide-react'
import { useState } from 'react'
import { Empty, Modal } from '../../components/ui'
import { ManualMeetingForm } from './ManualMeetingForm'
import { MeetingsList } from './MeetingsList'
import type { MeetingSelection } from './MeetingsView'
import { ProjectWorkspace } from './ProjectWorkspace'

export function MeetingsTab({
  groups,
  stored,
  selection,
  onSelect,
  run,
}: {
  groups: MeetingGroup[]
  stored: ProjectMeetings[]
  selection: MeetingSelection | null
  onSelect: (s: MeetingSelection | null) => void
  run: (op: () => Promise<ProjectMeetings>) => Promise<ProjectMeetings | null>
}) {
  const [readingId, setReadingId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const group = groups.find((g) => g.key === selection?.key)
  const row = group?.meetings.find((m) => m.id === selection?.id) ?? null
  const saved = stored.find((s) => s.id === group?.key)

  return (
    <div className="space-y-6">
      {adding && (
        <Modal title="Nuova riunione a mano" wide onClose={() => setAdding(false)}>
          <ManualMeetingForm
            run={run}
            onCreated={(key, id) => {
              setAdding(false)
              onSelect({ key, id })
            }}
            onCancel={() => setAdding(false)}
          />
        </Modal>
      )}
      <div className="grid items-start gap-6 md:grid-cols-[18rem_minmax(0,1fr)]">
        <MeetingsList
          groups={groups}
          selection={selection}
          onSelect={onSelect}
          onAdd={() => setAdding(true)}
          run={run}
        />
        {group ? (
          <ProjectWorkspace
            key={group.key}
            group={group}
            selectedRow={row}
            aliases={saved?.aliases ?? []}
            warnings={saved?.warnings ?? []}
            run={run}
            readingId={readingId}
            onRead={setReadingId}
          />
        ) : (
          <Empty>
            <span className="inline-flex items-center gap-2">
              <CalendarDays size={16} /> Seleziona una riunione: qui trovi tutte le trascrizioni del suo
              progetto.
            </span>
          </Empty>
        )}
      </div>
    </div>
  )
}
