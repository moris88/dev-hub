import type { UpdateAssessment, UpdateEffort } from '@shared/git-update-ai'
import { X } from 'lucide-react'
import { Badge, iconBtn } from '../../components/ui'

const EFFORT_LABEL: Record<UpdateEffort, string> = {
  banale: 'Banale',
  facile: 'Facile',
  medio: 'Medio',
  impegnativo: 'Impegnativo',
}

function Items({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null
  return (
    <div className="space-y-1">
      <h4 className="font-semibold text-slate-300 text-xs uppercase">{title}</h4>
      <ul className="list-disc space-y-0.5 pl-5 text-slate-300">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  )
}

/** Risultato della valutazione AI di un aggiornamento: impegno, rischi per la repo e passi. */
export function UpdateAnalysis({
  name,
  result,
  onClose,
}: {
  name: string
  result: UpdateAssessment
  onClose: () => void
}) {
  return (
    <section
      aria-label={`Analisi dell’aggiornamento di ${name}`}
      className="space-y-3 border border-slate-800 p-3 text-sm"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-slate-200">{name}</span>
        <Badge>{EFFORT_LABEL[result.effort]}</Badge>
        <span className="text-slate-400">{result.estimate}</span>
        <button
          type="button"
          className={`${iconBtn} ml-auto`}
          aria-label="Chiudi l’analisi"
          onClick={onClose}
        >
          <X size={14} />
        </button>
      </div>
      <Items title="Cosa potrebbe causare alla repo" items={result.risks} />
      <Items title="Passi" items={result.steps} />
      {result.notes && <p className="text-slate-400">{result.notes}</p>}
      <p className="text-slate-500 text-xs">
        Valutazione dell’AI: non legge le note di rilascio. Verifica con i test prima di committare.
      </p>
    </section>
  )
}
