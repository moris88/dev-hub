import {
  type ActionsJob,
  type ActionsRun,
  type ActionsWorkflow,
  type DispatchInput,
  dispatchInfo,
  duration,
  isActive,
  type JobLog,
  type RunControl,
  type RunTone,
  runState,
} from '@shared/git-actions'
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Loader2,
  MinusCircle,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Square,
  XCircle,
} from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import {
  askConfirm,
  btnPrimary,
  btnSecondary,
  chip,
  Empty,
  field,
  fieldFixed,
  listItem,
  SectionTitle,
  useToast,
} from '../../components/ui'
import { JobsSkeleton, RunProgress } from './ActionsProgress'
import { cleanError } from './HistoryTab'
import { JobDiagnosis } from './JobDiagnosis'

/** Ogni quanto si richiede lo stato mentre c'è qualcosa in corso. */
export const RUNS_POLL_MS = 8000

const TONE: Record<RunTone, string> = {
  ok: 'text-green-300',
  fail: 'text-red-300',
  run: 'text-amber-300',
  skip: 'text-slate-400',
}

/** Icona per tono; «In corso» usa lo spinner, quindi qui non compare. */
const TONE_ICON: Record<RunTone, typeof Clock> = {
  ok: CheckCircle2,
  fail: XCircle,
  run: Clock,
  skip: MinusCircle,
}

function State({ status, conclusion }: { status: string; conclusion: string }) {
  const s = runState(status, conclusion)
  const Icon = TONE_ICON[s.tone]
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 font-medium text-xs ${TONE[s.tone]}`}>
      {status === 'in_progress' ? (
        <Loader2 size={12} className="animate-spin" aria-hidden="true" />
      ) : (
        <Icon size={12} aria-hidden="true" />
      )}
      {s.label}
    </span>
  )
}

export function ActionsRuns({
  repoId,
  branch,
  branches,
}: {
  repoId: string
  branch: string
  branches: string[]
}) {
  const toast = useToast()
  const [workflows, setWorkflows] = useState<ActionsWorkflow[]>([])
  const [workflowId, setWorkflowId] = useState(0)
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(1)
  const [runs, setRuns] = useState<{ items: ActionsRun[]; hasMore: boolean } | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [jobs, setJobs] = useState<ActionsJob[] | null>(null)
  const [log, setLog] = useState<{ job: ActionsJob; data: JobLog | null } | null>(null)
  const [explaining, setExplaining] = useState<ActionsJob | null>(null)
  const [error, setError] = useState('')
  const wanted = useRef('')
  const run = runs?.items.find((r) => r.id === selected) ?? null

  const loadRuns = useCallback(async () => {
    const key = `${workflowId}|${filter}|${page}`
    wanted.current = key
    try {
      const next = await window.desktop.git.github.actions.runs(repoId, {
        workflowId: workflowId || undefined,
        branch: filter || undefined,
        page,
      })
      if (wanted.current !== key) return
      setRuns(next)
      setError('')
    } catch (e) {
      if (wanted.current === key) setError(cleanError(e))
    }
  }, [repoId, workflowId, filter, page])

  const selectedRef = useRef<number | null>(null)
  const loadJobs = useCallback(
    async (runId: number) => {
      try {
        const next = await window.desktop.git.github.actions.jobs(repoId, runId)
        if (selectedRef.current === runId) setJobs(next)
      } catch (e) {
        if (selectedRef.current === runId) setError(cleanError(e))
      }
    },
    [repoId],
  )

  useEffect(() => {
    window.desktop.git.github.actions
      .workflows(repoId)
      .then(setWorkflows)
      .catch((e) => setError(cleanError(e)))
  }, [repoId])
  useEffect(() => {
    setRuns(null)
    void loadRuns()
  }, [loadRuns])

  const active = !!runs?.items.some((r) => isActive(r.status)) || !!jobs?.some((j) => isActive(j.status))
  useEffect(() => {
    if (!active) return
    const timer = setTimeout(() => {
      void loadRuns()
      if (selectedRef.current) void loadJobs(selectedRef.current)
    }, RUNS_POLL_MS)
    return () => clearTimeout(timer)
  })

  const select = (r: ActionsRun) => {
    selectedRef.current = r.id
    setSelected(r.id)
    setJobs(null)
    setLog(null)
    setExplaining(null)
    void loadJobs(r.id)
  }

  const refresh = async () => {
    await loadRuns()
    if (selectedRef.current) await loadJobs(selectedRef.current)
  }

  const control = async (r: ActionsRun, action: RunControl) => {
    const label =
      action === 'cancel' ? 'Annullare' : action === 'rerun' ? 'Rilanciare' : 'Rilanciare i job falliti di'
    const ok = await askConfirm({
      title: `${label} #${r.number}?`,
      text: `«${r.title}» sul ramo ${r.branch}.`,
      confirmLabel: action === 'cancel' ? 'Annulla esecuzione' : 'Rilancia',
      danger: action === 'cancel',
    })
    if (!ok) return
    try {
      await window.desktop.git.github.actions.control(repoId, r.id, action)
      toast('success', 'Richiesta inviata a GitHub: lo stato si aggiorna tra pochi secondi.')
      setLog(null)
      setExplaining(null)
      setTimeout(() => void refresh(), 1500)
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  const showLog = async (job: ActionsJob) => {
    setLog({ job, data: null })
    try {
      const data = await window.desktop.git.github.actions.log(repoId, job.id)
      setLog((cur) => (cur?.job.id === job.id ? { job, data } : cur))
    } catch (e) {
      setLog(null)
      toast('error', cleanError(e))
    }
  }

  const openPage = (url: string) =>
    void window.desktop.git.github.open(url).catch((e) => toast('error', cleanError(e)))

  const workflow = workflows.find((w) => w.id === workflowId)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Workflow"
          className={fieldFixed}
          value={workflowId}
          onChange={(e) => {
            setWorkflowId(Number(e.target.value))
            setPage(1)
          }}
        >
          <option value={0}>Tutti i workflow</option>
          {workflows.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
              {w.state === 'active' ? '' : ' (disattivato)'}
            </option>
          ))}
        </select>
        <select
          aria-label="Ramo delle esecuzioni"
          className={fieldFixed}
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value)
            setPage(1)
          }}
        >
          <option value="">Tutti i rami</option>
          {branches
            .filter((b) => !b.startsWith('origin/'))
            .map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
        </select>
        <button type="button" className={btnSecondary} onClick={() => void refresh()}>
          <RefreshCw size={14} /> Aggiorna
        </button>
        {active && <span className="text-slate-500 text-xs">Aggiornamento automatico in corso</span>}
      </div>

      {workflow ? (
        <Dispatch
          key={workflow.id}
          repoId={repoId}
          workflow={workflow}
          branch={branch}
          onStarted={() => setTimeout(() => void loadRuns(), 3000)}
        />
      ) : (
        <p className="text-slate-500 text-xs">Per l’avvio manuale scegli un workflow dall’elenco.</p>
      )}

      {error && (
        <p role="alert" className="text-red-300 text-sm">
          {error}
        </p>
      )}

      {!runs ? (
        !error && <p className="text-slate-500 text-sm">Leggo le esecuzioni…</p>
      ) : runs.items.length === 0 ? (
        <Empty>Nessuna esecuzione. GitHub esegue solo i workflow già inviati con il push.</Empty>
      ) : (
        <>
          <ul aria-label="Esecuzioni" className="max-h-72 space-y-1 overflow-y-auto">
            {runs.items.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  aria-pressed={r.id === selected}
                  className={`${listItem(r.id === selected)} flex w-full items-center gap-3 p-2 text-left`}
                  onClick={() => select(r)}
                >
                  <State status={r.status} conclusion={r.conclusion} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-slate-200 text-sm">{r.title}</span>
                    <span className="block truncate text-slate-500 text-xs">
                      {r.name} #{r.number}
                      {r.attempt > 1 ? ` (tentativo ${r.attempt})` : ''} · {r.branch} · {r.sha.slice(0, 7)} ·{' '}
                      {r.event} · {r.actor}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-slate-500 text-xs">
                    <span className="block">
                      {r.startedAt && new Date(r.startedAt).toLocaleString('it-IT')}
                    </span>
                    <span className="block">
                      {duration(r.startedAt, isActive(r.status) ? '' : r.updatedAt)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {(page > 1 || runs.hasMore) && (
            <div className="flex items-center gap-2 text-sm">
              <button
                type="button"
                className={btnSecondary}
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                Più recenti
              </button>
              <button
                type="button"
                className={btnSecondary}
                disabled={!runs.hasMore}
                onClick={() => setPage(page + 1)}
              >
                Meno recenti
              </button>
              <span className="text-slate-500">Pagina {page}</span>
            </div>
          )}
        </>
      )}

      {run && (
        <section aria-label="Dettaglio dell’esecuzione" className="space-y-3 border border-slate-800 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <SectionTitle>
              {run.name} #{run.number}
            </SectionTitle>
            <State status={run.status} conclusion={run.conclusion} />
            <span className="ml-auto flex flex-wrap gap-2">
              {isActive(run.status) ? (
                <button type="button" className={btnSecondary} onClick={() => void control(run, 'cancel')}>
                  <Square size={14} /> Annulla
                </button>
              ) : (
                <>
                  <button type="button" className={btnSecondary} onClick={() => void control(run, 'rerun')}>
                    <RotateCcw size={14} /> Rilancia tutto
                  </button>
                  {run.conclusion !== 'success' && (
                    <button
                      type="button"
                      className={btnSecondary}
                      onClick={() => void control(run, 'rerun-failed')}
                    >
                      <RotateCcw size={14} /> Rilancia i falliti
                    </button>
                  )}
                </>
              )}
              <button type="button" className={btnSecondary} onClick={() => openPage(run.url)}>
                <ExternalLink size={14} /> Apri su GitHub
              </button>
            </span>
          </div>
          {jobs && jobs.length > 0 && <RunProgress jobs={jobs} active={isActive(run.status)} />}
          {!jobs ? (
            <JobsSkeleton />
          ) : jobs.length === 0 ? (
            <p className="text-slate-500 text-sm">Nessun job ancora.</p>
          ) : (
            <ul className="space-y-2">
              {jobs.map((j) => (
                <li key={j.id} className="space-y-1 border border-slate-800 p-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <State status={j.status} conclusion={j.conclusion} />
                    <span className="text-slate-200 text-sm">{j.name}</span>
                    <span className="text-slate-500 text-xs">{duration(j.startedAt, j.completedAt)}</span>
                    {j.status === 'completed' && j.conclusion !== 'skipped' && (
                      <button
                        type="button"
                        className={`${chip(log?.job.id === j.id, true)} ml-auto inline-flex items-center gap-1`}
                        aria-label={`Log di ${j.name}`}
                        onClick={() => void showLog(j)}
                      >
                        <FileText size={12} /> Log
                      </button>
                    )}
                    {runState(j.status, j.conclusion).tone === 'fail' && (
                      <button
                        type="button"
                        className={`${chip(explaining?.id === j.id, true)} inline-flex items-center gap-1`}
                        aria-label={`Spiega con l’AI il job ${j.name}`}
                        onClick={() => setExplaining(j)}
                      >
                        <Sparkles size={12} /> Perché è fallito?
                      </button>
                    )}
                  </div>
                  <ol className="space-y-0.5 pl-1">
                    {j.steps.map((s) => (
                      <li key={s.number} className="flex gap-2 text-xs">
                        <span className="w-24 shrink-0">
                          <State status={s.status} conclusion={s.conclusion} />
                        </span>
                        <span className="min-w-0 flex-1 truncate text-slate-300">{s.name}</span>
                        <span className="text-slate-500">
                          {s.startedAt && duration(s.startedAt, s.completedAt)}
                        </span>
                      </li>
                    ))}
                  </ol>
                </li>
              ))}
            </ul>
          )}
          {explaining && (
            <JobDiagnosis
              key={explaining.id}
              repoId={repoId}
              jobName={explaining.name}
              input={{
                runId: run.id,
                jobId: explaining.id,
                workflowFile:
                  workflows
                    .find((w) => w.id === run.workflowId)
                    ?.path.split('/')
                    .pop() ?? '',
              }}
              onClose={() => setExplaining(null)}
            />
          )}
          {log && <LogView key={log.job.id} name={log.job.name} data={log.data} />}
        </section>
      )}
    </div>
  )
}

const LINE: Record<string, string> = {
  error: 'bg-red-500/15 text-red-300',
  warning: 'text-amber-300',
  group: 'font-semibold text-slate-100',
  command: 'text-emerald-300',
  plain: 'text-slate-300',
}

function LogView({ name, data }: { name: string; data: JobLog | null }) {
  const [only, setOnly] = useState(false)
  const box = useRef<HTMLPreElement>(null)
  useEffect(() => {
    // si apre sul primo errore, altrimenti in fondo
    const el = box.current
    if (!el || !data) return
    const first = el.querySelector<HTMLElement>('[data-kind="error"]')
    el.scrollTop = first ? Math.max(0, first.offsetTop - el.offsetTop - 80) : el.scrollHeight
  }, [data])
  if (!data) return <p className="text-slate-500 text-sm">Scarico il log di {name}…</p>
  const errors = data.lines.filter((l) => l.kind === 'error').length
  const lines = data.lines.map((l, i) => ({ ...l, i })).filter((l) => !only || l.kind === 'error')
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-slate-300">Log di {name}</span>
        {errors > 0 && (
          <button
            type="button"
            aria-pressed={only}
            className={chip(only, true)}
            onClick={() => setOnly(!only)}
          >
            Solo errori ({errors})
          </button>
        )}
        {data.truncated && <span className="text-slate-500 text-xs">Mostro solo la parte finale.</span>}
      </div>
      <pre
        ref={box}
        className="max-h-96 overflow-auto border border-slate-800 bg-slate-950 p-3 font-mono text-xs"
      >
        {lines.map((l) => (
          <div key={l.i} data-kind={l.kind} className={LINE[l.kind]}>
            {l.text || ' '}
          </div>
        ))}
      </pre>
    </div>
  )
}

/** Avvio manuale: i campi vengono dal file locale del workflow, quando c'è. */
function Dispatch({
  repoId,
  workflow,
  branch,
  onStarted,
}: {
  repoId: string
  workflow: ActionsWorkflow
  branch: string
  onStarted: () => void
}) {
  const toast = useToast()
  const [info, setInfo] = useState<{ manual: boolean | null; inputs: DispatchInput[] } | null>(null)
  const [ref, setRef] = useState(branch || 'main')
  const [values, setValues] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let live = true
    const name = workflow.path.split('/').pop() ?? ''
    window.desktop.git.workflows
      .read(repoId, name)
      .catch(() => null)
      .then((content) => {
        if (!live) return
        const next = content === null ? { manual: null, inputs: [] } : dispatchInfo(content)
        setInfo(next)
        setValues(
          Object.fromEntries(
            next.inputs.map((i) => [
              i.name,
              i.default || (i.type === 'boolean' ? 'false' : i.type === 'choice' ? (i.options[0] ?? '') : ''),
            ]),
          ),
        )
      })
    return () => {
      live = false
    }
  }, [repoId, workflow.path])

  if (!info) return null
  if (info.manual === false)
    return (
      <p className="text-slate-500 text-xs">
        Questo workflow non ha «workflow_dispatch»: non si può avviare a mano.
      </p>
    )

  const start = async (e: FormEvent) => {
    e.preventDefault()
    const missing = info.inputs.find((i) => i.required && !values[i.name]?.trim())
    if (missing) {
      toast('error', `Compila il campo «${missing.name}».`)
      return
    }
    const ok = await askConfirm({
      title: `Avviare «${workflow.name}»?`,
      text: `Parte su GitHub dal ramo o tag «${ref.trim()}».`,
      confirmLabel: 'Avvia',
    })
    if (!ok) return
    setBusy(true)
    try {
      // i campi lasciati vuoti prendono il valore predefinito di GitHub
      const inputs = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== ''))
      await window.desktop.git.github.actions.dispatch(repoId, {
        workflowId: workflow.id,
        ref: ref.trim(),
        inputs,
      })
      toast('success', 'Avvio richiesto: l’esecuzione compare tra pochi secondi.')
      onStarted()
    } catch (err) {
      toast('error', cleanError(err))
    } finally {
      setBusy(false)
    }
  }

  const set = (name: string, value: string) => setValues((v) => ({ ...v, [name]: value }))

  return (
    <form
      aria-label="Avvio manuale"
      className="space-y-2 border border-slate-800 p-3"
      onSubmit={(e) => void start(e)}
    >
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-slate-400 text-xs">
          <span className="block">Ramo o tag</span>
          <input
            className={`${fieldFixed} w-56 font-mono`}
            value={ref}
            onChange={(e) => setRef(e.target.value)}
          />
        </label>
        {info.inputs.map((i) => (
          <label key={i.name} className="min-w-40 space-y-1 text-slate-400 text-xs" title={i.description}>
            <span className="block">
              {i.name}
              {i.required ? ' *' : ''}
            </span>
            {i.type === 'choice' || i.type === 'boolean' ? (
              <select
                className={field}
                value={values[i.name] ?? ''}
                onChange={(e) => set(i.name, e.target.value)}
              >
                {(i.type === 'boolean' ? ['false', 'true'] : i.options).map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            ) : (
              <input
                className={field}
                type={i.type === 'number' ? 'number' : 'text'}
                value={values[i.name] ?? ''}
                onChange={(e) => set(i.name, e.target.value)}
              />
            )}
          </label>
        ))}
        <button type="submit" className={btnPrimary} disabled={busy || !ref.trim()}>
          <Play size={14} /> Avvia
        </button>
      </div>
      {info.manual === null && (
        <p className="text-slate-500 text-xs">
          Il file non è in locale: i campi non sono noti e l’avvio riesce solo se ha «workflow_dispatch».
        </p>
      )}
    </form>
  )
}
