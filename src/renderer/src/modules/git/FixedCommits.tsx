import type { CommitSplit } from '@shared/git-commit-prompt'
import { ListChecks, X } from 'lucide-react'
import { btnPrimary, iconBtn } from '../../components/ui'

/** Commit proposti per tipo di file, senza AI: messaggi fissi, si crea tutto con un clic (con conferma). */
export function FixedCommitsInfo({
  groups,
  left,
  busy,
  onCommitAll,
  onDismiss,
}: {
  groups: CommitSplit[]
  /** File in stage che non rientrano in nessun commit proposto (codice, `.env`). */
  left: string[]
  busy: boolean
  onCommitAll: (groups: CommitSplit[]) => void
  onDismiss: () => void
}) {
  return (
    <section
      className="space-y-2 border border-slate-700 bg-slate-900/40 p-3 text-sm"
      aria-label="Commit proposti"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="flex items-center gap-2 text-slate-300 text-xs">
          <ListChecks size={13} aria-hidden="true" /> {groups.length} commit proposti in base al tipo dei file
          (senza AI): i messaggi sono fissi.
        </p>
        <button type="button" className={iconBtn} aria-label="Togli i commit proposti" onClick={onDismiss}>
          <X size={14} aria-hidden="true" />
        </button>
      </div>
      <ol className="space-y-1.5">
        {groups.map((g) => (
          <li key={g.message} className="space-y-1 border border-slate-800 p-2 text-xs">
            <p className="font-mono text-slate-200">{g.message}</p>
            <p className="truncate font-mono text-slate-500" title={g.files.join(', ')}>
              {g.files.join(', ')}
            </p>
            {g.reason && <p className="text-slate-400">{g.reason}</p>}
          </li>
        ))}
      </ol>
      {left.length > 0 && (
        <p className="text-amber-200 text-xs">
          Restano in stage senza commit proposto (codice o segreti): {left.join(', ')}
        </p>
      )}
      <div className="flex justify-end">
        <button type="button" className={btnPrimary} disabled={busy} onClick={() => onCommitAll(groups)}>
          Crea tutti i {groups.length} commit
        </button>
      </div>
    </section>
  )
}
