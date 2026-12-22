import type {
  DocName,
  PlanningFolderInfo,
  PlanningSession,
  Requirements,
  Scenario,
} from '@shared/planning/types'
import { sameFolder } from '@shared/work-folder'
import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import { FolderOpen, RefreshCw, ShieldOff, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { MenuGroup } from '../../components/MenuButton'
import { askConfirm, PageHeader, useToast } from '../../components/ui'
import { openPlanningAtom } from '../../store/atoms'
import { workFolderAtom } from '../../store/workFolder'
import { cleanError } from '../git/HistoryTab'
import { FolderMenus } from '../ide/FolderMenus'
import { ClosingStep } from './ClosingStep'
import { ContextStep } from './ContextStep'
import { DocStep } from './DocStep'
import type { Flushers } from './DraftEditor'
import { ExecutionStep } from './ExecutionStep'
import { abortExecution, useExecution } from './execStore'
import { rememberFolder } from './folders'
import { PlanningList } from './PlanningList'
import { RequirementsStep } from './RequirementsStep'
import { cancelRun, clearRun, startRun, usePlanningRun } from './runStore'
import { ScenarioSelector } from './ScenarioSelector'
import { StepWizard } from './StepWizard'
import { SurveyStep } from './SurveyStep'
import type { StepActions } from './steps'
import { WritingPane } from './WritingPane'

/**
 * Sezione Planning. Senza un planning aperto mostra lo scenario per iniziarne uno nuovo e l'elenco
 * di tutti i planning attivi (anche in background); con un planning aperto mostra il suo percorso a passi.
 */
export function PlanningView() {
  const toast = useToast()
  // La cartella è quella di lavoro della barra laterale: qui non si sceglie.
  const workFolder = useAtomValue(workFolderAtom)
  const setWorkFolder = useSetAtom(workFolderAtom)
  // cartella già mostrata: il cambio della cartella di lavoro la ricarica, il resto no
  const shown = useRef<string | null>(null)
  const [info, setInfo] = useState<PlanningFolderInfo | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [session, setSession] = useState<PlanningSession | null>(null)
  const [openPlanning, setOpenPlanning] = useAtom(openPlanningAtom)
  const draft = useRef<Requirements | null>(null)
  const latest = useRef(0)
  const flushers = useRef<Flushers>(new Set()).current
  // «Aggiorna l'elenco» incrementa `listRev`: l'elenco si rilegge anche senza cambi di cartella
  const [listRev, setListRev] = useState(0)
  const listRefresh = useMemo(() => ({ info, listRev }), [info, listRev])
  // scrittura ed esecuzione sono per sessione: restano attive anche se si esce dal planning
  const writing = usePlanningRun(session?.id ?? null)
  const execution = useExecution(session?.id ?? null)

  const inspect = useCallback(
    async (target: string, reopenId: string | null = null) => {
      const turn = ++latest.current
      setError('')
      setInfo(null)
      setSession(null)
      if (!target.trim()) return
      try {
        const next = await window.desktop.planning.inspect(target.trim())
        if (turn !== latest.current) return
        rememberFolder(next.folder)
        setInfo(next)
        const found = reopenId ? next.sessions.find((s) => s.id === reopenId) : undefined
        if (found) setSession(found)
        else if (reopenId) setOpenPlanning(null)
      } catch (e) {
        if (turn === latest.current) setError(cleanError(e))
      }
    },
    [setOpenPlanning],
  )

  // all'ingresso e a ogni cambio della cartella di lavoro: si legge la cartella
  // (se il planning aperto è della stessa cartella, si riprende com'era)
  useEffect(() => {
    if (shown.current === workFolder) return
    const reopen =
      shown.current === null && openPlanning !== null && sameFolder(openPlanning.folder, workFolder)
        ? openPlanning.id
        : null
    shown.current = workFolder
    if (openPlanning !== null && reopen === null) setOpenPlanning(null)
    void inspect(workFolder, reopen)
  }, [workFolder, openPlanning, inspect, setOpenPlanning])

  // la scrittura è finita (anche mentre si era altrove): si mostra l'esito
  useEffect(() => {
    if (!writing?.done || !session || writing.sessionId !== session.id) return
    clearRun(session.id)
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

  const enter = (next: PlanningSession, folder: string) => {
    draft.current = null
    setSession(next)
    setOpenPlanning({ folder, id: next.id })
  }

  /** Un nuovo planning si aggiunge agli altri: nulla viene sostituito o archiviato. */
  const start = async (scenario: Scenario) => {
    if (!info) return
    await run(async () => enter(await window.desktop.planning.start(info.folder, scenario), info.folder))
  }

  /** Dall'elenco: la cartella diventa quella di lavoro e il planning scelto riprende. */
  const resumeAt = (target: string, id: string) =>
    run(async () => {
      latest.current++
      const next = await window.desktop.planning.inspect(target)
      // il cambio della cartella di lavoro non deve ricaricare quanto mostrato qui sotto
      shown.current = next.folder
      setWorkFolder(next.folder)
      rememberFolder(next.folder)
      setInfo(next)
      if (!next.sessions.some((s) => s.id === id))
        throw new Error('Questo planning non c’è più nella cartella.')
      enter(await window.desktop.planning.setPaused(next.folder, id, false), next.folder)
    })

  if (session && info) {
    const api = window.desktop.planning
    const save = (requirements: Requirements) => api.saveRequirements(info.folder, session.id, requirements)
    const active = writing && !writing.done && writing.sessionId === session.id ? writing : null
    /** Un salvataggio in ritardo non deve riaprire un planning nel frattempo chiuso. */
    const keep = (next: PlanningSession) => setSession((cur) => (cur?.id === next.id ? next : cur))
    /** Passo Contesto: l'app scrive CONTEXT.md; l'esito torna al passo, che mostra il riprova. */
    const writeContext = async (): Promise<boolean> => {
      setBusy(true)
      try {
        keep(await api.writeContext(info.folder, session.id))
        return true
      } catch (e) {
        toast('error', cleanError(e))
        return false
      } finally {
        setBusy(false)
      }
    }
    const actions: StepActions = {
      session,
      info,
      busy: busy || !!active,
      flushers,
      generate: (kind, instruction) => {
        if (!startRun(info.folder, session.id, kind, instruction))
          toast('info', 'C’è già una scrittura in corso su questo planning: aspetta che finisca.')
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
    /** «Scarta»: cancella nella repo i file creati da questo planning. Dopo la conferma. */
    const discard = async () => {
      const ok = await askConfirm({
        title: 'Scartare il planning?',
        text: 'Cancello dalla repo i file che questo planning ha creato. I file che hai modificato dopo restano dove sono. Il planning resta nell’elenco.',
        confirmLabel: 'Scarta',
        danger: true,
      })
      if (!ok) return
      await run(async () => {
        const out = await api.discard(info.folder, session.id)
        const kept = out.kept.length ? `, ${out.kept.length} lasciati perché modificati` : ''
        toast('success', `${out.removed.length} file eliminati${kept}.`)
      })
    }
    const executing = !!execution?.running && execution.sessionId === session.id
    const stop = () =>
      run(async () => {
        await cancelRun(session.id)
        if (executing) await abortExecution(session.id)
        for (const flush of flushers) await flush()
        // ciò che il salvataggio automatico non ha ancora scritto va salvato prima di uscire
        if (session.step === 'requirements' && draft.current) await save(draft.current)
        draft.current = null
        await api.setPaused(info.folder, session.id, true)
        setOpenPlanning(null)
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
        onDiscard={() => void discard()}
      >
        {active ? (
          <WritingPane run={active} onCancel={() => void cancelRun(session.id)} />
        ) : session.step === 'context' ? (
          <ContextStep
            key={session.id}
            session={session}
            busy={busy}
            onWrite={writeContext}
            onContinue={() => void run(async () => keep(await api.advance(info.folder, session.id)))}
          />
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
              setOpenPlanning(null)
              void inspect(info.folder)
            }}
          />
        )}
      </StepWizard>
    )
  }

  /** «Cancella tutto»: elimina per sempre la cartella `.devhub` della repo (tutti i planning). */
  const wipe = async () => {
    if (!info) return
    const ok = await askConfirm({
      title: 'Cancellare tutti i planning?',
      text: `Elimino per sempre la cartella .devhub di «${info.name}»: tutti i planning, attivi e archiviati, e i loro documenti. Non si può annullare.`,
      confirmLabel: 'Cancella tutto',
      danger: true,
    })
    if (!ok) return
    await run(async () => {
      await window.desktop.planning.wipe(info.folder)
      setOpenPlanning(null)
      setSession(null)
      await inspect(info.folder)
      toast('success', 'Cartella .devhub eliminata.')
    })
  }

  // voci del menu «Altro» di questa sezione: l'elenco si rilegge o la cartella dei planning si apre
  const planningMenu: MenuGroup[] = info
    ? [
        {
          items: [
            {
              label: 'Cancella tutto',
              icon: Trash2,
              hint: 'Elimina la cartella .devhub della repo',
              onSelect: () => void wipe(),
            },
          ],
        },
        {
          items: [
            {
              label: 'Aggiorna l’elenco',
              icon: RefreshCw,
              hint: 'Rilegge i planning della cartella',
              onSelect: () => setListRev((v) => v + 1),
            },
            {
              label: 'Apri la cartella dei planning',
              icon: FolderOpen,
              hint: '.devhub/planning nella cartella attiva',
              onSelect: () =>
                void window.desktop.planning
                  .reveal(info.folder)
                  .catch((e: unknown) => toast('error', cleanError(e))),
            },
          ],
        },
      ]
    : []

  return (
    <div className="h-full space-y-4 overflow-y-auto px-6 py-5">
      <PageHeader
        title="Planning"
        text="Pianifica un lavoro su una cartella, passo per passo: requisiti, piano, task, esecuzione e documenti. Più planning possono girare insieme, anche sulla stessa cartella."
      >
        <FolderMenus dir={info?.folder ?? workFolder} current="planning" altro={planningMenu} />
      </PageHeader>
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
        !error && (
          <p className="text-slate-500 text-sm">
            {workFolder ? 'Carico i planning…' : 'Scegli la cartella di lavoro dalla barra laterale.'}
          </p>
        )
      )}
      {info?.sessionError && (
        <p role="alert" className="text-amber-300 text-sm">
          {info.sessionError}
        </p>
      )}
      <h2 className="font-semibold text-slate-200">Nuovo planning</h2>
      <ScenarioSelector disabled={!info || busy} onSelect={(s) => void start(s)} />
      <PlanningList busy={busy} refresh={listRefresh} onResume={(folder, id) => void resumeAt(folder, id)} />
    </div>
  )
}
