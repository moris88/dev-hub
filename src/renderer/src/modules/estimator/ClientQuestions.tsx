import type { AnalysisAnswers } from '@shared/client-analysis'
import { clientQuestionsFor, clientQuestionsMarkdown, clientQuestionsOf } from '@shared/client-questions'
import { Copy, MessageCircleQuestion } from 'lucide-react'
import { btnSecondary, SectionTitle, useToast } from '../../components/ui'

/** Sotto una domanda del questionario: cosa chiedere al cliente per la risposta scelta. */
export function ClientAsk({ answers, questionId }: { answers: AnalysisAnswers; questionId: string }) {
  const items = clientQuestionsOf(answers, questionId)
  if (items.length === 0) return null
  return (
    <details open className="mt-3 border-slate-800 border-t pt-2">
      <summary className="flex cursor-pointer items-center gap-1.5 text-emerald-300 text-xs">
        <MessageCircleQuestion size={13} /> Da chiedere al cliente ({items.length})
      </summary>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-300 text-xs leading-relaxed">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </details>
  )
}

/** Riepilogo: tutte le domande per il cliente, raggruppate, con la copia negli appunti. */
export function ClientQuestionsSummary({ answers }: { answers: AnalysisAnswers }) {
  const toast = useToast()
  const groups = clientQuestionsFor(answers)
  const total = groups.reduce((sum, g) => sum + g.items.length, 0)
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <SectionTitle>Domande per il cliente ({total})</SectionTitle>
        {total > 0 && (
          <button
            type="button"
            className={btnSecondary}
            onClick={() =>
              void navigator.clipboard
                .writeText(clientQuestionsMarkdown(answers).join('\n'))
                .then(() => toast('info', 'Domande copiate.'))
            }
          >
            <Copy size={14} /> Copia
          </button>
        )}
      </div>
      {total === 0 ? (
        <p className="text-slate-400 text-sm">Rispondi al questionario: le domande compaiono man mano.</p>
      ) : (
        groups.map((g) => (
          <div key={g.questionId}>
            <p className="font-medium text-slate-300 text-sm">{g.question}</p>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-slate-400 text-sm">
              {g.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ))
      )}
    </div>
  )
}
