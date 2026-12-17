import type { CompletionKind } from '@shared/ide-completion'
import type { Popup } from '../lib/useCodeCompletion'

const KIND_LABEL: Record<CompletionKind, string> = {
  keyword: 'parola chiave',
  variable: 'variabile',
  function: 'metodo',
  property: 'proprietà',
  class: 'classe',
}

/**
 * Menu dei suggerimenti sotto il cursore. Il focus resta nel campo di testo, che gestisce frecce, Invio ed Esc:
 * per questo il menu è nascosto agli screen reader e le voci non entrano nell'ordine di tabulazione.
 */
export function CompletionPopup({
  popup,
  padLeft,
  onSelect,
  onPick,
}: {
  popup: Popup
  /** Margine sinistro del testo: la colonna del cursore si somma a questo. */
  padLeft: string
  onSelect: (index: number) => void
  onPick: (index: number) => void
}) {
  return (
    <div
      aria-hidden="true"
      className="absolute z-20 max-h-56 w-72 overflow-y-auto border border-slate-700 bg-panel py-1 font-mono text-sm shadow-lg"
      style={{ top: popup.top, left: `calc(${padLeft} + ${popup.col}ch)` }}
    >
      {popup.items.map((item, i) => (
        <button
          type="button"
          tabIndex={-1}
          key={`${item.kind}-${item.label}`}
          // mousedown senza preventDefault sposterebbe il focus fuori dal campo
          onMouseDown={(e) => {
            e.preventDefault()
            onPick(i)
          }}
          onMouseEnter={() => onSelect(i)}
          className={`flex w-full cursor-pointer items-center justify-between gap-3 px-3 py-0.5 text-left ${
            i === popup.index ? 'bg-slate-800 text-slate-100' : 'text-slate-300'
          }`}
        >
          <span className="truncate">{item.label}</span>
          <span className="shrink-0 text-slate-500 text-xs">{KIND_LABEL[item.kind]}</span>
        </button>
      ))}
    </div>
  )
}
