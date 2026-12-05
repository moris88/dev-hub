import { Loader2, Square } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { btnSecondary } from '../../components/ui'
import type { PlanningRun } from './runStore'

const SKELETON = ['w-1/3', 'w-5/6', 'w-2/3', 'w-3/4', 'w-1/2']

/** La scrittura in diretta: riga per riga man mano che arriva, oppure uno scheletro mentre si prepara. */
export function WritingPane({ run, onCancel }: { run: PlanningRun; onCancel: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const lines = run.text ? run.text.split('\n') : []
  const file = run.kind === 'survey' ? '' : `${run.kind}.md`
  useEffect(() => {
    if (run.text && box.current) box.current.scrollTop = box.current.scrollHeight
  }, [run.text])
  return (
    <section aria-label="Scrittura in corso" className="max-w-4xl space-y-3">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <Loader2 size={16} className="animate-spin text-emerald-300" />
        <p role="status" className="text-slate-200">
          {run.status}
        </p>
        {file && lines.length > 0 && (
          <span className="font-mono text-slate-500 text-xs">
            {file} · {lines.length} righe
          </span>
        )}
        <button type="button" className={`${btnSecondary} ml-auto`} onClick={onCancel}>
          <Square size={13} /> Interrompi
        </button>
      </div>
      <div ref={box} className="h-96 overflow-auto border border-slate-800 bg-slate-950 p-3">
        {lines.length === 0 ? (
          <div aria-hidden className="space-y-3">
            {SKELETON.map((w) => (
              <div key={w} className={`h-3 animate-pulse bg-slate-800 ${w}`} />
            ))}
          </div>
        ) : (
          <pre className="font-mono text-slate-300 text-xs leading-5">
            {lines.map((line, i) => (
              <div key={i} className="flex gap-3">
                <span className="w-8 shrink-0 select-none text-right text-slate-600">{i + 1}</span>
                <span className="whitespace-pre-wrap">
                  {line}
                  {i === lines.length - 1 && <span className="animate-pulse text-emerald-300">▌</span>}
                </span>
              </div>
            ))}
          </pre>
        )}
      </div>
    </section>
  )
}
