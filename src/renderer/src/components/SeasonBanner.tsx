import { useSeason } from '../lib/useSeason'
import { SeasonArt } from './SeasonArt'

/** Striscia decorativa del periodo di festa (Dashboard, Bacheca). Non compare fuori dai periodi o se il tema stagionale è spento. */
export function SeasonBanner() {
  const season = useSeason()
  if (!season) return null
  return (
    <div className="flex shrink-0 items-center justify-between gap-4 overflow-hidden border border-slate-800 bg-slate-900 px-4 py-2">
      <div className="min-w-0">
        <p className="font-semibold text-slate-100 text-sm">{season.label}</p>
        <p className="text-slate-400 text-xs">{season.period}</p>
      </div>
      <div className="shrink-0">
        <SeasonArt id={season.id} />
      </div>
    </div>
  )
}
