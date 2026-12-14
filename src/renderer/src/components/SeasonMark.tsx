import type { SeasonId } from '@shared/seasons'
import { Drama, Egg, Ghost, Sun, TreePine } from 'lucide-react'
import { useSeason } from '../lib/useSeason'

/** Icona decorativa del periodo di festa, accanto al nome dell'app (solo se il tema stagionale è attivo). */
const ICONS: Record<SeasonId, typeof Sun> = {
  natale: TreePine,
  carnevale: Drama,
  pasqua: Egg,
  halloween: Ghost,
  estate: Sun,
}

export function SeasonMark() {
  const season = useSeason()
  if (!season) return null
  const Icon = ICONS[season.id]
  return (
    <span title={season.label} className="shrink-0 text-on-accent">
      <Icon size={15} aria-hidden="true" style={{ color: season.accent }} />
    </span>
  )
}
