import { ANALYSIS_STEPS, type AnalysisAnswers, openQuestions, stepProgress } from '@shared/client-analysis'
import { Check, ClipboardCheck } from 'lucide-react'

/** Elenco verticale dei passi con numero, stato e avanzamento delle risposte. */
export function AnalysisStepper({
  step,
  steps,
  answers,
  onSelect,
}: {
  step: number
  /** Indici dei passi da mostrare (l'ultimo è il riepilogo). */
  steps: number[]
  answers: AnalysisAnswers
  onSelect: (i: number) => void
}) {
  const progress = ANALYSIS_STEPS.map((s) => stepProgress(s, answers))
  const answered = progress.reduce((n, p) => n + p.answered, 0)
  const total = progress.reduce((n, p) => n + p.total, 0)
  const percent = total ? Math.round((answered / total) * 100) : 0
  const open = openQuestions(answers).length
  const items = steps.map((i) => ({
    index: i,
    title: ANALYSIS_STEPS[i]?.title ?? 'Riepilogo',
    ...(progress[i] ?? { answered: 0, total: 0 }),
  }))

  return (
    <nav aria-label="Passi del questionario" className="space-y-4">
      <div className="space-y-1.5">
        <div className="flex justify-between text-slate-400 text-xs">
          <span>Completamento</span>
          <span className="tabular-nums">{percent}%</span>
        </div>
        <div className="h-1.5 bg-slate-800">
          <div
            className="h-full bg-emerald-400 transition-all duration-300"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
      <ol className="relative">
        {items.map((it, i) => {
          const active = it.index === step
          const summary = it.index === ANALYSIS_STEPS.length
          const done = !summary && it.total > 0 && it.answered === it.total
          const skipped = !summary && it.total === 0
          const last = i === items.length - 1
          return (
            <li key={it.title} className="relative pb-1">
              {!last && (
                <span
                  aria-hidden
                  className={`absolute top-9 left-[1.15rem] h-[calc(100%-1.75rem)] w-px ${done ? 'bg-emerald-400/60' : 'bg-slate-800'}`}
                />
              )}
              <button
                type="button"
                aria-current={active ? 'step' : undefined}
                onClick={() => onSelect(it.index)}
                className={`flex w-full items-center gap-3 px-1.5 py-1.5 text-left transition-colors ${
                  active ? 'bg-emerald-400/10' : 'hover:bg-slate-800/60'
                }`}
              >
                <span
                  className={`grid size-7 shrink-0 place-items-center rounded-full border font-semibold text-xs transition-colors ${
                    done
                      ? 'border-emerald-400 bg-emerald-400 text-on-accent'
                      : active
                        ? 'border-emerald-400 text-emerald-300'
                        : 'border-slate-700 text-slate-400'
                  }`}
                >
                  {done ? <Check size={14} /> : summary ? <ClipboardCheck size={14} /> : i + 1}
                </span>
                <span className="min-w-0">
                  <span
                    className={`block truncate text-sm ${active ? 'font-medium text-white' : 'text-slate-300'}`}
                  >
                    {it.title}
                  </span>
                  <span className="block text-slate-500 text-xs">
                    {summary
                      ? open
                        ? `${open} da chiarire`
                        : 'Tutto chiaro'
                      : skipped
                        ? 'Non serve'
                        : `${it.answered}/${it.total} risposte`}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
