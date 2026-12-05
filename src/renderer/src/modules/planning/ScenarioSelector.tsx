import { SCENARIOS } from '@shared/planning/machine'
import type { Scenario } from '@shared/planning/types'
import { Bug, FilePlus2, PencilRuler } from 'lucide-react'

const ICON: Record<Scenario, typeof Bug> = { create: FilePlus2, modify: PencilRuler, bugfix: Bug }

/** Le tre categorie di lavoro, a card. */
export function ScenarioSelector({
  disabled,
  onSelect,
}: {
  disabled: boolean
  onSelect: (scenario: Scenario) => void
}) {
  return (
    <ul aria-label="Scenari" className="grid gap-3 md:grid-cols-3">
      {SCENARIOS.map((s) => {
        const Icon = ICON[s.id]
        return (
          <li key={s.id}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onSelect(s.id)}
              className="flex h-full w-full flex-col items-start gap-3 border border-slate-800 bg-panel p-5 text-left hover:border-emerald-400 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-slate-800"
            >
              <span className="border border-emerald-400/40 p-2 text-emerald-300">
                <Icon size={22} />
              </span>
              <span className="font-semibold text-slate-100">{s.title}</span>
              <span className="text-slate-400 text-sm">{s.description}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
