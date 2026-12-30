import { ArrowDown, ArrowUp, type LucideIcon } from 'lucide-react'
import { iconBtn } from './ui'

interface Props {
  /** Nome della voce, già personalizzato se c'è. */
  label: string
  /** Icona dello spostamento: indica dove porta la voce. */
  placeIcon: LucideIcon
  /** Testo accessibile e di suggerimento dello spostamento, es. «Sposta nella barra laterale». */
  placeTitle: string
  onPlace: () => void
  /** Frecce di ordinamento: omesse dove l'ordine non si cambia. */
  order?: { index: number; count: number; onMove: (by: -1 | 1) => void }
}

/** Riga di elenco con frecce per ordinare e un pulsante per spostare la voce da un elenco all'altro. */
export function ToolPlacementRow({ label, placeIcon: PlaceIcon, placeTitle, onPlace, order }: Props) {
  return (
    <li className="flex items-center gap-1 border border-slate-800 p-2 text-sm">
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {order && (
        <>
          <button
            type="button"
            className={iconBtn}
            aria-label={`Sposta su ${label}`}
            disabled={order.index === 0}
            onClick={() => order.onMove(-1)}
          >
            <ArrowUp size={14} />
          </button>
          <button
            type="button"
            className={iconBtn}
            aria-label={`Sposta giù ${label}`}
            disabled={order.index === order.count - 1}
            onClick={() => order.onMove(1)}
          >
            <ArrowDown size={14} />
          </button>
        </>
      )}
      <button
        type="button"
        className={iconBtn}
        aria-label={`${placeTitle}: ${label}`}
        title={placeTitle}
        onClick={onPlace}
      >
        <PlaceIcon size={14} />
      </button>
    </li>
  )
}
