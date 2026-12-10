import { STATUS_LABELS } from '@shared/planning/summary'
import type { PlanningStatus } from '@shared/planning/types'
import { Badge } from '../../components/ui'

const DOT: Record<PlanningStatus, string> = {
  planning: 'bg-sky-400',
  running: 'bg-emerald-400',
  waiting: 'bg-amber-400',
  done: 'bg-emerald-600',
  paused: 'bg-slate-400',
  archived: 'bg-slate-600',
}

export function StatusBadge({ status }: { status: PlanningStatus }) {
  return (
    <Badge>
      <span aria-hidden="true" className={`size-1.5 rounded-full ${DOT[status]}`} />
      {STATUS_LABELS[status]}
    </Badge>
  )
}
