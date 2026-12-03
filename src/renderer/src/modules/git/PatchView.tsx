/** Diff unificato con righe colorate (aggiunte, tolte, intestazioni dei blocchi). */
export function PatchView({ patch }: { patch: string }) {
  return (
    <pre className="max-h-[60vh] overflow-auto border border-slate-800 bg-slate-950 p-3 font-mono text-xs leading-5">
      {patch.split('\n').map((line, i) => {
        const tone =
          line.startsWith('+++') || line.startsWith('---')
            ? 'text-slate-400'
            : line.startsWith('+')
              ? 'bg-emerald-500/10 text-emerald-300'
              : line.startsWith('-')
                ? 'bg-red-500/10 text-red-300'
                : line.startsWith('@@')
                  ? 'text-sky-300'
                  : line.startsWith('diff ')
                    ? 'font-semibold text-slate-200'
                    : 'text-slate-400'
        // biome-ignore lint/suspicious/noArrayIndexKey: righe di un diff, ordine fisso
        return (
          <div key={i} className={tone}>
            {line || ' '}
          </div>
        )
      })}
    </pre>
  )
}
