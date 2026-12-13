import type { CheckResult, Problem } from '@shared/ide-problems'
import { ChevronDown, ChevronRight, CircleAlert, Loader2, ShieldCheck, TriangleAlert } from 'lucide-react'
import { iconBtn } from '../../components/ui'
import { usePersistedFlag } from '../../lib/usePersistedFlag'

/** Pannello «Problemi» sotto l'editor: elenco cliccabile di errori e avvisi dell'ultimo controllo. */
export function ProblemsPanel({
  result,
  busy,
  onCheck,
  onJump,
}: {
  result: CheckResult | null
  busy: boolean
  onCheck: () => void
  onJump: (p: Problem) => void
}) {
  const [open, setOpen] = usePersistedFlag('devhub.ide.panel.problems', true)
  const errors = result?.problems.filter((p) => p.severity === 'error').length ?? 0
  const warnings = (result?.problems.length ?? 0) - errors
  return (
    <div className="shrink-0 border-slate-800 border-t">
      <div className="flex items-center gap-2 px-3 py-1 text-xs">
        <button
          type="button"
          className="flex flex-1 items-center gap-1 text-left text-slate-400 hover:text-white"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          <span className="font-medium uppercase">Problemi</span>
          {result && (
            <span className="ml-2 flex items-center gap-3 tabular-nums">
              <span className="flex items-center gap-1 text-red-400">
                <CircleAlert size={12} /> {errors}
              </span>
              <span className="flex items-center gap-1 text-amber-400">
                <TriangleAlert size={12} /> {warnings}
              </span>
              <span className="text-slate-500">{result.ran.join(', ') || 'nessuno strumento'}</span>
            </span>
          )}
        </button>
        <button
          type="button"
          className={iconBtn}
          title="Controlla il progetto (TypeScript) e il file (Biome, ESLint, Prettier)"
          aria-label="Controlla"
          disabled={busy}
          onClick={onCheck}
        >
          {busy ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
        </button>
      </div>
      {open && result && (
        <ul aria-label="Problemi" className="max-h-40 overflow-auto pb-1 text-xs">
          {result.notes.map((n) => (
            <li key={n} className="px-3 py-0.5 text-slate-500">
              {n}
            </li>
          ))}
          {!result.problems.length && <li className="px-3 py-0.5 text-slate-500">Nessun problema.</li>}
          {result.problems.map((p, i) => (
            <li key={`${p.path}:${p.line}:${p.col}:${i}`}>
              <button
                type="button"
                className="flex w-full gap-2 px-3 py-0.5 text-left hover:bg-slate-800/60"
                onClick={() => onJump(p)}
              >
                {p.severity === 'error' ? (
                  <CircleAlert size={12} className="mt-0.5 shrink-0 text-red-400" />
                ) : (
                  <TriangleAlert size={12} className="mt-0.5 shrink-0 text-amber-400" />
                )}
                <span className="min-w-0 flex-1 truncate text-slate-300" title={p.message}>
                  {p.message}
                </span>
                <span className="shrink-0 text-slate-500">
                  {p.source} {p.code} · {p.path}:{p.line}:{p.col}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
