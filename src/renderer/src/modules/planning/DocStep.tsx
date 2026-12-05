import type { PlanningSession, Question } from '@shared/planning/types'
import { Check, FileInput, RefreshCw, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { askConfirm, btnPrimary, btnSecondary, field, useToast } from '../../components/ui'
import { cleanError } from '../git/HistoryTab'
import { DraftEditor } from './DraftEditor'
import type { StepActions } from './steps'

type Name = 'PLAN' | 'TODO'

type Answers = { id: string; answer: string }[]

/** Le risposte ricordate tra una versione e l'altra del piano: si correggono qui, vuote si dimenticano. */
function Memory({ items, onSave }: { items: Question[]; onSave: (answers: Answers) => Promise<unknown> }) {
  if (!items.length) return null
  return (
    <details className="border border-slate-800 p-3 text-sm">
      <summary className="cursor-pointer text-slate-300">Chiarimenti già dati ({items.length})</summary>
      <div className="mt-3 space-y-3">
        <p className="text-slate-500 text-xs">
          L’AI li riceve a ogni riscrittura. Puoi correggerli; se svuoti una risposta viene dimenticata.
        </p>
        {items.map((q) => (
          <label key={`${q.id}-${q.answer}`} className="block space-y-1 text-slate-400">
            {q.text}
            <input
              className={field}
              maxLength={4000}
              defaultValue={q.answer}
              onBlur={(e) => {
                if (e.target.value !== q.answer) void onSave([{ id: q.id, answer: e.target.value }])
              }}
            />
          </label>
        ))}
      </div>
    </details>
  )
}

/** Le domande di PLAN.md con un campo per rispondere. */
function Questions({
  session,
  busy,
  onSave,
  onRegenerate,
}: {
  session: PlanningSession
  busy: boolean
  onSave: (answers: Answers) => Promise<unknown>
  onRegenerate: (answers: Answers) => void
}) {
  // per testo e non per id: gli id cambiano quando il piano viene riscritto
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const value = (q: Question) => answers[q.text] ?? q.answer
  const all = () => session.questions.map((q) => ({ id: q.id, answer: value(q) }))
  if (!session.questions.length) return null
  return (
    <section aria-label="Dubbi e domande" className="space-y-3 border border-amber-400/40 p-3">
      <h3 className="font-medium text-slate-100 text-sm">Dubbi da chiarire ({session.questions.length})</h3>
      {session.questions.map((q) => (
        <label key={`${q.id}-${q.text}`} className="block space-y-1 text-slate-300 text-sm">
          {q.text}
          <input
            className={field}
            maxLength={4000}
            value={value(q)}
            onChange={(e) => setAnswers((a) => ({ ...a, [q.text]: e.target.value }))}
            onBlur={() => void onSave(all())}
          />
        </label>
      ))}
      <button
        type="button"
        className={btnSecondary}
        disabled={busy || all().every((a) => !a.answer.trim())}
        onClick={() => onRegenerate(all())}
      >
        <RefreshCw size={14} /> Rigenera con le risposte
      </button>
    </section>
  )
}

/** Passi PLAN.md e TODO.md: scrittura, revisione, richiesta di modifiche e approvazione. */
export function DocStep({
  name,
  session,
  info,
  busy,
  flushers,
  generate,
  saveDraft,
  saveAnswers,
  adopt,
  approve,
}: StepActions & { name: Name }) {
  const [instruction, setInstruction] = useState('')
  const toast = useToast()
  const fail = (e: unknown) => toast('error', cleanError(e))
  const draft = session.drafts[name]
  const file = `${name}.md`
  const existing = info.files.includes(file)

  if (draft === undefined)
    return (
      <section className="max-w-3xl space-y-3 text-sm">
        <p className="text-slate-300">
          {name === 'PLAN'
            ? 'L’AI scrive il piano d’azione, con i dubbi da chiarire. Nella cartella non cambia niente finché non approvi.'
            : `L’AI trasforma ${session.scenario === 'bugfix' ? 'la diagnosi' : 'PLAN.md'} in una checklist di task. Nella cartella non cambia niente finché non approvi.`}
        </p>
        {existing && (
          <p className="text-amber-300">
            Nella cartella c’è già un {file}: puoi partire da quello o farne scrivere uno nuovo (prima di
            sostituirlo ti chiedo conferma).
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnPrimary} disabled={busy} onClick={() => generate(name, '')}>
            <Sparkles size={14} /> Genera {file}
          </button>
          {existing && (
            <button type="button" className={btnSecondary} disabled={busy} onClick={() => adopt(name)}>
              <FileInput size={14} /> Parti dal file esistente
            </button>
          )}
        </div>
      </section>
    )

  return (
    <section className="max-w-4xl space-y-4">
      <DraftEditor
        id={session.id}
        name={name}
        content={draft}
        flushers={flushers}
        onSave={(content) => saveDraft(name, content)}
        actions={({ problems, commit }) => {
          const regenerate = async (text: string, before?: () => Promise<unknown>) => {
            try {
              await commit()
              await before?.()
              setInstruction('')
              generate(name, text)
            } catch (e) {
              fail(e)
            }
          }
          const confirm = async () => {
            const open = session.questions.filter((q) => !q.answer.trim()).length
            if (
              name === 'PLAN' &&
              open > 0 &&
              !(await askConfirm({
                title: 'Approvare con dubbi aperti?',
                text: `Domande senza risposta: ${open}. L’AI deciderà da sola.`,
                confirmLabel: 'Approva comunque',
              }))
            )
              return
            approve(name, commit)
          }
          return (
            <>
              {name === 'PLAN' && (
                <>
                  <Questions
                    session={session}
                    busy={busy}
                    onSave={(answers) => saveAnswers(answers).catch(fail)}
                    onRegenerate={(answers) => void regenerate('', () => saveAnswers(answers))}
                  />
                  <Memory
                    items={session.clarifications}
                    onSave={(answers) => saveAnswers(answers).catch(fail)}
                  />
                </>
              )}
              <div className="space-y-2">
                <textarea
                  aria-label={`Modifiche a ${file}`}
                  className={`${field} min-h-16 resize-y`}
                  maxLength={4000}
                  placeholder="Chiedi una variazione, es. «dividi il secondo punto» o «non aggiungere pacchetti»"
                  value={instruction}
                  onChange={(e) => setInstruction(e.target.value)}
                />
                <button
                  type="button"
                  className={btnSecondary}
                  disabled={busy || !instruction.trim()}
                  onClick={() => void regenerate(instruction)}
                >
                  <RefreshCw size={14} /> Chiedi modifiche
                </button>
              </div>
              <button
                type="button"
                className={btnPrimary}
                disabled={busy || problems.length > 0}
                onClick={() => void confirm()}
              >
                <Check size={14} /> {name === 'PLAN' ? 'Approva e salva PLAN.md' : 'Approva TODO e salva'}
              </button>
            </>
          )
        }}
      />
    </section>
  )
}
