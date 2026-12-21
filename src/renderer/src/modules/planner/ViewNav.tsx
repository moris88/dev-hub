import { ChevronLeft, ChevronRight } from 'lucide-react'
import { iconBtn } from '../../components/ui'

/** Frecce avanti e indietro per le viste non settimanali, con l'etichetta del periodo mostrato. */
export function ViewNav({
  label,
  onPrev,
  onNext,
}: {
  label: string
  onPrev: () => void
  onNext: () => void
}) {
  return (
    <div className="flex items-center gap-2">
      <button type="button" className={iconBtn} aria-label="Precedente" onClick={onPrev}>
        <ChevronLeft size={16} />
      </button>
      <span className="min-w-40 text-center font-medium text-sm capitalize">{label}</span>
      <button type="button" className={iconBtn} aria-label="Successivo" onClick={onNext}>
        <ChevronRight size={16} />
      </button>
    </div>
  )
}
