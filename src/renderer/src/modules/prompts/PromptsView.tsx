import { newDoc, newPrompt } from '@shared/factories'
import type { PromptContextResult, PromptContextSource, PromptRunResult, PromptStep } from '@shared/prompt-ai'
import {
  extractVariables,
  fillVariables,
  PROMPT_KIND_LABEL,
  PROMPT_KIND_LIST,
  PROMPT_TEXT_MAX,
  promptTitle,
  variableWarnings,
} from '@shared/prompts'
import { matchesSearch } from '@shared/tags'
import type { Prompt, PromptKind } from '@shared/types'
import { useAtom, useAtomValue } from 'jotai'
import { Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { TagInput } from '../../components/tags'
import {
  askConfirm,
  btnPrimary,
  btnSecondary,
  field,
  ListRow,
  listBox,
  Modal,
  useToast,
} from '../../components/ui'
import { useAutosave } from '../../lib/useAutosave'
import { docsAtom, focusPromptAtom, notesAtom, tasksAtom } from '../../store/atoms'
import { usePrompts } from '../../store/codeApi'

const pickPlaceholder = 'Scegli un prompt o creane uno nuovo.'

/** Sezione Prompt: libreria, editor con variabili, prova con il modello delle impostazioni, miglioramento ed esportazione. */
export function PromptsView() {
  const { prompts, save, trash } = usePrompts()
  const [focus, setFocus] = useAtom(focusPromptAtom)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [generating, setGenerating] = useState(false)

  useEffect(() => {
    if (focus) {
      setSelectedId(focus)
      setFocus(null)
    }
  }, [focus, setFocus])

  const visible = prompts.filter((p) => matchesSearch(query, [promptTitle(p), p.text], p.tags))
  const selected = prompts.find((p) => p.id === selectedId) ?? null

  return (
    <div className="grid h-full min-h-0 grid-cols-[16rem_minmax(0,1fr)_24rem] gap-4 px-6 py-5">
      <aside className="flex min-h-0 flex-col gap-3 border-slate-800 border-r pr-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-semibold text-slate-100 text-lg">Prompt</h1>
          <button type="button" className={btnPrimary} onClick={() => setGenerating(true)}>
            <Plus size={15} /> Nuovo
          </button>
        </div>
        <input
          className={field}
          placeholder="Cerca (anche #tag)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <ul className={`min-h-0 flex-1 overflow-y-auto ${listBox}`}>
          {visible.map((p) => (
            <ListRow
              key={p.id}
              active={p.id === selectedId}
              title={promptTitle(p)}
              subtitle={PROMPT_KIND_LABEL[p.kind]}
              onSelect={() => setSelectedId(p.id)}
              onDelete={() => {
                void askConfirm({
                  title: 'Eliminare il prompt?',
                  text: 'Il prompt va nel cestino e puoi ripristinarlo da lì.',
                  confirmLabel: 'Sposta nel cestino',
                  danger: true,
                }).then(async (ok) => {
                  if (!ok) return
                  await trash(p)
                  if (p.id === selectedId) setSelectedId(null)
                })
              }}
            />
          ))}
          {visible.length === 0 && <li className="px-3 py-2 text-slate-500 text-sm">Nessun prompt.</li>}
        </ul>
      </aside>

      <section className="min-h-0 overflow-y-auto">
        {selected ? (
          <PromptEditor key={selected.id} prompt={selected} onDelete={() => setSelectedId(null)} />
        ) : (
          <p className="text-slate-500 text-sm">{pickPlaceholder}</p>
        )}
      </section>

      <aside className="min-h-0 overflow-y-auto border-slate-800 border-l pl-4">
        {selected && <PromptTestPanel key={`t-${selected.id}`} prompt={selected} />}
      </aside>

      {generating && (
        <GenerateModal
          onClose={() => setGenerating(false)}
          onCreate={async (draft) => {
            const saved = await save(
              newPrompt({
                title: draft.title,
                text: draft.text,
                variables: draft.variables,
                kind: draft.kind,
              }),
            )
            setSelectedId(saved.id)
            setGenerating(false)
          }}
        />
      )}
    </div>
  )
}

/** Editor del testo: titolo, tipo, tag, testo con avvisi sulle variabili. Salvataggio automatico. */
function PromptEditor({ prompt, onDelete }: { prompt: Prompt; onDelete: () => void }) {
  const { save, trash } = usePrompts()
  const toast = useToast()
  const { local, update } = useAutosave(
    prompt,
    (p) => save(p),
    () => toast('error', 'Salvataggio del prompt non riuscito.'),
  )
  const scan = extractVariables(local.text)
  const warnings = variableWarnings(local.text, local.variables)

  return (
    <div className="space-y-4">
      <input
        className={`${field} w-full`}
        placeholder="Titolo"
        value={local.title}
        onChange={(e) => update({ title: e.target.value })}
      />
      <div className="flex items-center gap-2">
        <select
          className={field}
          value={local.kind}
          onChange={(e) => update({ kind: e.target.value as PromptKind })}
        >
          {PROMPT_KIND_LIST.map((k) => (
            <option key={k} value={k}>
              {PROMPT_KIND_LABEL[k]}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={btnSecondary}
          onClick={() => {
            void trash(local).then(onDelete)
          }}
        >
          Cestino
        </button>
      </div>
      <TagInput tags={local.tags} onChange={(tags) => update({ tags })} label="Tag" />
      <textarea
        className={`${field} min-h-72 w-full font-mono text-sm`}
        placeholder="Scrivi il prompt. Usa {{nome}} per le parti variabili."
        maxLength={PROMPT_TEXT_MAX}
        value={local.text}
        onChange={(e) => {
          const names = extractVariables(e.target.value).names
          update({ text: e.target.value, variables: names })
        }}
      />
      <p className="text-slate-500 text-xs">
        Variabili: {scan.names.length > 0 ? scan.names.map((n) => `{{${n}}}`).join(', ') : 'nessuna'}
      </p>
      {warnings.length > 0 && (
        <ul className="space-y-1 text-amber-300 text-sm">
          {warnings.map((w) => (
            <li key={w}>• {w}</li>
          ))}
        </ul>
      )}
      <button
        type="button"
        className={btnSecondary}
        onClick={() => {
          void askConfirm({
            title: 'Eliminare il prompt?',
            text: 'Il prompt va nel cestino e puoi ripristinarlo da lì.',
            confirmLabel: 'Sposta nel cestino',
            danger: true,
          }).then((ok) => {
            if (ok) void trash(local).then(onDelete)
          })
        }}
      >
        Sposta nel cestino
      </button>
    </div>
  )
}

/** Variabili da compilare, prova con il modello delle impostazioni, miglioramento ed esportazione. */
function PromptTestPanel({ prompt }: { prompt: Prompt }) {
  const { save } = usePrompts()
  const toast = useToast()
  const [values, setValues] = useState<Record<string, string>>({})
  const [contextFor, setContextFor] = useState<string | null>(null)
  const [result, setResult] = useState<PromptRunResult | null>(null)
  const [running, setRunning] = useState(false)
  const runId = useRef(0)
  const [feedback, setFeedback] = useState('')
  const [proposal, setProposal] = useState<{ text: string; variables: string[] } | null>(null)
  const [previous, setPrevious] = useState<{ text: string; variables: string[] } | null>(null)
  const [busy, setBusy] = useState(false)

  const filled = fillVariables(prompt.text, values)
  const missing = filled.missing

  const run = async () => {
    if (missing.length > 0) return toast('error', `Compila: ${missing.map((m) => `{{${m}}}`).join(', ')}`)
    const current = ++runId.current
    setRunning(true)
    setResult(null)
    try {
      const out = await window.desktop.prompts.run({ text: filled.text })
      if (current === runId.current) setResult(out)
    } catch (error) {
      toast('error', error instanceof Error ? error.message : 'Prova non riuscita.')
    } finally {
      if (current === runId.current) setRunning(false)
    }
  }

  /** Annulla: il risultato in arrivo viene ignorato (la chiamata all'AI non si interrompe). */
  const cancel = () => {
    runId.current++
    setRunning(false)
  }

  const improve = async () => {
    setBusy(true)
    try {
      setProposal(await window.desktop.prompts.improve({ text: prompt.text, feedback }))
    } catch (error) {
      toast('error', error instanceof Error ? error.message : 'Miglioramento non riuscito.')
    } finally {
      setBusy(false)
    }
  }

  const apply = () => {
    if (!proposal) return
    setPrevious({ text: prompt.text, variables: prompt.variables })
    void save({
      ...prompt,
      text: proposal.text,
      variables: proposal.variables,
      updatedAt: new Date().toISOString(),
    })
    setProposal(null)
    setFeedback('')
  }

  const undo = () => {
    if (!previous) return
    void save({
      ...prompt,
      text: previous.text,
      variables: previous.variables,
      updatedAt: new Date().toISOString(),
    })
    setPrevious(null)
  }

  const copy = async (text: string, label: string) => {
    await navigator.clipboard.writeText(text)
    toast('info', `${label} copiato.`)
  }

  const asDocument = async () => {
    const doc = newDoc({
      title: promptTitle(prompt),
      content: filled.text,
      tags: ['prompt'],
    })
    await window.desktop.documents.save(doc)
    toast('info', 'Salvato come documento con tag «prompt».')
  }

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <h2 className="font-medium text-slate-200 text-sm">Variabili</h2>
        {prompt.variables.length === 0 && <p className="text-slate-500 text-sm">Nessuna variabile.</p>}
        {prompt.variables.map((name) => (
          <div key={name} className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-slate-400 text-xs" htmlFor={`v-${name}`}>
                {`{{${name}}}`}
              </label>
              <button
                type="button"
                className="text-slate-400 text-xs hover:text-slate-100"
                onClick={() => setContextFor(name)}
              >
                Inserisci dato…
              </button>
            </div>
            <textarea
              id={`v-${name}`}
              className={`${field} w-full text-sm`}
              rows={2}
              value={values[name] ?? ''}
              onChange={(e) => setValues((v) => ({ ...v, [name]: e.target.value }))}
            />
          </div>
        ))}
        {missing.length > 0 && <p className="text-amber-300 text-xs">Mancano: {missing.join(', ')}</p>}
      </div>

      <div className="space-y-2">
        <h2 className="font-medium text-slate-200 text-sm">Prova</h2>
        <div className="flex gap-2">
          <button type="button" className={btnPrimary} onClick={() => void run()} disabled={running}>
            {running ? 'In corso…' : 'Esegui'}
          </button>
          {running && (
            <button type="button" className={btnSecondary} onClick={cancel}>
              Annulla
            </button>
          )}
        </div>
        {result && (
          <div className="space-y-2">
            <pre className="max-h-80 overflow-auto whitespace-pre-wrap border-slate-800 border p-3 text-slate-200 text-sm">
              {result.text}
            </pre>
            <p className="text-slate-500 text-xs">
              {result.model} · token in {result.inputTokens} / out {result.outputTokens}
            </p>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <h2 className="font-medium text-slate-200 text-sm">Migliora</h2>
        <textarea
          className={`${field} w-full text-sm`}
          rows={3}
          placeholder="Cosa cambiare? Es.: più breve, più rigido sul formato…"
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
        />
        <div className="flex gap-2">
          <button
            type="button"
            className={btnSecondary}
            onClick={() => void improve()}
            disabled={busy || !feedback.trim()}
          >
            {busy ? 'Attendi…' : 'Proponi versione'}
          </button>
          {previous && (
            <button type="button" className={btnSecondary} onClick={undo}>
              Annulla ultima modifica
            </button>
          )}
        </div>
        {proposal && (
          <div className="space-y-2">
            <pre className="max-h-60 overflow-auto whitespace-pre-wrap border-slate-800 border p-3 text-slate-200 text-xs">
              {proposal.text}
            </pre>
            <div className="flex gap-2">
              <button type="button" className={btnPrimary} onClick={apply}>
                Applica
              </button>
              <button type="button" className={btnSecondary} onClick={() => setProposal(null)}>
                Scarta
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <h2 className="font-medium text-slate-200 text-sm">Esporta</h2>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnSecondary} onClick={() => void copy(filled.text, 'Testo')}>
            Copia testo
          </button>
          <button
            type="button"
            className={btnSecondary}
            onClick={() => void copy(`# ${promptTitle(prompt)}\n\n${filled.text}\n`, 'Markdown')}
          >
            Copia Markdown
          </button>
          <button type="button" className={btnSecondary} onClick={() => void asDocument()}>
            Salva come documento
          </button>
        </div>
      </div>

      {contextFor && (
        <ContextModal
          onClose={() => setContextFor(null)}
          onPick={(out) => {
            setValues((v) => ({ ...v, [contextFor]: out.text }))
            setContextFor(null)
          }}
        />
      )}
    </div>
  )
}

const KIND_ORDER: PromptKind[] = ['review', 'estimate', 'email', 'document', 'debug', 'summary', 'other']

/** Generatore: obiettivo → (eventuali domande) → bozza con sezioni XML. Nulla si salva finché non si conferma. */
function GenerateModal({
  onClose,
  onCreate,
}: {
  onClose: () => void
  onCreate: (draft: { title: string; text: string; variables: string[]; kind: PromptKind }) => Promise<void>
}) {
  const toast = useToast()
  const [kind, setKind] = useState<PromptKind>('other')
  const [goal, setGoal] = useState('')
  const [step, setStep] = useState<PromptStep | null>(null)
  const [answers, setAnswers] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  const call = async (fn: () => Promise<PromptStep>) => {
    setBusy(true)
    try {
      const out = await fn()
      setStep(out)
      if (out.kind === 'questions') setAnswers(out.questions.map(() => ''))
    } catch (error) {
      toast('error', error instanceof Error ? error.message : 'Generazione non riuscita.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Nuovo prompt" onClose={onClose} wide>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {KIND_ORDER.map((k) => (
            <button
              key={k}
              type="button"
              className={`px-3 py-1 text-sm ${kind === k ? 'bg-slate-700 text-slate-100' : 'text-slate-400 hover:bg-slate-900'}`}
              onClick={() => setKind(k)}
            >
              {PROMPT_KIND_LABEL[k]}
            </button>
          ))}
        </div>
        <textarea
          className={`${field} w-full`}
          rows={4}
          maxLength={4000}
          placeholder="Descrivi cosa vuoi ottenere dal prompt"
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
        />
        {!step && (
          <button
            type="button"
            className={btnPrimary}
            disabled={busy || !goal.trim()}
            onClick={() => void call(() => window.desktop.prompts.generate({ kind, goal }))}
          >
            {busy ? 'Attendi…' : 'Avanti'}
          </button>
        )}
        {step?.kind === 'questions' && (
          <div className="space-y-3">
            {step.questions.map((q, i) => (
              <div key={q} className="space-y-1">
                <p className="text-slate-300 text-sm">{q}</p>
                <input
                  className={`${field} w-full`}
                  value={answers[i] ?? ''}
                  onChange={(e) => setAnswers((all) => all.map((a, j) => (j === i ? e.target.value : a)))}
                />
              </div>
            ))}
            <button
              type="button"
              className={btnPrimary}
              disabled={busy}
              onClick={() =>
                void call(() =>
                  window.desktop.prompts.answer({
                    kind,
                    goal,
                    questions: step.questions,
                    answers,
                  }),
                )
              }
            >
              Crea prompt
            </button>
          </div>
        )}
        {step?.kind === 'draft' && (
          <div className="space-y-3">
            <p className="text-slate-300 text-sm">{step.title}</p>
            <pre className="max-h-80 overflow-auto whitespace-pre-wrap border-slate-800 border p-3 text-slate-200 text-sm">
              {step.text}
            </pre>
            <button
              type="button"
              className={btnPrimary}
              onClick={() =>
                void onCreate({ title: step.title, text: step.text, variables: step.variables, kind })
              }
            >
              Salva nella libreria
            </button>
          </div>
        )}
      </div>
    </Modal>
  )
}

type ContextTab = PromptContextSource

/** Dato da inserire in una variabile: attività, nota, documento o diff di una repo. L'anteprima mostra cosa parte. */
function ContextModal({
  onClose,
  onPick,
}: {
  onClose: () => void
  onPick: (out: PromptContextResult) => void
}) {
  const tasks = useAtomValue(tasksAtom).filter((t) => !t.deletedAt)
  const notes = useAtomValue(notesAtom).filter((n) => !n.deletedAt)
  const docs = useAtomValue(docsAtom).filter((d) => !d.deletedAt)
  const toast = useToast()
  const [tab, setTab] = useState<ContextTab>('task')
  const [repos, setRepos] = useState<{ id: string; name: string }[]>([])
  const [preview, setPreview] = useState<PromptContextResult | null>(null)

  useEffect(() => {
    void window.desktop.git.repos.list().then((list) => {
      if (Array.isArray(list)) setRepos(list.map((r) => ({ id: r.id, name: r.name })))
    })
  }, [])

  const load = async (request: Parameters<typeof window.desktop.prompts.context>[0]) => {
    try {
      setPreview(await window.desktop.prompts.context(request))
    } catch (error) {
      toast('error', error instanceof Error ? error.message : 'Dato non disponibile.')
    }
  }

  const items: { key: string; label: string; run: () => Promise<void> }[] = []
  if (tab === 'task')
    for (const t of tasks)
      items.push({
        key: t.id,
        label: t.title,
        run: () => load({ source: 'task', text: `${t.title}\n\n${t.description}` }),
      })
  if (tab === 'note')
    for (const n of notes)
      items.push({
        key: n.id,
        label: n.title,
        run: () => load({ source: 'note', text: `${n.title}\n\n${n.content}` }),
      })
  if (tab === 'document')
    for (const d of docs)
      items.push({
        key: d.id,
        label: d.title,
        run: () => load({ source: 'document', text: `${d.title}\n\n${d.content}` }),
      })
  if (tab === 'diff')
    for (const r of repos)
      items.push({ key: r.id, label: r.name, run: () => load({ source: 'diff', repoId: r.id }) })

  const tabs: { id: ContextTab; label: string }[] = [
    { id: 'task', label: 'Attività' },
    { id: 'note', label: 'Note' },
    { id: 'document', label: 'Documenti' },
    { id: 'diff', label: 'Diff Git' },
  ]

  return (
    <Modal title="Inserisci dato" onClose={onClose} xl>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
        {!preview && (
          <>
            <div className="flex gap-2">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`px-3 py-1 text-sm ${tab === t.id ? 'bg-slate-700 text-slate-100' : 'text-slate-400 hover:bg-slate-900'}`}
                  onClick={() => setTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <ul className="max-h-96 space-y-1 overflow-y-auto">
              {items.map((it) => (
                <li key={it.key}>
                  <button
                    type="button"
                    className="w-full px-3 py-2 text-left text-slate-300 text-sm hover:bg-slate-900"
                    onClick={() => void it.run()}
                  >
                    {it.label}
                  </button>
                </li>
              ))}
              {items.length === 0 && <li className="text-slate-500 text-sm">Nessun elemento.</li>}
            </ul>
          </>
        )}
        {preview && (
          <div className="space-y-3">
            <p className="text-slate-400 text-sm">Cosa verrà inserito (dati personali oscurati):</p>
            <pre className="max-h-96 overflow-auto whitespace-pre-wrap border-slate-800 border p-3 text-slate-200 text-xs">
              {preview.text}
            </pre>
            {preview.excluded.length > 0 && (
              <div className="text-amber-300 text-xs">
                <p>File esclusi:</p>
                <ul>
                  {preview.excluded.map((e) => (
                    <li key={e}>• {e}</li>
                  ))}
                </ul>
              </div>
            )}
            {preview.truncated && <p className="text-amber-300 text-xs">Testo troncato al limite.</p>}
            <div className="flex gap-2">
              <button type="button" className={btnPrimary} onClick={() => onPick(preview)}>
                Inserisci
              </button>
              <button type="button" className={btnSecondary} onClick={() => setPreview(null)}>
                Indietro
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
