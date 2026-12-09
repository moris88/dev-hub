import type { ProjectPriority } from '@shared/planner/scheduler'
import { chip } from '../../components/ui'

/** Pulsanti «→ P1/P2/P3»: spostano una card senza trascinarla (anche da tastiera). */
export function MoveButtons({
  targets,
  label,
  onPick,
}: {
  targets: readonly ProjectPriority[]
  label: string
  onPick: (to: ProjectPriority) => void
}) {
  if (!targets.length) return null
  return (
    <div className="mt-1.5 flex gap-1">
      {targets.map((to) => (
        <button
          key={to}
          type="button"
          className={chip(false, true)}
          aria-label={`Sposta ${label} in ${to}`}
          onClick={() => onPick(to)}
        >
          → {to}
        </button>
      ))}
    </div>
  )
}
