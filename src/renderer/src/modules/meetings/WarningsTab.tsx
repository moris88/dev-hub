import type { MeetingGroup } from '@shared/meeting-groups'
import type { MeetingWarning, ProjectMeetings } from '@shared/meetings'
import { TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { Checkbox } from '../../components/Checkbox'
import { btnSecondary, Empty, field, SectionTitle } from '../../components/ui'

type Run = (op: () => Promise<ProjectMeetings>) => Promise<ProjectMeetings | null>

/** Avvisi sulle incongruenze tra riunioni. Filtro per progetto; «Visto» e commento per ciascuno. */
export function WarningsTab({
  groups,
  stored,
  run,
}: {
  groups: MeetingGroup[]
  stored: ProjectMeetings[]
  run: Run
}) {
  const [projectKey, setProjectKey] = useState('')
  const nameOf = (key: string): string => groups.find((g) => g.key === key)?.name ?? 'Progetto eliminato'
  const sections = stored.filter((s) => s.warnings.length > 0 && (!projectKey || s.id === projectKey))
  const count = sections.reduce((n, s) => n + s.warnings.length, 0)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionTitle>Avvisi ({count})</SectionTitle>
        <label className="block font-medium text-slate-400 text-xs">
          Progetto
          <select
            className={`${field} mt-1.5`}
            value={projectKey}
            onChange={(e) => setProjectKey(e.target.value)}
          >
            <option value="">Tutti i progetti</option>
            {groups.map((g) => (
              <option key={g.key} value={g.key}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {count === 0 ? (
        <Empty>
          <span className="inline-flex items-center gap-2">
            <TriangleAlert size={16} /> Nessun avviso: si creano dal lettore di una trascrizione oppure
            compaiono quando una nuova trascrizione contraddice le precedenti.
          </span>
        </Empty>
      ) : (
        sections.map((s) => (
          <section key={s.id} aria-label={nameOf(s.id)} className="space-y-2">
            <h3 className="text-xs font-medium tracking-wide text-slate-400 uppercase">{nameOf(s.id)}</h3>
            <ul className="space-y-2">
              {s.warnings.map((w) => (
                <WarningItem key={w.id} projectKey={s.id} warning={w} run={run} />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  )
}

function WarningItem({
  projectKey,
  warning,
  run,
}: {
  projectKey: string
  warning: MeetingWarning
  run: Run
}) {
  const [comment, setComment] = useState(warning.comment)

  const setVisto = (resolved: boolean) =>
    run(() =>
      window.desktop.meetings.resolveWarning(projectKey, warning.id, {
        resolved,
        comment,
      }),
    )

  const discard = () => run(() => window.desktop.meetings.removeWarning(projectKey, warning.id))

  const saveComment = () => {
    if (comment !== warning.comment)
      void run(() =>
        window.desktop.meetings.resolveWarning(projectKey, warning.id, {
          resolved: warning.resolved,
          comment,
        }),
      )
  }

  return (
    <li className="space-y-2 border border-slate-800 bg-slate-900 p-3">
      <div className="flex items-start gap-3">
        <label className="mt-0.5 flex shrink-0 items-center gap-2 text-xs text-slate-400">
          <Checkbox checked={warning.resolved} onChange={(v) => void setVisto(v)} label="Visto" />
          Visto
        </label>
        <div className="min-w-0 flex-1">
          <p
            className={`whitespace-pre-wrap text-sm ${warning.resolved ? 'text-slate-500 line-through' : ''}`}
          >
            {warning.text}
          </p>
          <p className="text-xs text-slate-500">{new Date(warning.createdAt).toLocaleDateString('it-IT')}</p>
        </div>
        <button type="button" className={btnSecondary} onClick={() => void discard()}>
          Scarta
        </button>
      </div>
      <label className="block text-xs text-slate-400">
        Commento
        <input
          className={`${field} mt-1`}
          value={comment}
          placeholder="Es. confermato con il cliente, decisione presa…"
          onChange={(e) => setComment(e.target.value)}
          onBlur={saveComment}
        />
      </label>
    </li>
  )
}
