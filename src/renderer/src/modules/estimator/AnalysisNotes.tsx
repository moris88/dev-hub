import type { Ref } from 'react'
import { field } from '../../components/ui'

/** Colonna delle note dell'analisi: resta visibile scorrendo la pagina. */
export function AnalysisNotes({
  notes,
  onChange,
  ref,
}: {
  notes: string
  onChange: (notes: string) => void
  ref?: Ref<HTMLTextAreaElement>
}) {
  return (
    <aside className="lg:sticky lg:top-4 lg:self-start">
      <label className="block space-y-1">
        <span className="font-medium text-sm">Note (facoltative)</span>
        <span className="block text-slate-500 text-xs">
          Un solo campo per tutta l’analisi: con la freccia accanto a una domanda la riporti qui per scrivere
          la risposta del cliente. Finisce nel riepilogo, nel documento e nella stima.
        </span>
        <textarea
          ref={ref}
          rows={24}
          className={`${field} resize-y lg:h-[calc(100vh-11rem)]`}
          value={notes}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
    </aside>
  )
}

/** Aggiunge la domanda in fondo alle note, pronta per la risposta. */
export function appendQuestion(notes: string, label: string): string {
  const head = notes.trimEnd()
  return `${head ? `${head}\n\n` : ''}${label}\n- `
}
