import { Plus } from 'lucide-react'
import { btnPrimary, btnSecondary } from '../../components/ui'
import type { OpenAction } from './useActionOps'

/** Riga di un'azione aperta con «Crea task» e «Scarta». `showSource` mostra riunione e PDF di provenienza. */
export function ActionItem({
  item,
  busy,
  showSource,
  onCreate,
  onDismiss,
}: {
  item: OpenAction
  busy: boolean
  showSource: boolean
  onCreate: () => void
  onDismiss: () => void
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 border-slate-800 border-b px-3 py-2 last:border-b-0">
      <div className="min-w-0 flex-1">
        <p className="text-sm">{item.action.text}</p>
        <p className="text-xs text-slate-500">
          {showSource && `${item.row.title} · ${item.transcript?.fileName ?? 'azione manuale'}`}
          {item.action.owner ? ` · ${item.action.owner}` : ''}
          {item.action.due ? ` · scadenza ${item.action.due}` : ''}
        </p>
      </div>
      <div className="flex items-center gap-1">
        <button type="button" className={btnPrimary} disabled={busy} onClick={onCreate}>
          <Plus size={14} /> Crea task
        </button>
        <button type="button" className={btnSecondary} disabled={busy} onClick={onDismiss}>
          Scarta
        </button>
      </div>
    </li>
  )
}
