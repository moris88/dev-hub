import {
  checkWorkflow,
  isWorkflowName,
  type TemplatePm,
  WORKFLOW_DIR,
  WORKFLOW_TEMPLATES,
} from '@shared/git-actions'
import { MAX_AI_REQUEST } from '@shared/git-actions-ai'
import { FilePlus, Loader2, PlayCircle, RefreshCw, Save, Sparkles, Undo2, Workflow } from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CodeEditor } from '../../components/CodeEditor'
import {
  askConfirm,
  btnPrimary,
  btnSecondary,
  chip,
  Empty,
  field,
  fieldFixed,
  Tabs,
  useToast,
} from '../../components/ui'
import { ActionsRuns } from './ActionsRuns'
import { GithubGate } from './GithubGate'
import { cleanError } from './HistoryTab'

/** Scheda «Actions»: i workflow della repo (file locali) e le loro esecuzioni su GitHub. */
export function ActionsTab({
  repoId,
  branch,
  branches,
  onChanged,
}: {
  repoId: string
  branch: string
  branches: string[]
  onChanged: () => void | Promise<void>
}) {
  const [view, setView] = useState<'files' | 'runs'>('runs')
  const [dirty, setDirty] = useState(false)

  const change = async (next: 'files' | 'runs') => {
    if (next === view) return
    const ok =
      !dirty ||
      (await askConfirm({
        title: 'Scartare le modifiche?',
        text: 'Il workflow aperto non è salvato.',
        confirmLabel: 'Scarta',
        danger: true,
      }))
    if (!ok) return
    setDirty(false)
    setView(next)
  }

  return (
    <div className="flex flex-col gap-3">
      <Tabs
        inline
        label="Vista delle Actions"
        value={view}
        onChange={(v) => void change(v)}
        tabs={[
          { id: 'files', icon: Workflow, label: 'Workflow' },
          { id: 'runs', icon: PlayCircle, label: 'Esecuzioni' },
        ]}
      />
      {view === 'files' ? (
        <WorkflowFiles repoId={repoId} branches={branches} onDirty={setDirty} onChanged={onChanged} />
      ) : (
        <GithubGate repoId={repoId}>
          {() => <ActionsRuns repoId={repoId} branch={branch} branches={branches} />}
        </GithubGate>
      )}
    </div>
  )
}

function WorkflowFiles({
  repoId,
  branches,
  onDirty,
  onChanged,
}: {
  repoId: string
  branches: string[]
  onDirty: (dirty: boolean) => void
  onChanged: () => void | Promise<void>
}) {
  const toast = useToast()
  const [files, setFiles] = useState<string[] | null>(null)
  const [selected, setSelected] = useState('')
  /** Testo su disco; null = file nuovo, non ancora salvato. */
  const [saved, setSaved] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [template, setTemplate] = useState((WORKFLOW_TEMPLATES[0] as (typeof WORKFLOW_TEMPLATES)[number]).id)
  const [name, setName] = useState('')
  const [pm, setPm] = useState<TemplatePm>('npm')
  const [error, setError] = useState('')
  const latest = useRef('')
  const [request, setRequest] = useState('')
  const [writing, setWriting] = useState(false)
  /** Ciò che l'AI ha appena sostituito, per poterci tornare. */
  const [ai, setAi] = useState<{
    file: string
    before: string
    notes: string
  } | null>(null)

  const draftRef = useRef('')
  draftRef.current = draft

  const dirty = !!selected && draft !== (saved ?? '')
  useEffect(() => onDirty(dirty), [dirty, onDirty])
  const issues = useMemo(() => (selected ? checkWorkflow(draft) : []), [selected, draft])

  const open = useCallback(
    async (file: string) => {
      latest.current = file
      setError('')
      try {
        const content = await window.desktop.git.workflows.read(repoId, file)
        if (latest.current !== file) return
        setSelected(file)
        setSaved(content)
        setDraft(content ?? '')
      } catch (e) {
        setError(cleanError(e))
      }
    },
    [repoId],
  )

  const list = useCallback(async () => {
    try {
      const next = await window.desktop.git.workflows.list(repoId)
      setFiles(next)
      return next
    } catch (e) {
      setError(cleanError(e))
      setFiles([])
      return []
    }
  }, [repoId])

  useEffect(() => {
    void list().then((found) => {
      if (found[0] && !latest.current) void open(found[0])
    })
  }, [list, open])
  useEffect(() => {
    // il gestore dei pacchetti serve solo ai modelli: senza package.json resta npm
    window.desktop.git.packages
      .info(repoId)
      .then((i) => setPm(i.pm as TemplatePm))
      .catch(() => undefined)
  }, [repoId])

  const canLeave = async () =>
    !dirty ||
    (await askConfirm({
      title: 'Scartare le modifiche?',
      text: `Le modifiche a ${selected} non sono salvate.`,
      confirmLabel: 'Scarta',
      danger: true,
    }))

  const select = async (file: string) => {
    if (file !== selected && (await canLeave())) await open(file)
  }

  const chosen = WORKFLOW_TEMPLATES.find((t) => t.id === template) ?? WORKFLOW_TEMPLATES[0]

  const create = async (e: FormEvent) => {
    e.preventDefault()
    if (!chosen) return
    const file = name.trim() || chosen.file
    if (!isWorkflowName(file)) {
      toast('error', 'Il nome deve essere semplice e finire con .yml o .yaml.')
      return
    }
    if (files?.includes(file)) {
      toast('error', `${file} esiste già: scegli un altro nome.`)
      return
    }
    if (!(await canLeave())) return
    const main = branches.find((b) => b === 'main' || b === 'master') ?? 'main'
    latest.current = file
    setSelected(file)
    setSaved(null)
    setDraft(chosen.content(pm, main))
    setName('')
  }

  const askAi = async (target: 'new' | 'open') => {
    if (!request.trim() || writing) return
    let file = selected
    if (target === 'new') {
      file = name.trim() || 'ai.yml'
      for (let n = 2; !name.trim() && files?.includes(file); n++) file = `ai-${n}.yml`
      if (!isWorkflowName(file)) {
        toast('error', 'Il nome deve essere semplice e finire con .yml o .yaml.')
        return
      }
      if (files?.includes(file)) {
        toast('error', `${file} esiste già: scegli un altro nome o modificalo.`)
        return
      }
      if (!(await canLeave())) return
    }
    const existing = target === 'open' ? draft : ''
    const start = { file: latest.current, draft: draftRef.current }
    setWriting(true)
    try {
      const out = await window.desktop.git.workflows.generate(repoId, {
        request,
        file,
        existing,
      })
      // se nel frattempo si è cambiato file o scritto altro, non si sovrascrive niente
      if (latest.current !== start.file || draftRef.current !== start.draft) {
        toast('info', 'Hai modificato l’editor durante l’attesa: il testo dell’AI è stato scartato.')
        return
      }
      if (target === 'new') {
        latest.current = file
        setSelected(file)
        setSaved(null)
        setName('')
      }
      setDraft(out.content)
      setAi({ file, before: existing, notes: out.notes })
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setWriting(false)
    }
  }

  const save = async () => {
    if (issues.some((i) => i.severity === 'error')) {
      const ok = await askConfirm({
        title: 'Salvare con errori?',
        text: 'GitHub non eseguirà il workflow finché non sono corretti.',
        confirmLabel: 'Salva comunque',
      })
      if (!ok) return
    }
    try {
      await window.desktop.git.workflows.save(repoId, selected, draft, saved)
      setAi(null)
      toast('success', `${selected} salvato. Fai commit e push perché GitHub lo usi.`)
      await list()
      await open(selected)
      await onChanged()
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  if (!files) return <p className="text-slate-500 text-sm">Cerco i workflow…</p>
  const shown = selected && !files.includes(selected) ? [...files, selected] : files

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {shown.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={f === selected}
            className={`${chip(f === selected)} font-mono`}
            onClick={() => void select(f)}
          >
            {f}
          </button>
        ))}
      </div>
      <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => void create(e)}>
        <select
          aria-label="Modello del workflow"
          className={fieldFixed}
          value={template}
          onChange={(e) => setTemplate(e.target.value)}
        >
          {WORKFLOW_TEMPLATES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
        <input
          aria-label="Nome del nuovo workflow"
          className={`${fieldFixed} w-56 font-mono`}
          placeholder={chosen?.file}
          spellCheck={false}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" className={btnSecondary}>
          <FilePlus size={14} /> Nuovo workflow
        </button>
      </form>
      <section aria-label="Workflow con l’AI" className="space-y-2 border border-slate-800 p-3">
        <textarea
          aria-label="Richiesta per l’AI"
          className={`${field} min-h-16 resize-y`}
          maxLength={MAX_AI_REQUEST}
          placeholder="Es. a ogni push su main esegui test e build, e pubblica la cartella dist"
          value={request}
          onChange={(e) => setRequest(e.target.value)}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={btnSecondary}
            disabled={!request.trim() || writing}
            onClick={() => void askAi('new')}
          >
            {writing ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />} Crea con l’AI
          </button>
          {selected && (
            <button
              type="button"
              className={btnSecondary}
              disabled={!request.trim() || writing}
              onClick={() => void askAi('open')}
            >
              <Sparkles size={14} /> Modifica {selected} con l’AI
            </button>
          )}
          <span className="text-slate-500 text-xs">
            Partono la richiesta, i nomi dei file, il package.json ridotto e, se lo modifichi, il workflow.
          </span>
        </div>
        {ai && ai.file === selected && (
          <div role="status" className="space-y-2 text-sm">
            <p className="text-amber-300">Testo scritto dall’AI: rileggilo prima di salvare.</p>
            {ai.notes && <p className="whitespace-pre-wrap text-slate-300">{ai.notes}</p>}
            {ai.before && (
              <button
                type="button"
                className={btnSecondary}
                onClick={() => {
                  setDraft(ai.before)
                  setAi(null)
                }}
              >
                <Undo2 size={14} /> Torna al testo di prima
              </button>
            )}
          </div>
        )}
      </section>
      {error && (
        <p role="alert" className="text-amber-300 text-sm">
          {error}
        </p>
      )}

      {!selected ? (
        <Empty>Nessun workflow in {WORKFLOW_DIR}: creane uno da un modello.</Empty>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <code className="text-slate-400 text-xs">
              {WORKFLOW_DIR}/{selected}
              {saved === null ? ' (nuovo)' : ''}
            </code>
            <span className="ml-auto flex gap-2">
              {saved !== null && (
                <button
                  type="button"
                  className={btnSecondary}
                  onClick={() => void canLeave().then((ok) => (ok ? open(selected) : undefined))}
                >
                  <RefreshCw size={14} /> Ricarica
                </button>
              )}
              <button
                type="button"
                className={btnPrimary}
                disabled={!dirty && saved !== null}
                onClick={() => void save()}
              >
                <Save size={14} /> Salva
              </button>
            </span>
          </div>
          <div className="flex h-96 shrink-0 border border-slate-800 bg-slate-950">
            <CodeEditor
              language="yaml"
              ariaLabel={`Contenuto di ${selected}`}
              value={draft}
              onChange={setDraft}
            />
          </div>
          {issues.length === 0 ? (
            <p role="status" className="text-green-300 text-sm">
              Nessun problema trovato.
            </p>
          ) : (
            <ul aria-label="Problemi del workflow" className="space-y-1 text-sm">
              {issues.map((i) => (
                <li
                  key={`${i.line}:${i.column}:${i.message}`}
                  className={i.severity === 'error' ? 'text-red-300' : 'text-amber-300'}
                >
                  {i.line ? `Riga ${i.line}${i.column ? `, colonna ${i.column}` : ''}: ` : ''}
                  {i.message}
                </li>
              ))}
            </ul>
          )}
          <p className="text-slate-500 text-xs">
            Il controllo riguarda sintassi e struttura di base: nomi e parametri delle action li verifica
            GitHub.
          </p>
        </>
      )}
    </div>
  )
}
