import { SLIDE_GUIDE_STEPS } from '@shared/slide-guide'
import { BookOpen } from 'lucide-react'

/** Come realizzare una presentazione: stessa guida che l'AI riceve quando crea o modifica un file. */
export function PresentationGuide() {
  return (
    <details className="border border-slate-800 bg-panel">
      <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 font-medium text-slate-200 text-sm">
        <BookOpen size={15} /> Come creare una presentazione
      </summary>
      <ol className="max-h-[45vh] space-y-4 overflow-y-auto border-slate-800 border-t px-4 py-4">
        {SLIDE_GUIDE_STEPS.map((step, i) => (
          <li key={step.title} className="flex gap-3">
            <span className="shrink-0 text-slate-500 text-sm tabular-nums">{i + 1}.</span>
            <div className="min-w-0 space-y-2">
              <p className="font-medium text-slate-100 text-sm">{step.title}</p>
              <p className="text-slate-400 text-sm leading-relaxed">{step.text}</p>
              {step.example && (
                <pre className="overflow-x-auto border border-slate-800 bg-canvas p-3 font-mono text-slate-200 text-xs">
                  {step.example}
                </pre>
              )}
            </div>
          </li>
        ))}
      </ol>
    </details>
  )
}
