import { scenarioTitle, stepLabel, stepsFor } from '@shared/planning/machine'
import type { PlanningSession, StepId } from '@shared/planning/types'
import { Check, LogOut, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { Badge, btnDanger, btnSecondary } from '../../components/ui'

const TONE = {
  current: 'border-emerald-400 bg-emerald-950/30 text-emerald-200',
  done: 'border-slate-700 text-slate-300 hover:border-emerald-400',
  next: 'border-slate-800 text-slate-600',
}

/** Intestazione con i passi dello scenario, sempre visibile, e il contenuto del passo corrente. */
export function StepWizard({
  folder,
  session,
  busy,
  stopDisabled,
  onBack,
  onStop,
  onDiscard,
  children,
}: {
  folder: string
  session: PlanningSession
  busy: boolean
  /** Si può fermare anche durante una scrittura dell'AI. */
  stopDisabled: boolean
  onBack: (step: StepId) => void
  onStop: () => void
  /** «Scarta»: cancella nella repo i file creati dal planning (con conferma). */
  onDiscard: () => void
  children: ReactNode
}) {
  const steps = stepsFor(session.scenario)
  const current = steps.indexOf(session.step)
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="space-y-3 border-slate-800 border-b px-6 py-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-semibold text-slate-100 text-xl">Planning</h1>
          <Badge>{scenarioTitle(session.scenario)}</Badge>
          <span className="min-w-0 flex-1 truncate font-mono text-slate-500 text-xs" title={folder}>
            {folder}
          </span>
          <button type="button" className={btnSecondary} disabled={stopDisabled} onClick={onStop}>
            <LogOut size={14} /> Stoppa / Salva e esci
          </button>
          <button type="button" className={btnDanger} disabled={busy} onClick={onDiscard}>
            <Trash2 size={14} /> Scarta
          </button>
        </div>
        <nav aria-label="Passi del planning">
          <ol className="flex flex-wrap gap-2">
            {steps.map((step, i) => {
              const state = i === current ? 'current' : i < current ? 'done' : 'next'
              return (
                <li key={step}>
                  <button
                    type="button"
                    aria-current={state === 'current' ? 'step' : undefined}
                    disabled={state !== 'done' || busy}
                    onClick={() => onBack(step)}
                    className={`flex items-center gap-2 border px-3 py-1.5 text-sm ${TONE[state]}`}
                  >
                    <span className="flex size-5 items-center justify-center rounded-full border border-current text-xs">
                      {state === 'done' ? <Check size={12} /> : i + 1}
                    </span>
                    {stepLabel(step, session.scenario)}
                  </button>
                </li>
              )
            })}
          </ol>
        </nav>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
    </div>
  )
}
