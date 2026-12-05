import { ArrowRight, Check, RefreshCw, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { btnPrimary, btnSecondary, field } from '../../components/ui'
import { DraftEditor } from './DraftEditor'
import { MarkdownView } from './MarkdownView'
import type { StepActions } from './steps'

function Points({ title, items, tone }: { title: string; items: string[]; tone: string }) {
  return (
    <section aria-label={title} className={`space-y-2 border p-3 ${tone}`}>
      <h3 className="font-medium text-slate-100 text-sm">{title}</h3>
      {items.length ? (
        <ul className="list-disc space-y-1 pl-4 text-slate-300 text-sm">
          {items.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      ) : (
        <p className="text-slate-500 text-sm">Niente da segnalare.</p>
      )}
    </section>
  )
}

/** CLAUDE.md o README.md mancanti: l'AI ne propone una bozza, che si salva solo se confermata. */
function MissingDoc({ name, ...a }: StepActions & { name: 'CLAUDE' | 'README' }) {
  const file = `${name}.md`
  const draft = a.session.drafts[name]
  if (a.session.docs[name])
    return (
      <p className="flex items-center gap-2 text-green-300 text-sm">
        <Check size={14} /> {file} salvato nella cartella.
      </p>
    )
  if (a.info.files.includes(file)) return null
  return (
    <section aria-label={`${file} mancante`} className="space-y-2 border border-slate-800 p-3">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <p className="text-slate-300">{file} non c’è nella cartella.</p>
        <button type="button" className={btnSecondary} disabled={a.busy} onClick={() => a.generate(name, '')}>
          <Sparkles size={14} /> {draft === undefined ? `Genera bozza di ${file}` : 'Rigenera'}
        </button>
      </div>
      {draft !== undefined && (
        <DraftEditor
          id={a.session.id}
          name={name}
          content={draft}
          flushers={a.flushers}
          onSave={(content) => a.saveDraft(name, content)}
          actions={({ problems, commit }) => (
            <button
              type="button"
              className={btnSecondary}
              disabled={a.busy || problems.length > 0}
              onClick={() => a.approve(name, commit)}
            >
              <Check size={14} /> Salva {file}
            </button>
          )}
        />
      )}
    </section>
  )
}

/** Sopralluogo (o diagnosi): esito, richiesta di revisione e conferma. */
export function SurveyStep(props: StepActions) {
  const { session, busy, generate, proceed } = props
  const [instruction, setInstruction] = useState('')
  const bugfix = session.scenario === 'bugfix'
  const survey = session.survey

  if (!survey)
    return (
      <section className="max-w-3xl space-y-3 text-sm">
        <p className="text-slate-300">
          {bugfix
            ? 'L’AI legge la cartella e cerca le cause dei problemi descritti.'
            : 'L’AI legge la cartella e valuta fattibilità, rischi e impatti.'}
        </p>
        <p className="text-slate-500 text-xs">
          All’AI vanno i requisiti, i nomi dei file, CLAUDE.md, README.md e i file che sceglie di leggere.
          Restano fuori .env, chiavi, file generati e quelli con possibili segreti.
        </p>
        <button type="button" className={btnPrimary} disabled={busy} onClick={() => generate('survey', '')}>
          <Sparkles size={14} /> {bugfix ? 'Avvia diagnosi' : 'Avvia sopralluogo'}
        </button>
      </section>
    )

  return (
    <div className="max-w-5xl space-y-4">
      <section aria-label={bugfix ? 'Diagnosi' : 'Fattibilità'} className="border border-slate-800 p-4">
        <MarkdownView text={survey.feasibility} />
      </section>
      <div className="grid gap-3 md:grid-cols-3">
        <Points title="Punti di forza" items={survey.strengths} tone="border-green-500/40" />
        <Points title="Rischi e criticità" items={survey.risks} tone="border-amber-400/40" />
        <Points title="Impatti" items={survey.impacts} tone="border-slate-800" />
      </div>
      <details className="text-slate-400 text-xs">
        <summary className="cursor-pointer">
          File inviati all’AI: {session.context.read.length}
          {session.context.omitted.length ? ` · lasciati fuori: ${session.context.omitted.length}` : ''}
        </summary>
        <ul className="mt-1 font-mono">
          {session.context.read.map((f) => (
            <li key={f}>{f}</li>
          ))}
          {session.context.omitted.map((f) => (
            <li key={f.path} className="text-amber-300">
              {f.path} — {f.reason}
            </li>
          ))}
        </ul>
      </details>
      <MissingDoc {...props} name="CLAUDE" />
      <MissingDoc {...props} name="README" />
      <div className="space-y-2">
        <textarea
          aria-label="Richiesta di revisione"
          className={`${field} min-h-16 resize-y`}
          maxLength={4000}
          placeholder="Qualcosa non torna? Scrivi cosa rivedere."
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
        />
        <button
          type="button"
          className={btnSecondary}
          disabled={busy || !instruction.trim()}
          onClick={() => {
            generate('survey', instruction)
            setInstruction('')
          }}
        >
          <RefreshCw size={14} /> Chiedi una revisione
        </button>
      </div>
      <button type="button" className={btnPrimary} disabled={busy} onClick={proceed}>
        Conferma e continua <ArrowRight size={14} />
      </button>
    </div>
  )
}
