import { ListChecks, TriangleAlert, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { PageHeader, Tabs } from '../../components/ui'
import { subscribeMeetingRequest, takeMeetingRequest } from '../../lib/meeting-selection'
import { ActionsTab } from './ActionsTab'
import { MeetingsTab } from './MeetingsTab'
import { useMeetings } from './useMeetings'
import { WarningsTab } from './WarningsTab'

type MeetingsSection = 'meetings' | 'actions' | 'warnings'

/** Riunione selezionata nella scheda Riunioni. */
export interface MeetingSelection {
  key: string
  id: string
}

export function MeetingsView() {
  const { loaded, stored, groups, run } = useMeetings()
  const [section, setSection] = useState<MeetingsSection>('meetings')
  // Se l'indicatore della barra chiede una riunione, si apre quella (anche se la sezione era già aperta).
  const [selection, setSelection] = useState<MeetingSelection | null>(() => takeMeetingRequest())
  useEffect(
    () =>
      subscribeMeetingRequest((request) => {
        takeMeetingRequest()
        setSection('meetings')
        setSelection(request)
      }),
    [],
  )

  // Gruppi senza riunioni non si elencano: le riunioni arrivano dal Planner o si aggiungono a mano.
  const withMeetings = groups.filter((g) => g.meetings.length > 0)

  const openWarnings = stored.reduce((n, p) => n + p.warnings.filter((w) => !w.resolved).length, 0)

  if (!loaded) return <div className="p-6 text-slate-400">Caricamento riunioni…</div>

  return (
    <div className="flex h-full min-h-0 flex-col px-6 py-5">
      <PageHeader
        title="Riunioni"
        text="Trascrizioni PDF per progetto: riassunti, azioni da trasformare in task e avvisi sulle incongruenze."
      />
      <Tabs<MeetingsSection>
        inline
        label="Sezioni riunioni"
        value={section}
        onChange={setSection}
        tabs={[
          { id: 'meetings', icon: Users, label: 'Riunioni' },
          { id: 'actions', icon: ListChecks, label: 'Azioni' },
          {
            id: 'warnings',
            icon: TriangleAlert,
            label: 'Avvisi',
            badge: openWarnings,
            badgeLabel: `${openWarnings} avvisi aperti`,
          },
        ]}
      />
      <div className="min-h-0 flex-1 overflow-y-auto pt-4">
        {section === 'meetings' && (
          <MeetingsTab
            groups={withMeetings}
            stored={stored}
            selection={selection}
            onSelect={setSelection}
            run={run}
          />
        )}
        {section === 'actions' && <ActionsTab groups={withMeetings} run={run} />}
        {section === 'warnings' && <WarningsTab groups={groups} stored={stored} run={run} />}
      </div>
    </div>
  )
}
