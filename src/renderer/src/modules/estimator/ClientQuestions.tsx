import type { AnalysisAnswers } from '@shared/client-analysis'
import { clientQuestionsFor, clientQuestionsOf } from '@shared/client-questions'
import { ArrowRight, MessageCircleQuestion } from 'lucide-react'
import { iconBtn, SectionTitle } from '../../components/ui'

/** Sotto una domanda del questionario: cosa chiedere al cliente per la risposta scelta. */
export function ClientAsk({
  answers,
  questionId,
  onPick,
}: {
  answers: AnalysisAnswers
  questionId: string
  onPick: (question: string) => void
}) {
  const items = clientQuestionsOf(answers, questionId)
  if (items.length === 0) return null
  return (
    <details open className="mt-3 border-slate-800 border-t pt-2">
      <summary className="flex cursor-pointer items-center gap-1.5 text-emerald-300 text-xs">
        <MessageCircleQuestion size={13} /> Da chiedere al cliente ({items.length})
      </summary>
      <ul className="mt-2 space-y-1 text-slate-300 text-xs leading-relaxed">
        {items.map((item) => (
          <PickRow key={item} item={item} onPick={onPick} />
        ))}
      </ul>
    </details>
  )
}

/** Domanda con la freccia che la riporta nelle note. */
function PickRow({ item, onPick }: { item: string; onPick: (question: string) => void }) {
  return (
    <li className="flex items-start gap-1.5">
      <button
        type="button"
        className={`${iconBtn} shrink-0`}
        title="Riporta nelle note"
        aria-label={`Riporta nelle note: ${item}`}
        onClick={() => onPick(item)}
      >
        <ArrowRight size={13} />
      </button>
      <span className="pt-1">{item}</span>
    </li>
  )
}

/** Riepilogo: tutte le domande per il cliente, raggruppate. */
export function ClientQuestionsSummary({
  answers,
  onPick,
}: {
  answers: AnalysisAnswers
  onPick: (question: string) => void
}) {
  const groups = clientQuestionsFor(answers)
  const total = groups.reduce((sum, g) => sum + g.items.length, 0)
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <SectionTitle>Domande per il cliente ({total})</SectionTitle>
      </div>
      {total === 0 ? (
        <p className="text-slate-400 text-sm">Rispondi al questionario: le domande compaiono man mano.</p>
      ) : (
        groups.map((g) => (
          <div key={g.questionId}>
            <p className="font-medium text-slate-300 text-sm">{g.question}</p>
            <ul className="mt-1 space-y-1 text-slate-400 text-sm">
              {g.items.map((item) => (
                <PickRow key={item} item={item} onPick={onPick} />
              ))}
            </ul>
          </div>
        ))
      )}
    </div>
  )
}
