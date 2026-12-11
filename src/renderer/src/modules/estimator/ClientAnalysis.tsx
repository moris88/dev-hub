import {
  ANALYSIS_STEPS,
  type AnalysisAnswers,
  analysisScope,
  analysisToMarkdown,
  analysisToRequirements,
  type ClientAnalysisRecord,
  classify,
  isVisible,
  openQuestions,
  toggleAnswer,
  UNKNOWN,
} from '@shared/client-analysis'
import { clientQuestionsMarkdown } from '@shared/client-questions'
import { newDoc } from '@shared/factories'
import type { EstimateInput } from '@shared/types'
import { useSetAtom } from 'jotai'
import { ArrowLeft, ArrowRight, Check, FileText, Wand2 } from 'lucide-react'
import { useState } from 'react'
import { btnPrimary, btnSecondary, chip, field, SectionTitle, useToast } from '../../components/ui'
import { useAutosave } from '../../lib/useAutosave'
import { focusDocAtom, viewAtom } from '../../store/atoms'
import { useDocs } from '../../store/documents'
import { AnalysisStepper } from './AnalysisStepper'
import { ClientAsk, ClientQuestionsSummary } from './ClientQuestions'

const SUMMARY = ANALYSIS_STEPS.length

/** Questionario a scelte da compilare con il cliente: alla fine documento o nuova stima precompilata. */
export function ClientAnalysis({
  record,
  onSave,
  onEstimate,
  onCancel,
}: {
  record: ClientAnalysisRecord
  onSave: (record: ClientAnalysisRecord) => Promise<unknown>
  onEstimate: (name: string, initial: Partial<EstimateInput>) => void
  onCancel: () => void
}) {
  const docs = useDocs()
  const setView = useSetAtom(viewAtom)
  const setFocusDoc = useSetAtom(focusDocAtom)
  const toast = useToast()
  const [step, setStep] = useState(0)
  const { local, update } = useAutosave(record, onSave, (e) =>
    toast('error', e instanceof Error ? e.message : 'Salvataggio non riuscito.'),
  )
  const { answers, client, notes } = local
  const setAnswers = (fn: (a: AnalysisAnswers) => AnalysisAnswers) => update({ answers: fn(answers) })
  const title = `Analisi${client.trim() ? ` ${client.trim()}` : ''} · ${new Date(record.createdAt).toLocaleDateString('it-IT')}`
  const open = openQuestions(answers)

  const saveDoc = async () => {
    const doc = await docs.save(
      newDoc({
        title,
        content: analysisToMarkdown(title, answers, notes, clientQuestionsMarkdown(answers)),
        tags: ['analisi-cliente'],
      }),
    )
    toast('success', 'Analisi salvata nei documenti.')
    setFocusDoc(doc.id)
    setView('docs')
  }

  const toEstimate = () =>
    onEstimate(title, {
      scope: analysisScope(answers),
      projectType: answers.project?.includes('existing') ? 'existing' : 'new',
      requirements: analysisToRequirements(answers, notes),
    })

  const current = ANALYSIS_STEPS[step]
  return (
    <div className="grid gap-6 md:grid-cols-[14rem_1fr]">
      <aside className="space-y-4 md:border-slate-800 md:border-r md:pr-4">
        <input
          aria-label="Cliente"
          placeholder="Cliente (facoltativo)"
          className={field}
          value={client}
          onChange={(e) => update({ client: e.target.value })}
        />
        <AnalysisStepper step={step} answers={answers} onSelect={setStep} />
      </aside>
      <section className="min-w-0 space-y-4">
        <header>
          <p className="text-emerald-300 text-xs uppercase tracking-wider">
            Passo {step + 1} di {SUMMARY + 1}
          </p>
          <h2 className="font-semibold text-lg">{current?.title ?? 'Riepilogo'}</h2>
          <p className="mt-1 max-w-3xl text-slate-400 text-sm">
            {current?.description ??
              "Controlla la classificazione e i punti rimasti aperti, poi salva l'analisi come documento o crea direttamente una stima."}
          </p>
        </header>

        {current ? (
          <div className="space-y-4">
            {current.questions
              .filter((q) => isVisible(q, answers))
              .map((q) => (
                <fieldset key={q.id} className="border border-slate-800 bg-panel p-4">
                  <legend className="px-1 font-medium text-sm">
                    {q.label}
                    <span className="ml-2 text-slate-500 text-xs">
                      {q.kind === 'multi' ? 'più scelte' : 'una scelta'}
                    </span>
                  </legend>
                  <p className="mt-1 text-slate-400 text-xs leading-relaxed">{q.hint}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {[...q.options, { id: UNKNOWN, label: 'Da chiarire' }].map((opt) => {
                      const active = (answers[q.id] ?? []).includes(opt.id)
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          className={`${chip(active)} inline-flex items-center gap-2 transition-colors ${
                            opt.id === UNKNOWN && !active ? 'border-dashed text-slate-400' : ''
                          }`}
                          onClick={() => setAnswers((a) => toggleAnswer(a, q, opt.id))}
                        >
                          <span
                            aria-hidden
                            className={`grid size-3.5 shrink-0 place-items-center border ${
                              q.kind === 'single' ? 'rounded-full' : ''
                            } ${active ? 'border-emerald-400 bg-emerald-400 text-on-accent' : 'border-slate-600'}`}
                          >
                            {active && <Check size={10} strokeWidth={3} />}
                          </span>
                          {opt.label}
                        </button>
                      )
                    })}
                  </div>
                  <ClientAsk answers={answers} questionId={q.id} />
                </fieldset>
              ))}
          </div>
        ) : (
          <div className="space-y-4">
            <SectionTitle>Classificazione</SectionTitle>
            <p className="text-sm">{classify(answers)}</p>
            <SectionTitle>Da chiarire ({open.length})</SectionTitle>
            {open.length ? (
              <ul className="list-disc space-y-1 pl-5 text-slate-300 text-sm">
                {open.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            ) : (
              <p className="text-slate-400 text-sm">Nessun punto aperto.</p>
            )}
            <ClientQuestionsSummary answers={answers} />
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btnSecondary} onClick={() => void saveDoc()}>
                <FileText size={14} /> Salva come documento
              </button>
              <button type="button" className={btnPrimary} onClick={toEstimate}>
                <Wand2 size={14} /> Crea stima
              </button>
            </div>
          </div>
        )}

        <label className="block space-y-1">
          <span className="font-medium text-sm">Note (facoltative)</span>
          <span className="block text-slate-500 text-xs">
            Un solo campo per tutta l’analisi: quello che scrivi resta passando da un passo all’altro e
            finisce nel documento e nella stima.
          </span>
          <textarea
            rows={4}
            className={field}
            value={notes}
            onChange={(e) => update({ notes: e.target.value })}
          />
        </label>
        <div className="flex justify-between border-slate-800 border-t pt-3">
          <button
            type="button"
            className={btnSecondary}
            onClick={() => (step === 0 ? onCancel() : setStep(step - 1))}
          >
            <ArrowLeft size={14} /> {step === 0 ? 'Elenco analisi' : 'Indietro'}
          </button>
          {step < SUMMARY && (
            <button type="button" className={btnPrimary} onClick={() => setStep(step + 1)}>
              Avanti <ArrowRight size={14} />
            </button>
          )}
        </div>
      </section>
    </div>
  )
}
