import { Undo2 } from 'lucide-react'
import { diffTone, iconBtn } from '../../components/ui'

/**
 * Diff unificato con righe colorate (aggiunte, tolte, intestazioni dei blocchi).
 * Con `onDiscardHunk` ogni blocco ha un pulsante per ripristinarlo: l'indice è la posizione del blocco nel diff.
 */
export function PatchView({
  patch,
  onDiscardHunk,
}: {
  patch: string
  onDiscardHunk?: (index: number) => void
}) {
  let hunk = -1
  return (
    <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap wrap-break-word border border-slate-800 bg-slate-950 p-3 font-mono text-xs leading-5">
      {patch.split('\n').map((line, i) => {
        const isHunk = line.startsWith('@@')
        if (isHunk) hunk += 1
        const index = hunk
        const tone =
          line.startsWith('+++') || line.startsWith('---')
            ? 'text-slate-400'
            : line.startsWith('+')
              ? diffTone.add
              : line.startsWith('-')
                ? diffTone.del
                : isHunk
                  ? 'text-sky-300'
                  : line.startsWith('diff ')
                    ? 'font-semibold text-slate-200'
                    : 'text-slate-400'
        return (
          <div key={i} className={tone}>
            {isHunk && onDiscardHunk ? (
              <span className="flex items-center justify-between gap-3">
                {line}
                <button
                  type="button"
                  className={iconBtn}
                  title="Ripristina questo blocco"
                  aria-label="Ripristina questo blocco"
                  onClick={() => onDiscardHunk(index)}
                >
                  <Undo2 size={14} />
                </button>
              </span>
            ) : (
              line || ' '
            )}
          </div>
        )
      })}
    </pre>
  )
}
