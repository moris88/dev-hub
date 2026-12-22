import { scenarioTitle, stepLabel } from '@shared/planning/machine'
import { planningStatus } from '@shared/planning/summary'
import type { DocName, PlanningSession, TaskStatus } from '@shared/planning/types'
import { ClipboardList, ListChecks } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Modal, Tabs } from '../../components/ui'
import { cleanError } from '../git/HistoryTab'
import { MarkdownView } from './MarkdownView'
import { StatusBadge } from './StatusBadge'

const STATUS: Record<TaskStatus, string> = {
  todo: 'da fare',
  running: 'in corso',
  done: 'fatto',
  manual: 'manuale',
}

export type Section = 'requirements' | 'tasks' | 'RECAP' | DocName

/** Un planning in sola lettura (in archivio o in corso, con `file` vuoto): requisiti, task e documenti. */
export function ArchivedPlanning({
  folder,
  id,
  file,
  initial = 'requirements',
  onClose,
}: {
  folder: string
  /** Sessione del planning (serve per quello in corso, con `file` vuoto). */
  id: string
  file: string
  initial?: Section
  onClose: () => void
}) {
  const [session, setSession] = useState<PlanningSession | null>(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<Section>(initial)

  useEffect(() => {
    const load = file
      ? window.desktop.planning.archived(folder, file)
      : window.desktop.planning.inspect(folder).then((info) => {
          const found = info.sessions.find((s) => s.id === id)
          if (!found) throw new Error('Questo planning non c’è più nella cartella.')
          return found
        })
    load.then(setSession, (e) => setError(cleanError(e)))
  }, [folder, id, file])

  const docs = session
    ? (Object.keys(session.drafts) as DocName[]).filter((d) => session.drafts[d]?.trim())
    : []
  const r = session?.requirements

  return (
    <Modal title="Planning (sola lettura)" onClose={onClose} wide>
      {error && (
        <p role="alert" className="text-amber-300 text-sm">
          {error}
        </p>
      )}
      {session && r && (
        <div className="space-y-3">
          <p className="flex flex-wrap items-center gap-2 text-slate-400 text-xs">
            <StatusBadge status={planningStatus(session, !!file)} />
            {scenarioTitle(session.scenario)} · fermo al passo «{stepLabel(session.step, session.scenario)}» ·
            aggiornato il {new Date(session.updatedAt).toLocaleString('it-IT')} · {folder}
          </p>
          <Tabs
            inline
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'requirements', icon: ClipboardList, label: 'Requisiti' },
              { id: 'tasks', icon: ListChecks, label: `Task (${session.tasks.length})` },
              ...(session.recap.trim() ? [{ id: 'RECAP' as const, label: 'RECAP.md' }] : []),
              ...docs.map((d) => ({ id: d, label: `${d}.md` })),
            ]}
          />
          {tab === 'requirements' && (
            <div className="space-y-3 text-sm">
              {(
                [
                  ['Funzionali', r.functional],
                  ['Non funzionali', r.nonFunctional],
                  ['Altro', r.extra],
                ] as const
              ).map(
                ([label, text]) =>
                  text.trim() && (
                    <div key={label}>
                      <h3 className="font-medium text-slate-300">{label}</h3>
                      <p className="whitespace-pre-wrap text-slate-400">{text}</p>
                    </div>
                  ),
              )}
            </div>
          )}
          {tab === 'tasks' &&
            (session.tasks.length ? (
              <ul className="space-y-2 text-sm">
                {session.tasks.map((t) => (
                  <li key={t.id} className="border border-slate-800 p-2">
                    <p className="text-slate-200">
                      {t.title} <span className="text-slate-500 text-xs">({STATUS[t.status]})</span>
                    </p>
                    {t.result && <p className="whitespace-pre-wrap text-slate-400 text-xs">{t.result}</p>}
                    {t.files.length > 0 && (
                      <p className="font-mono text-slate-500 text-xs">{t.files.join(', ')}</p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-slate-500 text-sm">Nessun task.</p>
            ))}
          {tab === 'RECAP' && <MarkdownView text={session.recap} />}
          {tab !== 'requirements' && tab !== 'tasks' && tab !== 'RECAP' && (
            <MarkdownView text={session.drafts[tab] ?? ''} />
          )}
        </div>
      )}
    </Modal>
  )
}
