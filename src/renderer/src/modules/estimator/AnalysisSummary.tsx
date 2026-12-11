import {
  type AnalysisAnswers,
  analysisToMarkdown,
  classify,
  openQuestions,
  openQuestionsByStep,
} from '@shared/client-analysis'
import { clientQuestionsMarkdown } from '@shared/client-questions'
import { ArrowRight, Copy, FileText, Loader2, Sparkles, Trash2, Wand2 } from 'lucide-react'
import { useState } from 'react'
import { AiEngineSwitch } from '../../components/AiEngineSwitch'
import {
  askConfirm,
  btnPrimary,
  btnSecondary,
  iconBtnDanger,
  Markdown,
  SectionTitle,
  useToast,
} from '../../components/ui'
import { useAiEngineChoice } from '../../lib/useAiEngineChoice'
import { ClientQuestionsSummary } from './ClientQuestions'

/** Ultimo passo: classificazione, punti aperti, domande, note, riassunto AI e azioni finali. */
export function AnalysisSummary({
  title,
  answers,
  notes,
  summary,
  onSummary,
  onSaveDoc,
  onEstimate,
  onPick,
  onGoStep,
}: {
  title: string
  answers: AnalysisAnswers
  notes: string
  summary: string
  onSummary: (summary: string) => void
  onSaveDoc: () => void
  onEstimate: () => void
  onPick: (question: string) => void
  onGoStep: (step: number) => void
}) {
  const toast = useToast()
  const [engine, setEngine] = useAiEngineChoice('devhub.analysis.aiEngine')
  const [busy, setBusy] = useState(false)
  const open = openQuestions(answers)
  const questions = clientQuestionsMarkdown(answers)

  const rewrite = async () => {
    if (
      open.length > 0 &&
      !(await askConfirm({
        title: 'Ci sono punti da chiarire',
        text: `${open.length} ${open.length === 1 ? 'punto è' : 'punti sono'} ancora da chiarire con il cliente (${open.join(', ')}). L'AI li riporterà tra i punti aperti. Vuoi proseguire comunque?`,
        confirmLabel: 'Prosegui',
      }))
    )
      return
    setBusy(true)
    try {
      onSummary(
        await window.desktop.ai.summarizeAnalysis(
          analysisToMarkdown(title, answers, notes, questions),
          engine,
        ),
      )
      toast('success', 'Analisi rielaborata.')
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Rielaborazione non riuscita.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <SectionTitle>Classificazione</SectionTitle>
      <p className="text-sm">{classify(answers)}</p>
      <SectionTitle>Da chiarire ({open.length})</SectionTitle>
      {open.length ? (
        <div className="space-y-2">
          {openQuestionsByStep(answers).map((g) => (
            <div key={g.step}>
              <button
                type="button"
                className="inline-flex items-center gap-1 font-medium text-emerald-300 text-sm hover:underline"
                title={`Vai al passo ${g.title}`}
                onClick={() => onGoStep(g.step)}
              >
                {g.title} <ArrowRight size={13} />
              </button>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-slate-300 text-sm">
                {g.labels.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-slate-400 text-sm">Nessun punto aperto.</p>
      )}
      <ClientQuestionsSummary answers={answers} onPick={onPick} />
      {notes.trim() && (
        <>
          <SectionTitle>Note e risposte del cliente</SectionTitle>
          <p className="whitespace-pre-wrap text-slate-300 text-sm">{notes.trim()}</p>
        </>
      )}
      {summary && (
        <div className="space-y-2 border border-slate-800 bg-panel p-4">
          <div className="flex items-center justify-between gap-2">
            <SectionTitle>Analisi rielaborata con AI</SectionTitle>
            <button
              type="button"
              className={iconBtnDanger}
              title="Togli il riassunto"
              aria-label="Togli il riassunto"
              onClick={() => onSummary('')}
            >
              <Trash2 size={14} />
            </button>
          </div>
          <p className="text-slate-500 text-xs">Va nel documento e nella stima al posto del testo grezzo.</p>
          <Markdown className="text-sm">{summary}</Markdown>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {questions.length > 0 && (
          <button
            type="button"
            className={btnSecondary}
            onClick={() =>
              void navigator.clipboard
                .writeText(questions.join('\n'))
                .then(() => toast('info', 'Domande copiate.'))
            }
          >
            <Copy size={14} /> Copia domande
          </button>
        )}
        <span className="inline-flex items-center gap-3 border border-slate-800 px-2 py-1">
          <button type="button" className={btnSecondary} disabled={busy} onClick={() => void rewrite()}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
            {summary ? 'Rielabora di nuovo' : 'Rielabora con AI'}
          </button>
          <AiEngineSwitch engine={engine} onChange={setEngine} />
        </span>
        <button type="button" className={btnSecondary} onClick={onSaveDoc}>
          <FileText size={14} /> Salva come documento
        </button>
        <button type="button" className={btnPrimary} onClick={onEstimate}>
          <Wand2 size={14} /> Crea stima
        </button>
      </div>
    </div>
  )
}
