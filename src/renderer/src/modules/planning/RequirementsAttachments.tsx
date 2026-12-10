import type { PlanningSession } from '@shared/planning/types'
import { FileText, Paperclip, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { btnSecondary, ListRow, listBox, useToast } from '../../components/ui'
import { cleanError } from '../git/HistoryTab'

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x))

/**
 * PDF allegati ai requisiti. Al «Continua» l'AI li legge una volta e scrive RECAP.md; dopo si usa solo
 * RECAP.md, a meno di chiedere «Rielabora allegati».
 */
export function RequirementsAttachments({
  folder,
  session,
  keep,
  disabled,
  aiBlocked,
}: {
  folder: string
  session: PlanningSession
  keep: (session: PlanningSession) => void
  disabled: boolean
  aiBlocked: boolean
}) {
  const toast = useToast()
  const [busy, setBusy] = useState('')
  const api = window.desktop.planning
  const run = async (label: string, task: () => Promise<PlanningSession | null>) => {
    setBusy(label)
    try {
      const next = await task()
      if (next) keep(next)
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy('')
    }
  }

  if (!session.dir)
    return (
      <p className="text-slate-500 text-xs">
        Gli allegati ci sono solo nei planning nuovi (con la loro cartella).
      </p>
    )
  const stale = !!session.recap && !sameList(session.recapOf, session.attachments)
  return (
    <section aria-label="Allegati" className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-slate-200 text-sm">Allegati (PDF)</span>
        <button
          type="button"
          className={btnSecondary}
          disabled={disabled || !!busy}
          onClick={() => void run('attach', () => api.attach(folder, session.id))}
        >
          <Paperclip size={14} /> Allega PDF…
        </button>
        {session.attachments.length > 0 && (
          <button
            type="button"
            className={btnSecondary}
            disabled={disabled || !!busy || aiBlocked}
            onClick={() => void run('recap', () => api.recap(folder, session.id))}
          >
            <RefreshCw size={14} />{' '}
            {busy === 'recap'
              ? 'Leggo gli allegati…'
              : session.recap
                ? 'Rielabora allegati'
                : 'Crea RECAP.md'}
          </button>
        )}
      </div>
      <p className="text-slate-500 text-xs">
        Copiati in {session.dir}/allegati. Al «Continua» l’AI li legge una volta e scrive RECAP.md con le
        informazioni utili; i passi successivi usano solo RECAP.md. Solo testo: le scansioni senza testo non
        si leggono.
      </p>
      {session.attachments.length > 0 && (
        <ul className={listBox}>
          {session.attachments.map((name) => (
            <ListRow
              key={name}
              leading={<FileText size={14} className="text-slate-500" />}
              title={name}
              deleteLabel="Togli l’allegato"
              deleteDisabled={disabled || !!busy}
              onDelete={() => void run('detach', () => api.detach(folder, session.id, name))}
            />
          ))}
        </ul>
      )}
      {session.recap && (
        <p className={stale ? 'text-amber-300 text-xs' : 'text-emerald-300 text-xs'}>
          {stale
            ? 'Gli allegati sono cambiati dopo RECAP.md: premi «Rielabora allegati» se vuoi aggiornarlo.'
            : 'RECAP.md è pronto: gli allegati non verranno riletti.'}
        </p>
      )}
    </section>
  )
}
