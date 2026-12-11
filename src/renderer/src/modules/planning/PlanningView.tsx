import { scenarioTitle, stepLabel } from '@shared/planning/machine'
import type {
  DocName,
  PlanningFolderInfo,
  PlanningSession,
  Requirements,
  Scenario,
} from '@shared/planning/types'
import { useAtom } from 'jotai'
import { FolderOpen, Play, ShieldOff, Trash2 } from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import { AiEngineSwitch } from '../../components/AiEngineSwitch'
import { askConfirm, btnPrimary, btnSecondary, field, PageHeader, useToast } from '../../components/ui'
import { useAiEngineChoice } from '../../lib/useAiEngineChoice'
import { openPlanningAtom, pendingPlanningDirAtom } from '../../store/atoms'
import { cleanError } from '../git/HistoryTab'
import { ClosingStep } from './ClosingStep'
import { DocStep } from './DocStep'
import type { Flushers } from './DraftEditor'
import { ExecutionStep } from './ExecutionStep'
import { abortExecution, useExecution } from './execStore'
import { readFolder, rememberFolder } from './folders'
import { PlanningList } from './PlanningList'
import { RequirementsStep } from './RequirementsStep'
import { cancelRun, clearRun, startRun, usePlanningRun } from './runStore'
import { ScenarioSelector } from './ScenarioSelector'
import { StepWizard } from './StepWizard'
import { SurveyStep } from './SurveyStep'
import type { StepActions } from './steps'
import { WritingPane } from './WritingPane'

/** Sezione Planning: scelta di cartella e scenario, poi il percorso a passi salvato nella cartella. */
export function PlanningView() {
  const toast = useToast()
  const [engine, setEngine] = useAiEngineChoice('devhub.planning.aiEngine')
  useEffect(() => {
    void window.desktop.planning.setAiEngine(engine)
  }, [engine])
  const [folder, setFolder] = useState(readFolder)
  const [info, setInfo] = useState<PlanningFolderInfo | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [session, setSession] = useState<PlanningSession | null>(null)
  const [openFolder, setOpenFolder] = useAtom(openPlanningAtom)
  const [pending, setPending] = useAtom(pendingPlanningDirAtom)
  const draft = useRef<Requirements | null>(null)
  const latest = useRef(0)
  const flushers = useRef<Flushers>(new Set()).current
  const writing = usePlanningRun()
  const execution = useExecution()

  const inspect = useCallback(async (target: string, reopen = false) => {
    const turn = ++latest.current
    setError('')
    setInfo(null)
    setSession(null)
    if (!target.trim()) return
    try {
      const next = await window.desktop.planning.inspect(target.trim())
      if (turn !== latest.current) return
      setFolder(next.folder)
      rememberFolder(next.folder)
      setInfo(next)
      if (reopen && next.session) setSession(next.session)
    } catch (e) {
      if (turn === latest.current) setError(cleanError(e))
    }
  }, [])

  // all'ingresso: la cartella arrivata da Git, altrimenti il planning rimasto aperto o l'ultima cartella
  const started = useRef(false)
  useEffect(() => {
    if (pending !== null) {
      started.current = true
      setPending(null)
      const reopen = pending === openFolder
      if (!reopen) setOpenFolder(null)
      setFolder(pending)
      void inspect(pending, reopen)
    } else if (!started.current) {
      started.current = true
      void inspect(openFolder ?? readFolder(), openFolder !== null)
    }
  }, [pending, openFolder, inspect, setPending, setOpenFolder])

  // la scrittura è finita (anche mentre si era altrove): si mostra l'esito
  useEffect(() => {
    if (!writing?.done || !session || writing.sessionId !== session.id) return
    clearRun()
    if (writing.error) toast('error', writing.error)
    if (!writing.result) return
    const written = writing.result.session
    setSession((cur) => (cur && cur.updatedAt > written.updatedAt ? cur : written))
    for (const warning of writing.result.warnings) toast('info', warning)
  }, [writing, session, toast])

  // l'esecuzione aggiorna la sessione anche mentre si è altrove
  useEffect(() => {
    const next = execution?.session
    if (!next) return
    setSession((cur) => (cur && cur.id === next.id && next.updatedAt > cur.updatedAt ? next : cur))
  }, [execution?.session])

  const run = async (task: () => Promise<void>) => {
    setBusy(true)
    try {
      await task()
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const enter = (next: PlanningSession, where: string) => {
    draft.current = null
    setSession(next)
    setOpenFolder(where)
  }

  const start = async (scenario: Scenario) => {
    if (!info) return
    const existing = !!info.session || !!info.sessionError
    if (
      existing &&
      !(await askConfirm({
        title: 'Iniziare un nuovo planning?',
        text: 'Quello salvato in questa cartella viene spostato in archivio.',
        confirmLabel: 'Inizia da capo',
      }))
    )
      return
    await run(async () =>
      enter(await window.desktop.planning.start(info.folder, scenario, existing), info.folder),
    )
  }

  const resume = () =>
    run(async () => {
      if (!info?.session) return
      enter(await window.desktop.planning.setPaused(info.folder, info.session.id, false), info.folder)
    })

  /** Dall'elenco: apre la cartella e riprende il suo planning. */
  const resumeAt = (target: string) =>
    run(async () => {
      latest.current++
      const next = await window.desktop.planning.inspect(target)
      setFolder(next.folder)
      rememberFolder(next.folder)
      setInfo(next)
      if (!next.session) throw new Error('In questa cartella non c’è più un planning in corso.')
      enter(await window.desktop.planning.setPaused(next.folder, next.session.id, false), next.folder)
    })

  const discard = async () => {
    if (!info) return
    const ok = await askConfirm({
      title: 'Abbandonare il planning?',
      text: 'La sessione viene spostata in archivio. I file del progetto non cambiano.',
      confirmLabel: 'Abbandona',
      danger: true,
    })
    if (!ok) return
    await run(async () => {
      await window.desktop.planning.discard(info.folder)
      await inspect(info.folder)
    })
  }

  if (session && info) {
    const api = window.desktop.planning
    const save = (requirements: Requirements) => api.saveRequirements(info.folder, session.id, requirements)
    const active = writing && !writing.done && writing.sessionId === session.id ? writing : null
    /** Un salvataggio in ritardo non deve riaprire un planning nel frattempo chiuso. */
    const keep = (next: PlanningSession) => setSession((cur) => (cur?.id === next.id ? next : cur))
    const actions: StepActions = {
      session,
      info,
      busy: busy || !!active,
      flushers,
      generate: (kind, instruction) => {
        if (!startRun(info.folder, session.id, kind, instruction))
          toast('info', 'C’è già una scrittura in corso: aspetta che finisca.')
      },
      saveDraft: async (name, content) => keep(await api.saveDraft(info.folder, session.id, name, content)),
      saveAnswers: async (answers) => keep(await api.saveAnswers(info.folder, session.id, answers)),
      adopt: (name: DocName) => void run(async () => keep(await api.adopt(info.folder, session.id, name))),
      approve: (name, commit) =>
        void run(async () => {
          await commit()
          let out = await api.approve(info.folder, session.id, name, false)
          if (out.exists) {
            const ok = await askConfirm({
              title: `Sostituire ${name}.md?`,
              text: 'Nella cartella ce n’è già uno diverso. Ne tengo una copia in .devhub/planning/archive.',
              confirmLabel: 'Sostituisci',
              danger: true,
            })
            if (!ok) return
            out = await api.approve(info.folder, session.id, name, true)
          }
          const refreshed = await api.inspect(info.folder)
          setInfo(refreshed)
          keep(out.session)
          toast('success', `${name}.md salvato nella cartella.`)
        }),
      proceed: () => void run(async () => keep(await api.advance(info.folder, session.id))),
    }
    const executing = !!execution?.running && execution.sessionId === session.id
    const stop = () =>
      run(async () => {
        await cancelRun()
        if (executing) await abortExecution()
        for (const flush of flushers) await flush()
        // ciò che il salvataggio automatico non ha ancora scritto va salvato prima di uscire
        if (session.step === 'requirements' && draft.current) await save(draft.current)
        draft.current = null
        await api.setPaused(info.folder, session.id, true)
        setOpenFolder(null)
        await inspect(info.folder)
        toast('success', 'Planning salvato: lo riprendi quando vuoi.')
      })
    return (
      <StepWizard
        folder={info.folder}
        session={session}
        busy={busy || !!active || executing}
        stopDisabled={busy}
        onBack={(step) => void run(async () => setSession(await api.back(info.folder, session.id, step)))}
        onStop={() => void stop()}
      >
        {active ? (
          <WritingPane run={active} onCancel={() => void cancelRun()} />
        ) : session.step === 'requirements' ? (
          <RequirementsStep
            key={session.id}
            folder={info.folder}
            aiBlocked={info.aiBlocked}
            session={session}
            busy={busy}
            onSave={save}
            onDraft={(r) => {
              draft.current = r
            }}
            keep={keep}
            onContinue={(requirements) =>
              void run(async () => {
                await save(requirements)
                draft.current = null
                // gli allegati si leggono una sola volta: RECAP.md poi li sostituisce
                if (session.attachments.length && !session.recap) {
                  toast('info', 'Leggo gli allegati e scrivo RECAP.md…')
                  keep(await api.recap(info.folder, session.id))
                }
                setSession(await api.advance(info.folder, session.id))
              })
            }
          />
        ) : session.step === 'survey' ? (
          <SurveyStep {...actions} />
        ) : session.step === 'plan' ? (
          <DocStep key="plan" {...actions} name="PLAN" />
        ) : session.step === 'todo' ? (
          <DocStep key="todo" {...actions} name="TODO" />
        ) : session.step === 'execution' ? (
          <ExecutionStep key={session.id} folder={info.folder} session={session} keep={keep} />
        ) : (
          <ClosingStep
            key={session.id}
            {...actions}
            keep={keep}
            onFinished={() => {
              setOpenFolder(null)
              void inspect(info.folder)
            }}
          />
        )}
      </StepWizard>
    )
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setOpenFolder(null)
    void inspect(folder)
  }
  const saved = info?.session

  return (
    <div className="h-full space-y-4 overflow-y-auto px-6 py-5">
      <PageHeader
        title="Planning"
        text="Pianifica un lavoro su una cartella, passo per passo: requisiti, piano, task, esecuzione e documenti."
      >
        <span title="Vale per requisiti, recap e documenti; chi scrive il codice dei task si sceglie nell'esecuzione">
          <AiEngineSwitch engine={engine} onChange={setEngine} />
        </span>
      </PageHeader>
      <form className="flex flex-wrap items-center gap-2" onSubmit={submit}>
        <input
          aria-label="Cartella di lavoro"
          className={`${field} min-w-48 flex-1 font-mono`}
          placeholder="Cartella di lavoro, es. E:\\Progetti\\mia-app"
          spellCheck={false}
          value={folder}
          onChange={(e) => {
            // finché il percorso non viene riletto, le informazioni mostrate non valgono più
            latest.current++
            setFolder(e.target.value)
            setInfo(null)
            setError('')
          }}
        />
        <button
          type="button"
          className={btnSecondary}
          onClick={() =>
            void run(async () => {
              const chosen = await window.desktop.planning.pickFolder()
              if (!chosen) return
              setOpenFolder(null)
              await inspect(chosen)
            })
          }
        >
          <FolderOpen size={15} /> Scegli cartella…
        </button>
        <button type="submit" className={btnSecondary} disabled={!folder.trim()}>
          Apri
        </button>
      </form>
      {error && (
        <p role="alert" className="text-amber-300 text-sm">
          {error}
        </p>
      )}
      {info ? (
        <section aria-label="Cartella attiva" className="space-y-1 text-sm">
          <p className="text-slate-300">
            Cartella attiva: <span className="font-mono text-emerald-300">{info.folder}</span>
          </p>
          <p className="text-slate-500 text-xs">
            {info.isGit ? 'Repository git' : 'Non è una repository git'}
            {info.files.length ? ` · presenti: ${info.files.join(', ')}` : ' · nessun file di contesto'}
          </p>
          {info.aiBlocked && (
            <p role="alert" className="flex items-center gap-2 text-amber-300">
              <ShieldOff size={14} /> Questa cartella tocca una repo «Non inviare all’AI»: i passi con l’AI
              non saranno disponibili.
            </p>
          )}
        </section>
      ) : (
        !error && <p className="text-slate-500 text-sm">Scegli una cartella e premi «Apri».</p>
      )}
      {saved && (
        <section aria-label="Sessione salvata" className="space-y-2 border border-emerald-400/50 p-4 text-sm">
          <p className="font-medium text-slate-100">
            Planning salvato: {scenarioTitle(saved.scenario)}, passo «{stepLabel(saved.step, saved.scenario)}»
          </p>
          <p className="text-slate-500 text-xs">
            Aggiornato il {new Date(saved.updatedAt).toLocaleString('it-IT')}
            {saved.requirements.functional &&
              ` · ${saved.requirements.functional.split('\n')[0]?.slice(0, 120)}`}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnPrimary} disabled={busy} onClick={() => void resume()}>
              <Play size={14} /> Riprendi sessione salvata
            </button>
            <button type="button" className={btnSecondary} disabled={busy} onClick={() => void discard()}>
              <Trash2 size={14} /> Abbandona
            </button>
          </div>
        </section>
      )}
      {info?.sessionError && (
        <p role="alert" className="text-amber-300 text-sm">
          {info.sessionError} Scegliendo uno scenario viene spostata in archivio.
        </p>
      )}
      <h2 className="font-semibold text-slate-200">
        {saved ? 'Oppure inizia un nuovo planning' : 'Scegli lo scenario'}
      </h2>
      <ScenarioSelector disabled={!info || busy} onSelect={(s) => void start(s)} />
      <PlanningList busy={busy} refresh={info} onResume={(f) => void resumeAt(f)} />
    </div>
  )
}
