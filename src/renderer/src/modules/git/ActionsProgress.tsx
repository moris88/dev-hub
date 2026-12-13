import type { ActionsJob } from '@shared/git-actions'

/** Segnaposto mentre si leggono i job: righe della stessa altezza, così la vista non salta quando arrivano. */
export function JobsSkeleton() {
  return (
    <ul aria-busy="true" aria-label="Caricamento dei job" className="space-y-2">
      {[0, 1, 2].map((i) => (
        <li key={i} className="h-16 animate-pulse border border-slate-800 bg-slate-900" />
      ))}
    </ul>
  )
}

/** Avanzamento della run: job conclusi su totali, con una barra. */
export function RunProgress({ jobs, active }: { jobs: ActionsJob[]; active: boolean }) {
  const done = jobs.filter((j) => j.status === 'completed').length
  const pct = Math.round((done / jobs.length) * 100)
  return (
    <div
      role="progressbar"
      aria-label="Avanzamento dei job"
      aria-valuemin={0}
      aria-valuemax={jobs.length}
      aria-valuenow={done}
      className="space-y-1"
    >
      <div className="flex items-center justify-between text-slate-400 text-xs">
        <span>
          {done} di {jobs.length} job conclusi{active ? ' · in corso' : ''}
        </span>
        <span>{pct}%</span>
      </div>
      <div className="h-1 bg-slate-800">
        <div className="h-1 bg-emerald-400 transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}
