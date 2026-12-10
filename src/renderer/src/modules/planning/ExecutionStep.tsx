import type { ExecutionInfo, PlanningSession, ScriptsInfo } from '@shared/planning/types'
import { ArrowRight, Loader2, Pause, Play, RefreshCw, Square } from 'lucide-react'
import { type ReactNode, useCallback, useEffect, useState } from 'react'
import { askConfirm, btnPrimary, btnSecondary, field, useToast } from '../../components/ui'
import { cleanError } from '../git/HistoryTab'
import { ChecksPanel, InstallsPanel } from './CommandPanels'
import { ExecutorChoice } from './ExecutorChoice'
import {
  abortExecution,
  clearExecutionResult,
  type Execution,
  pauseExecution,
  runCheck,
  runFix,
  runInstall,
  startExecution,
  useExecution,
} from './execStore'
import { MarkdownView } from './MarkdownView'
import { TaskRow } from './TaskRow'

interface Props {
  folder: string
  session: PlanningSession
  keep: (session: PlanningSession) => void
}

function PauseEach({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-slate-300 text-sm">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      Fermati dopo ogni task
    </label>
  )
}

/** Prima di partire: ramo git (o avviso senza git) e cosa farà l'esecuzione. */
function Start({
  folder,
  session,
  keep,
  onPauseEach,
  children,
}: Props & { onPauseEach: (v: boolean) => void; children: ReactNode }) {
  const toast = useToast()
  const [info, setInfo] = useState<ExecutionInfo | null>(null)
  const [newBranch, setNewBranch] = useState(true)
  const [branch, setBranch] = useState('')
  const [busy, setBusy] = useState(false)

  const check = useCallback(async () => {
    try {
      const next = await window.desktop.planning.execution.info(folder, session.id)
      setInfo(next)
      setBranch((b) => b || next.suggestedBranch)
    } catch (e) {
      toast('error', cleanError(e))
    }
  }, [folder, session.id, toast])
  useEffect(() => {
    void check()
  }, [check])

  const start = async () => {
    setBusy(true)
    try {
      const target = info?.isGit && newBranch ? branch : ''
      keep(await window.desktop.planning.execution.start(folder, session.id, target))
      startExecution(folder, session.id)
    } catch (e) {
      toast('error', cleanError(e))
      await check()
    } finally {
      setBusy(false)
    }
  }

  if (!info) return <p className="text-slate-500 text-sm">Controllo la cartella…</p>
  return (
    <section
      aria-label="Avvio esecuzione"
      className="max-w-3xl space-y-3 border border-slate-800 p-4 text-sm"
    >
      <p className="text-slate-300">
        I task vengono eseguiti uno alla volta, nell’ordine di TODO.md. L’AI modifica file; partono solo gli
        script che approvi e le installazioni che confermi. Nessun commit. Ogni modifica si può annullare.
      </p>
      {info.isGit ? (
        <>
          <p className="text-slate-500 text-xs">Ramo corrente: {info.branch || 'nessuno (HEAD staccato)'}</p>
          <label className="flex items-center gap-2 text-slate-300">
            <input type="checkbox" checked={newBranch} onChange={(e) => setNewBranch(e.target.checked)} />
            Lavora su un ramo nuovo
          </label>
          {newBranch && (
            <input
              aria-label="Nome del ramo"
              className={`${field} font-mono`}
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
            />
          )}
          {info.dirty.length > 0 && (
            <div role="alert" className="space-y-1 text-amber-300 text-xs">
              <p>Prima fai un commit o uno stash di queste modifiche:</p>
              <ul className="font-mono">
                {info.dirty.slice(0, 10).map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              {info.dirty.length > 10 && <p>…e altri {info.dirty.length - 10}.</p>}
            </div>
          )}
        </>
      ) : (
        <p role="alert" className="text-amber-300">
          La cartella non è una repository git: tengo solo le copie dei file modificati, in
          .devhub/planning/runs. Meglio avere anche un tuo backup.
        </p>
      )}
      <PauseEach checked={session.settings.pauseEachTask} onChange={onPauseEach} />
      <ExecutorChoice folder={folder} session={session} keep={keep} locked={busy} />
      {children}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={btnPrimary}
          disabled={busy || info.dirty.length > 0 || (info.isGit && newBranch && !branch.trim())}
          onClick={() => void start()}
        >
          <Play size={14} /> Avvia esecuzione
        </button>
        <button type="button" className={btnSecondary} disabled={busy} onClick={() => void check()}>
          <RefreshCw size={14} /> Ricontrolla
        </button>
      </div>
    </section>
  )
}

function Live({ run }: { run: Execution }) {
  const lines = run.code ? run.code.split('\n').slice(-40) : []
  return (
    <section aria-label="Lavoro in corso" className="space-y-2">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <Loader2 size={16} className="animate-spin text-emerald-300" />
        <p role="status" className="text-slate-200">
          {run.status}
          {run.pausing && ' (mi fermo dopo questo task)'}
        </p>
        {run.file && <span className="break-all font-mono text-emerald-300 text-xs">{run.file}</span>}
      </div>
      <pre className="flex h-56 flex-col justify-end overflow-hidden whitespace-pre-wrap border border-slate-800 bg-slate-950 p-3 font-mono text-slate-300 text-xs leading-5">
        {lines.length ? lines.join('\n') : 'In attesa…'}
        <span className="animate-pulse text-emerald-300">▌</span>
      </pre>
    </section>
  )
}

/** Esecuzione dei task: avanzamento, scrittura in diretta, diff, decisioni manuali e BUGS.md. */
export function ExecutionStep({ folder, session, keep }: Props) {
  const toast = useToast()
  const execution = useExecution()
  const run = execution?.sessionId === session.id ? execution : null
  const running = !!run?.running
  const [busy, setBusy] = useState(false)
  const [bugs, setBugs] = useState('')
  const [scripts, setScripts] = useState<ScriptsInfo | null>(null)
  const [scriptsError, setScriptsError] = useState('')
  const api = window.desktop.planning.execution

  // biome-ignore lint/correctness/useExhaustiveDependencies: BUGS.md si rilegge a ogni cambio della sessione
  useEffect(() => {
    let alive = true
    api.bugs(folder).then(
      (text) => alive && setBugs(text),
      () => alive && setBugs(''),
    )
    return () => {
      alive = false
    }
  }, [folder, session.updatedAt])

  // biome-ignore lint/correctness/useExhaustiveDependencies: gli script si rileggono dopo ogni modifica
  useEffect(() => {
    let alive = true
    api.scripts(folder, session.id).then(
      (info) => {
        if (!alive) return
        setScripts(info)
        setScriptsError('')
      },
      (e) => alive && setScriptsError(cleanError(e)),
    )
    return () => {
      alive = false
    }
  }, [folder, session.id, session.updatedAt, running])

  const launch = (started: boolean) => {
    if (!started) toast('info', 'C’è già qualcosa in esecuzione: aspetta che finisca.')
  }

  const act = async (task: () => Promise<void>) => {
    setBusy(true)
    try {
      await task()
      clearExecutionResult()
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }
  const pauseEach = (value: boolean) =>
    void api.setPauseEachTask(folder, session.id, value).then(keep, (e) => toast('error', cleanError(e)))

  const waiting = session.installs.filter((i) => i.status === 'pending').length
  const close = async () => {
    const failing = session.tasks.filter((t) => t.checks.some((c) => !c.ok)).length
    if (
      failing &&
      !(await askConfirm({
        title: 'Chiudere con controlli falliti?',
        text: `Task con un controllo non superato: ${failing}. Lo trovi in BUGS.md e finirà nel resoconto.`,
        confirmLabel: 'Vai comunque',
      }))
    )
      return
    await act(async () => keep(await window.desktop.planning.advance(folder, session.id)))
  }

  const revert = (taskId: string) =>
    act(async () => {
      let out = await api.restore(folder, session.id, taskId, false)
      if (out.conflicts.length) {
        const ok = await askConfirm({
          title: 'Annullare comunque?',
          text: `Questi file sono cambiati dopo il task e tornerebbero com’erano prima: ${out.conflicts.join(', ')}`,
          confirmLabel: 'Ripristina comunque',
          danger: true,
        })
        if (!ok) return
        out = await api.restore(folder, session.id, taskId, true)
      }
      keep(out.session)
    })

  const checks = scriptsError ? (
    <p role="alert" className="text-amber-300 text-sm">
      {scriptsError}
    </p>
  ) : (
    scripts && (
      <ChecksPanel
        info={scripts}
        session={session}
        locked={busy || running}
        tried={run?.checks ?? null}
        onChange={(list) => void act(async () => keep(await api.setChecks(folder, session.id, list)))}
        onTry={() => launch(runCheck(folder, session.id, ''))}
      />
    )
  )

  if (!session.execution.startedAt)
    return (
      <div className="max-w-3xl space-y-4">
        <Start folder={folder} session={session} keep={keep} onPauseEach={pauseEach}>
          {checks}
        </Start>
        {running && run && <Live run={run} />}
        {run?.error && (
          <p role="alert" className="whitespace-pre-wrap text-amber-300 text-sm">
            {run.error}
          </p>
        )}
      </div>
    )

  const { tasks } = session
  const next = tasks.findIndex((t) => t.status === 'todo')
  const lastTouched = tasks.reduce((last, t, i) => (t.status === 'todo' ? last : i), -1)
  const half = tasks.some((t) => t.status === 'running')
  const faced = tasks.filter((t) => t.status === 'done' || t.status === 'manual').length
  const manual = tasks.filter((t) => t.status === 'manual').length

  return (
    <div className="max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-slate-200 text-sm">
          Task affrontati: {faced} di {tasks.length}
          {session.git.branch && <span className="text-slate-500"> · ramo {session.git.branch}</span>}
        </p>
        <PauseEach checked={session.settings.pauseEachTask} onChange={pauseEach} />
        <ExecutorChoice folder={folder} session={session} keep={keep} locked={busy || running} />
        <div className="ml-auto flex flex-wrap gap-2">
          {running ? (
            <>
              {run?.kind === 'tasks' && (
                <button
                  type="button"
                  className={btnSecondary}
                  disabled={run.pausing}
                  onClick={pauseExecution}
                >
                  <Pause size={14} /> Pausa
                </button>
              )}
              <button type="button" className={btnSecondary} onClick={() => void abortExecution()}>
                <Square size={13} /> Interrompi
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className={btnSecondary}
                disabled={busy || half}
                onClick={() => void act(async () => keep(await api.reload(folder, session.id)))}
              >
                <RefreshCw size={14} /> Rileggi i task da TODO.md
              </button>
              <button
                type="button"
                className={btnPrimary}
                disabled={busy || half || next < 0}
                onClick={() => launch(startExecution(folder, session.id))}
              >
                <Play size={14} /> {faced ? 'Riprendi esecuzione' : 'Esegui'}
              </button>
            </>
          )}
        </div>
      </div>
      <progress className="h-1 w-full accent-emerald-400" max={tasks.length} value={faced} />
      {running && run && <Live run={run} />}
      {run?.error && (
        <p role="alert" className="whitespace-pre-wrap text-amber-300 text-sm">
          {run.error}
        </p>
      )}
      {scripts && (
        <InstallsPanel
          info={scripts}
          session={session}
          locked={busy || running}
          onInstall={(installId) => launch(runInstall(folder, session.id, installId))}
          onReject={(installId) =>
            void act(async () => keep(await api.rejectInstall(folder, session.id, installId)))
          }
        />
      )}
      {checks}
      {next < 0 && !half && (
        <div className="space-y-2 border border-green-500/40 p-3 text-sm">
          <p role="status" className="text-green-300">
            Tutti i task sono stati affrontati{manual ? `: ${manual} richiedono il tuo intervento` : ''}.
            Rivedi le modifiche prima del commit.
          </p>
          {waiting > 0 && <p className="text-amber-300">Decidi prima sui pacchetti in attesa.</p>}
          <button
            type="button"
            className={btnPrimary}
            disabled={busy || running || waiting > 0}
            onClick={() => void close()}
          >
            <ArrowRight size={14} /> Vai alla chiusura
          </button>
        </div>
      )}
      <ol aria-label="Task" className="space-y-2">
        {tasks.map((task, i) => (
          <TaskRow
            key={`${task.id}-${task.status}`}
            task={task}
            locked={busy || running}
            interrupted={task.status === 'running' && !running}
            canRevert={!running && i === lastTouched}
            check={
              !running && i === lastTouched && !half && session.settings.checks.length
                ? () => launch(runCheck(folder, session.id, task.id))
                : undefined
            }
            fix={
              !running && i === lastTouched && !half && task.checks.some((c) => !c.ok)
                ? () => launch(runFix(folder, session.id, task.id))
                : undefined
            }
            canSkip={!running && !half && i === next}
            loadDiff={() => api.diff(folder, session.id, task.id)}
            mark={(action) => void act(async () => keep(await api.mark(folder, session.id, task.id, action)))}
            revert={() => void revert(task.id)}
          />
        ))}
      </ol>
      {run && run.log.length > 0 && (
        <details className="border border-slate-800 p-3 text-xs">
          <summary className="cursor-pointer text-slate-300">Registro ({run.log.length})</summary>
          <ul className="mt-2 max-h-48 overflow-auto font-mono text-slate-500">
            {run.log.map((line, i) => (
              <li key={`${i}-${line}`}>{line}</li>
            ))}
          </ul>
        </details>
      )}
      {bugs.trim() && (
        <details className="border border-amber-400/40 p-3 text-sm">
          <summary className="cursor-pointer text-slate-200">BUGS.md</summary>
          <div className="mt-2 overflow-auto">
            <MarkdownView text={bugs} />
          </div>
        </details>
      )}
    </div>
  )
}
