import { type RetroReport, retroTrend } from '@shared/planner/retro-stats'
import { useEffect, useState } from 'react'
import { ChartCard, GroupedBars, HBars, SERIES } from '../../components/charts'
import { askConfirm, Empty, ListRow, listBox, useToast } from '../../components/ui'
import { formatDuration } from './duration'
import { EstimatesTable } from './RetroEstimates'

const hours = (minutes: number) => Math.round((minutes / 60) * 10) / 10
const pct = (value: number | null) => (value === null ? '—' : `${value > 0 ? '+' : ''}${value}%`)

/** Report salvati della retrospettiva: elenco, dettaglio, eliminazione e statistiche su più settimane. */
export function RetroReports({ refresh }: { refresh: number }) {
  const toast = useToast()
  const [reports, setReports] = useState<RetroReport[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)

  useEffect(() => {
    void refresh
    window.desktop.retroReports.list().then(
      (list) =>
        setReports(
          [...list].sort(
            (a, b) => b.weekKey.localeCompare(a.weekKey) || b.createdAt.localeCompare(a.createdAt),
          ),
        ),
      () => toast('error', 'Lettura dei report non riuscita.'),
    )
  }, [refresh, toast])

  const remove = async (report: RetroReport) => {
    const ok = await askConfirm({
      title: 'Eliminare il report?',
      text: `Il report della settimana ${report.weekLabel} viene eliminato per sempre.`,
      confirmLabel: 'Elimina',
      danger: true,
    })
    if (!ok) return
    await window.desktop.retroReports.remove(report.id)
    setReports((list) => list.filter((r) => r.id !== report.id))
    if (selectedId === report.id) setSelectedId(null)
  }

  if (reports.length === 0)
    return <Empty>Nessun report salvato: usa «Salva report» nella retrospettiva della settimana.</Empty>

  const trend = retroTrend(reports)
  const selected = reports.find((r) => r.id === selectedId) ?? null

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <ul className={listBox}>
          {reports.map((r) => (
            <ListRow
              key={r.id}
              active={r.id === selectedId}
              title={`Settimana ${r.weekLabel}`}
              subtitle={`Stima ${formatDuration(r.comparison.estimateMinutes)} · reale ${formatDuration(r.comparison.actualMinutes)} · ${pct(r.comparison.deviationPct)}`}
              onSelect={() => setSelectedId(r.id)}
              onDelete={() => void remove(r)}
              deleteLabel="Elimina report"
            />
          ))}
        </ul>
        {selected ? (
          <div className="space-y-4">
            <p className="text-slate-500 text-xs">
              Salvato il {new Date(selected.createdAt).toLocaleString('it-IT')} · {selected.completedCount}{' '}
              task completati · {formatDuration(selected.slotMinutes)} nel calendario
            </p>
            <ChartCard
              title="Ore per tipologia"
              table={{
                head: ['Tipologia', 'Ore'],
                rows: selected.hoursByType.map((h) => [h.label, hours(h.minutes)]),
              }}
            >
              <HBars
                rows={selected.hoursByType.map((h) => ({
                  label: h.label,
                  value: h.minutes,
                  text: formatDuration(h.minutes),
                }))}
              />
            </ChartCard>
            <EstimatesTable comparison={selected.comparison} />
            {selected.note.trim() && (
              <div className="space-y-1">
                <h4 className="font-medium text-slate-300 text-sm">Nota</h4>
                <p className="whitespace-pre-wrap text-slate-400 text-sm">{selected.note}</p>
              </div>
            )}
          </div>
        ) : (
          <p className="text-slate-500 text-sm">Scegli un report per vederne il dettaglio.</p>
        )}
      </div>
      <ChartCard
        title="Stima vs reale per settimana"
        subtitle={`Totale: stima ${formatDuration(trend.estimateMinutes)}, reale ${formatDuration(trend.actualMinutes)} (${pct(trend.deviationPct)})`}
        legend={[
          { label: 'Stima', color: SERIES.blue },
          { label: 'Reale', color: SERIES.orange },
        ]}
        table={{
          head: ['Settimana', 'Stima (h)', 'Reale (h)', 'Scostamento', 'Ore calendario', 'Task completati'],
          rows: trend.points.map((p) => [
            p.weekLabel,
            hours(p.estimateMinutes),
            hours(p.actualMinutes),
            pct(p.deviationPct),
            hours(p.slotMinutes),
            p.completedCount,
          ]),
        }}
      >
        <GroupedBars
          unit=" h"
          series={[
            { label: 'Stima', color: SERIES.blue },
            { label: 'Reale', color: SERIES.orange },
          ]}
          points={trend.points.map((p) => ({
            label: p.weekKey.slice(5),
            values: [hours(p.estimateMinutes), hours(p.actualMinutes)],
          }))}
        />
      </ChartCard>
    </div>
  )
}
