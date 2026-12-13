import { diffTone } from '../../components/ui'

/** Diff unificato con righe colorate (aggiunte, tolte, intestazioni dei blocchi). */
export function PatchView({ patch }: { patch: string }) {
  return (
    <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap wrap-break-word border border-slate-800 bg-slate-950 p-3 font-mono text-xs leading-5">
      {patch.split('\n').map((line, i) => {
        const tone =
          line.startsWith('+++') || line.startsWith('---')
            ? 'text-slate-400'
            : line.startsWith('+')
              ? diffTone.add
              : line.startsWith('-')
                ? diffTone.del
                : line.startsWith('@@')
                  ? 'text-sky-300'
                  : line.startsWith('diff ')
                    ? 'font-semibold text-slate-200'
                    : 'text-slate-400'
        return (
          <div key={i} className={tone}>
            {line || ' '}
          </div>
        )
      })}
    </pre>
  )
}
