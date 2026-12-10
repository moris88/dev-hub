import { blockedReason, MAX_REQUIREMENT_CHARS, requirementFields } from '@shared/planning/machine'
import type { PlanningSession, Requirements } from '@shared/planning/types'
import { ArrowRight } from 'lucide-react'
import { btnPrimary, field, useToast } from '../../components/ui'
import { useAutosave } from '../../lib/useAutosave'
import { cleanError } from '../git/HistoryTab'
import { RequirementsAttachments } from './RequirementsAttachments'
import { RequirementsCheck } from './RequirementsCheck'

/** Raccolta dei requisiti, salvata mentre si scrive. */
export function RequirementsStep({
  folder,
  aiBlocked,
  session,
  busy,
  onSave,
  onDraft,
  onContinue,
  keep,
}: {
  folder: string
  aiBlocked: boolean
  session: PlanningSession
  busy: boolean
  onSave: (requirements: Requirements) => Promise<unknown>
  /** L'ultima versione scritta, per salvarla prima di uscire. */
  onDraft: (requirements: Requirements) => void
  onContinue: (requirements: Requirements) => void
  /** Aggiorna la sessione (allegati e RECAP.md). */
  keep: (session: PlanningSession) => void
}) {
  const toast = useToast()
  const { local, update } = useAutosave(
    { id: session.id, ...session.requirements },
    ({ functional, nonFunctional, extra }) => onSave({ functional, nonFunctional, extra }),
    (e) => toast('error', cleanError(e)),
  )
  const requirements: Requirements = {
    functional: local.functional,
    nonFunctional: local.nonFunctional,
    extra: local.extra,
  }
  const reason = blockedReason({ ...session, requirements })

  return (
    <form
      className="max-w-3xl space-y-5"
      onSubmit={(e) => {
        e.preventDefault()
        if (!reason) onContinue(requirements)
      }}
    >
      {requirementFields(session.scenario).map((f) => (
        <div key={f.key} className="space-y-1">
          <label htmlFor={`planning-${f.key}`} className="block font-medium text-slate-200 text-sm">
            {f.label}
            {f.required && <span className="text-slate-500"> (obbligatorio)</span>}
          </label>
          <p id={`planning-${f.key}-help`} className="text-slate-500 text-xs">
            {f.help}
          </p>
          <textarea
            id={`planning-${f.key}`}
            aria-describedby={`planning-${f.key}-help`}
            className={`${field} resize-y ${f.key === 'functional' ? 'min-h-40' : 'min-h-24'}`}
            maxLength={MAX_REQUIREMENT_CHARS}
            value={local[f.key]}
            onChange={(e) => {
              update({ [f.key]: e.target.value })
              onDraft({ ...requirements, [f.key]: e.target.value })
            }}
          />
        </div>
      ))}
      <RequirementsAttachments
        folder={folder}
        session={session}
        keep={keep}
        disabled={busy}
        aiBlocked={aiBlocked}
      />
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className={btnPrimary} disabled={busy || !!reason}>
          Continua <ArrowRight size={14} />
        </button>
        {reason && <p className="text-slate-500 text-sm">{reason}</p>}
      </div>
      <RequirementsCheck
        folder={folder}
        id={session.id}
        disabled={busy || aiBlocked || !requirements.functional.trim()}
        before={() => onSave(requirements)}
      />
    </form>
  )
}
