import type { EstimateComparison } from '@shared/planner/retro-stats'
import { Save } from 'lucide-react'
import { btnSecondary } from '../../components/ui'
import { formatDuration } from './duration'

const pct = (value: number | null) => (value === null ? '—' : `${value > 0 ? '+' : ''}${value}%`)

/** Tabella stima vs reale: tempo registrato nella settimana (o in tutto, per i task completati). */
export function EstimatesTable({ comparison }: { comparison: EstimateComparison }) {
  if (comparison.rows.length === 0)
    return <p className="text-slate-500 text-xs">Nessun tempo registrato sui task in questa settimana.</p>
  return (
    <table className="w-full text-left text-xs">
      <thead className="text-slate-500 uppercase">
        <tr>
          <th className="py-1">Task</th>
          <th>Progetto</th>
          <th className="text-right">Stima</th>
          <th className="text-right">Reale</th>
          <th className="text-right">Scost.</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-800 font-mono text-slate-300">
        {comparison.rows.map((row) => {
          const actual = row.completed ? row.totalMinutes : row.actualMinutes
          const dev =
            row.estimateMinutes > 0
              ? Math.round(((actual - row.estimateMinutes) / row.estimateMinutes) * 100)
              : null
          return (
            <tr key={row.taskId}>
              <td className="py-1">
                {row.title}
                {row.completed && <span className="text-emerald-300"> ✓</span>}
              </td>
              <td>{row.project}</td>
              <td className="text-right" title={row.defaultEstimate ? 'Senza stima: 0,5 h' : undefined}>
                {formatDuration(row.estimateMinutes)}
                {row.defaultEstimate && '*'}
              </td>
              <td
                className="text-right"
                title={row.completed ? 'Task completato: tempo totale' : 'Tempo della settimana'}
              >
                {formatDuration(actual)}
              </td>
              <td className={`text-right ${dev !== null && dev > 0 ? 'text-amber-300' : ''}`}>{pct(dev)}</td>
            </tr>
          )
        })}
      </tbody>
      <tfoot className="border-slate-600 border-t font-mono text-slate-100">
        <tr>
          <td className="py-1.5 font-semibold" colSpan={2}>
            Totale
          </td>
          <td className="text-right font-semibold">{formatDuration(comparison.estimateMinutes)}</td>
          <td className="text-right font-semibold">{formatDuration(comparison.actualMinutes)}</td>
          <td className="text-right font-semibold">{pct(comparison.deviationPct)}</td>
        </tr>
      </tfoot>
    </table>
  )
}

/** Sezione della retrospettiva: stima vs reale della settimana e salvataggio del report. */
export function RetroEstimates({
  comparison,
  onSaveReport,
}: {
  comparison: EstimateComparison
  onSaveReport: () => void
}) {
  return (
    <section aria-label="Stima vs reale" className="space-y-3 border-slate-800 border-y py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="font-semibold">Stima vs reale</h4>
          <p className="mt-1 text-slate-500 text-xs">
            Dal tempo registrato sui task (anche con «Registra» sotto il calendario). * = stima predefinita di
            0,5 h.
          </p>
        </div>
        <button type="button" className={btnSecondary} onClick={onSaveReport}>
          <Save size={15} /> Salva report
        </button>
      </div>
      <EstimatesTable comparison={comparison} />
    </section>
  )
}
