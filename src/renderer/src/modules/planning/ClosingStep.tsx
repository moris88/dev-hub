import type { ClosingInfo, ContextDoc, PlanningSession } from '@shared/planning/types'
import { Check, Flag, RefreshCw, RotateCcw, Sparkles, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { askConfirm, btnPrimary, btnSecondary, field, useToast } from '../../components/ui'
import { cleanError } from '../git/HistoryTab'
import { PatchView } from '../git/PatchView'
import { DraftEditor } from './DraftEditor'
import { MarkdownView } from './MarkdownView'
import type { StepActions } from './steps'

const ACTION = { created: 'creato', modified: 'modificato', deleted: 'eliminato' }

type Props = StepActions & { keep: (next: PlanningSession) => void; onFinished: () => void }

function Outcome({ session, info }: { session: PlanningSession; info: ClosingInfo | null }) {
  const manual = session.tasks.filter((t) => t.status === 'manual')
  return (
    <section aria-label="Riepilogo" className="space-y-2 border border-slate-800 p-3 text-sm">
      <p className="text-slate-200">
        Task terminati: {session.tasks.length - manual.length} di {session.tasks.length}
      </p>
      {manual.length > 0 && (
        <div className="text-sky-300">
          Restano a te:
          <ul className="list-disc pl-5">
            {manual.map((t) => (
              <li key={t.id} className="whitespace-pre-wrap">
                {t.title}
                {t.result && <span className="block text-slate-400 text-xs">{t.result}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {info && (
        <details className="text-slate-400 text-xs">
          <summary className="cursor-pointer">File cambiati: {info.changes.length}</summary>
          <ul className="mt-1 font-mono">
            {info.changes.map((c) => (
              <li key={c.path}>
                {c.path} — {ACTION[c.action]}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}

/** Richiesta di variazioni a una bozza. */
function Rewrite({ file, busy, onSend }: { file: string; busy: boolean; onSend: (text: string) => void }) {
  const [text, setText] = useState('')
  return (
    <div className="space-y-2">
      <textarea
        aria-label={`Modifiche a ${file}`}
        className={`${field} min-h-16 resize-y`}
        maxLength={4000}
        placeholder="Chiedi una variazione"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <button
        type="button"
        className={btnSecondary}
        disabled={busy || !text.trim()}
        onClick={() => onSend(text)}
      >
        <RefreshCw size={14} /> Chiedi modifiche
      </button>
    </div>
  )
}

/** ENDING.md o TESTING.md: bozza, revisione e salvataggio. */
function Report({ name, ...a }: Props & { name: 'ENDING' | 'TESTING' }) {
  const toast = useToast()
  const file = `${name}.md`
  const draft = a.session.drafts[name]
  const saved = !!a.session.docs[name]?.approvedAt
  return (
    <section aria-label={file} className="space-y-3 border border-slate-800 p-3">
      <h3 className="font-medium text-slate-100 text-sm">{file}</h3>
      {saved ? (
        <>
          <p className="flex items-center gap-2 text-green-300 text-sm">
            <Check size={14} /> {file} salvato nella cartella.
          </p>
          <details open={name === 'TESTING' && !a.session.closing.validatedAt}>
            <summary className="cursor-pointer text-slate-400 text-xs">Leggi</summary>
            <div className="mt-2 max-h-96 overflow-auto">
              <MarkdownView text={draft ?? ''} />
            </div>
          </details>
        </>
      ) : draft === undefined ? (
        <>
          <p className="text-slate-400 text-sm">
            {name === 'ENDING'
              ? 'Il resoconto: cosa è cambiato, quali file e le note di rilascio.'
              : 'I passi numerati per verificare a mano il lavoro.'}
          </p>
          <button type="button" className={btnPrimary} disabled={a.busy} onClick={() => a.generate(name, '')}>
            <Sparkles size={14} /> Genera {file}
          </button>
        </>
      ) : (
        <DraftEditor
          id={a.session.id}
          name={name}
          content={draft}
          flushers={a.flushers}
          onSave={(content) => a.saveDraft(name, content)}
          actions={({ problems, commit }) => (
            <>
              <Rewrite
                file={file}
                busy={a.busy}
                onSend={(text) =>
                  void commit().then(
                    () => a.generate(name, text),
                    (e) => toast('error', cleanError(e)),
                  )
                }
              />
              <button
                type="button"
                className={btnPrimary}
                disabled={a.busy || problems.length > 0}
                onClick={() => a.approve(name, commit)}
              >
                <Check size={14} /> Approva e salva {file}
              </button>
            </>
          )}
        />
      )}
    </section>
  )
}

const DONE = {
  updated: 'salvato nella cartella.',
  unchanged: 'non ha bisogno di modifiche.',
  skipped: 'lasciato com’è.',
}

/** CLAUDE.md o README.md dopo la validazione: proposta, differenze e conferma. */
function ContextUpdate({
  name,
  info,
  skip,
  ...a
}: Omit<Props, 'info'> & { name: ContextDoc; info: ClosingInfo; skip: () => void }) {
  const file = `${name}.md`
  const draft = a.session.drafts[name]
  const state = a.session.closing.docs[name]
  const { exists, patch } = info.docs[name]
  const propose = (text: string) => a.generate(name, text)
  return (
    <section aria-label={file} className="space-y-3 border border-slate-800 p-3">
      <h3 className="font-medium text-slate-100 text-sm">{file}</h3>
      {draft === undefined ? (
        <>
          {state && (
            <p className="flex items-center gap-2 text-green-300 text-sm">
              <Check size={14} /> {file} {DONE[state]}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnSecondary} disabled={a.busy} onClick={() => propose('')}>
              <Sparkles size={14} /> {exists ? 'Proponi aggiornamento' : `Genera ${file}`}
            </button>
            {!state && (
              <button type="button" className={btnSecondary} disabled={a.busy} onClick={skip}>
                <X size={14} /> {exists ? 'Non aggiornare' : 'Non crearlo'}
              </button>
            )}
          </div>
        </>
      ) : (
        <DraftEditor
          id={a.session.id}
          name={name}
          content={draft}
          flushers={a.flushers}
          loose={exists}
          onSave={(content) => a.saveDraft(name, content)}
          actions={({ problems, commit }) => (
            <>
              {exists &&
                (patch ? (
                  <PatchView patch={patch} />
                ) : (
                  <p className="text-slate-500 text-xs">Nessuna differenza rispetto al file.</p>
                ))}
              <Rewrite file={file} busy={a.busy} onSend={propose} />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={btnPrimary}
                  disabled={a.busy || problems.length > 0}
                  onClick={() => a.approve(name, commit)}
                >
                  <Check size={14} /> {exists ? `Applica a ${file}` : `Salva ${file}`}
                </button>
                <button type="button" className={btnSecondary} disabled={a.busy} onClick={skip}>
                  <X size={14} /> Scarta
                </button>
              </div>
            </>
          )}
        />
      )}
    </section>
  )
}

/** Chiusura: resoconto e test, validazione, documentazione di contesto e pulizia. */
export function ClosingStep(props: Props) {
  const { session, info: folderInfo, busy, keep, onFinished, flushers } = props
  const api = window.desktop.planning.closing
  const folder = folderInfo.folder
  const toast = useToast()
  const [info, setInfo] = useState<ClosingInfo | null>(null)
  const [problem, setProblem] = useState('')
  const [remove, setRemove] = useState(false)
  const [working, setWorking] = useState(false)
  const locked = busy || working
  const validated = !!session.closing.validatedAt
  const ready = !!session.docs.ENDING?.approvedAt && !!session.docs.TESTING?.approvedAt

  // biome-ignore lint/correctness/useExhaustiveDependencies: le differenze si rileggono a ogni salvataggio
  useEffect(() => {
    let alive = true
    api.info(folder, session.id).then(
      (next) => alive && setInfo(next),
      (e) => alive && toast('error', cleanError(e)),
    )
    return () => {
      alive = false
    }
  }, [folder, session.id, session.updatedAt])

  const act = async (task: () => Promise<void>) => {
    setWorking(true)
    try {
      for (const flush of flushers) await flush()
      await task()
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setWorking(false)
    }
  }

  const finish = async () => {
    const pending = (['CLAUDE', 'README'] as const).filter((n) => !session.closing.docs[n])
    const ok = await askConfirm({
      title: 'Concludere il planning?',
      text: [
        pending.length ? `Non hai deciso su ${pending.map((n) => `${n}.md`).join(' e ')}: resta com’è.` : '',
        remove
          ? 'PLAN.md e TODO.md vengono tolti dalla cartella; ne resta una copia in .devhub/planning/archive.'
          : '',
        'La sessione va in archivio.',
      ]
        .filter(Boolean)
        .join(' '),
      confirmLabel: 'Concludi',
      danger: remove,
    })
    if (!ok) return
    await act(async () => {
      await api.finish(folder, session.id, remove)
      toast('success', 'Planning concluso.')
      onFinished()
    })
  }

  const shared = { ...props, busy: locked }
  return (
    <div className="max-w-4xl space-y-4">
      <Outcome session={session} info={info} />
      <Report {...shared} name="ENDING" />
      <Report {...shared} name="TESTING" />
      {ready && !validated && (
        <section aria-label="Validazione" className="space-y-3 border border-amber-400/40 p-3 text-sm">
          <h3 className="font-medium text-slate-100">Verifica con i passi di TESTING.md</h3>
          <button
            type="button"
            className={btnPrimary}
            disabled={locked}
            onClick={() => void act(async () => keep(await api.validate(folder, session.id)))}
          >
            <Check size={14} /> I test sono andati bene
          </button>
          <textarea
            aria-label="Problema trovato"
            className={`${field} min-h-16 resize-y`}
            maxLength={4000}
            placeholder="Qualcosa non va? Cosa hai fatto, cosa succede, cosa ti aspettavi."
            value={problem}
            onChange={(e) => setProblem(e.target.value)}
          />
          <button
            type="button"
            className={btnSecondary}
            disabled={locked || !problem.trim()}
            onClick={() => void act(async () => keep(await api.reportProblem(folder, session.id, problem)))}
          >
            <RotateCcw size={14} /> Aggiungi un task e torna all’esecuzione
          </button>
        </section>
      )}
      {validated && info && (
        <>
          {(['CLAUDE', 'README'] as const).map((name) => (
            <ContextUpdate
              key={name}
              {...shared}
              name={name}
              info={info}
              skip={() => void act(async () => keep(await api.skip(folder, session.id, name)))}
            />
          ))}
          <section aria-label="Concludi" className="space-y-3 border border-emerald-400/50 p-3 text-sm">
            <label className="flex items-center gap-2 text-slate-300">
              <input type="checkbox" checked={remove} onChange={(e) => setRemove(e.target.checked)} />
              Rimuovi PLAN.md e TODO.md dalla cartella
            </label>
            <button type="button" className={btnPrimary} disabled={locked} onClick={() => void finish()}>
              <Flag size={14} /> Concludi e ricomincia
            </button>
          </section>
        </>
      )}
    </div>
  )
}
