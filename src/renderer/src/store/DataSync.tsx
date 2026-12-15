import type { CollectionMap, CollectionName, PlannerData, WeekPlannerData } from '@shared/types'
import { type PrimitiveAtom, useAtom, useSetAtom } from 'jotai'
import { useEffect, useRef, useState } from 'react'
import { StartupScreen } from '../components/StartupScreen'
import { useIntroDone, VIEWS_DELAY_MS } from '../lib/startup'
import {
  contactsAtom,
  docFoldersAtom,
  docsAtom,
  emailsAtom,
  estimatesAtom,
  loadedAtom,
  mailAccountsAtom,
  mailMessagesAtom,
  notesAtom,
  plannerDataAtom,
  projectsAtom,
  promptsAtom,
  requestsAtom,
  settingsAtom,
  snippetsAtom,
  sprintsAtom,
  tasksAtom,
  toastsAtom,
} from './atoms'

const DEBOUNCE_MS = 250

type Baselines = {
  projects?: CollectionMap['projects'][]
  sprints?: CollectionMap['sprints'][]
  tasks?: CollectionMap['tasks'][]
  estimates?: CollectionMap['estimates'][]
  plannerSettings?: PlannerData
  weeks?: Record<string, WeekPlannerData>
}

/** Salva la collezione quando cambia, con un breve ritardo per raggruppare le modifiche. */
function usePersistCollection<K extends CollectionName>(
  name: K,
  atom: PrimitiveAtom<CollectionMap[K][]>,
  ready: boolean,
  baselines: { current: Baselines },
  onError: (e: unknown) => void,
) {
  const [items] = useAtom(atom)
  useEffect(() => {
    const saved = baselines.current[name] as CollectionMap[K][] | undefined
    if (!ready || saved === undefined || Object.is(items, saved)) return
    const timer = setTimeout(() => {
      ;(baselines.current as Record<string, unknown>)[name] = items
      window.desktop.data.writeCollection(name, items).catch(onError)
    }, DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [items, ready, name, baselines, onError])
}

/**
 * Carica tutti i dati all'avvio e li salva su disco a ogni modifica (con un breve ritardo).
 * Le note sono gestite a parte: un file per nota, salvato direttamente dalle azioni.
 */
export function DataSync({ children }: { children: React.ReactNode }) {
  const [loaded, setLoaded] = useAtom(loadedAtom)
  // Dati pronti e presentazione finita: un secondo di completamento, poi si aprono le viste (una volta sola).
  const introDone = useIntroDone()
  const ready = loaded && introDone
  const [viewsOpen, setViewsOpen] = useState(false)
  useEffect(() => {
    if (!ready) return
    const timer = setTimeout(() => setViewsOpen(true), VIEWS_DELAY_MS)
    return () => clearTimeout(timer)
  }, [ready])
  const setProjects = useSetAtom(projectsAtom)
  const setSprints = useSetAtom(sprintsAtom)
  const setTasks = useSetAtom(tasksAtom)
  const setEstimates = useSetAtom(estimatesAtom)
  const setNotes = useSetAtom(notesAtom)
  const setDocs = useSetAtom(docsAtom)
  const setDocFolders = useSetAtom(docFoldersAtom)
  const setEmails = useSetAtom(emailsAtom)
  const setSnippets = useSetAtom(snippetsAtom)
  const setPrompts = useSetAtom(promptsAtom)
  const setMailAccounts = useSetAtom(mailAccountsAtom)
  const setMailMessages = useSetAtom(mailMessagesAtom)
  const setContacts = useSetAtom(contactsAtom)
  const setRequests = useSetAtom(requestsAtom)
  const setSettings = useSetAtom(settingsAtom)
  const setPlanner = useSetAtom(plannerDataAtom)
  const setToasts = useSetAtom(toastsAtom)
  const [planner] = useAtom(plannerDataAtom)

  const baselines = useRef<Baselines>({})

  const reportError = useRef((e: unknown) => {
    const text = e instanceof Error ? e.message : 'Salvataggio non riuscito.'
    setToasts((t) => [
      ...t,
      {
        id: crypto.randomUUID(),
        kind: 'error',
        text: `Salvataggio non riuscito: ${text}`,
      },
    ])
  }).current

  // Caricamento iniziale (e ricaricamento se cambia la cartella dati).
  useEffect(() => {
    let cancelled = false
    const load = async () => {
      const data = await window.desktop.data.loadAll()
      if (cancelled) return
      baselines.current = {
        projects: data.projects,
        sprints: data.sprints,
        tasks: data.tasks,
        estimates: data.estimates,
        weeks: data.weeks,
      }
      const plannerData: PlannerData = {
        settings: data.settings.planner,
        weeks: data.weeks,
        retrospectiveAlertWeek: data.settings.retrospectiveAlertWeek,
      }
      baselines.current.plannerSettings = plannerData
      setProjects(data.projects)
      setSprints(data.sprints)
      setTasks(data.tasks)
      setEstimates(data.estimates)
      setNotes(data.notes)
      setDocs(Array.isArray(data.documents) ? data.documents : [])
      setDocFolders(Array.isArray(data.docFolders) ? data.docFolders : [])
      setEmails(Array.isArray(data.emails) ? data.emails : [])
      setSnippets(Array.isArray(data.snippets) ? data.snippets : [])
      setPrompts(Array.isArray(data.prompts) ? data.prompts : [])
      setMailAccounts(Array.isArray(data.mailAccounts) ? data.mailAccounts : [])
      setMailMessages(Array.isArray(data.mailMessages) ? data.mailMessages : [])
      setContacts(Array.isArray(data.contacts) ? data.contacts : [])
      setRequests(Array.isArray(data.requests) ? data.requests : [])
      setSettings(data.settings)
      setPlanner(plannerData)
      setLoaded(true)
    }
    void load().catch(reportError)
    // Ricaricamento senza azzerare `loaded`: così la vista aperta non viene smontata (e non torna al «Caricamento»).
    const off = window.desktop.onDataDirChanged(() => {
      void load().catch(reportError)
    })
    return () => {
      cancelled = true
      off()
    }
  }, [
    setProjects,
    setSprints,
    setTasks,
    setEstimates,
    setNotes,
    setDocs,
    setEmails,
    setSnippets,
    setPrompts,
    setMailAccounts,
    setMailMessages,
    setContacts,
    setRequests,
    setSettings,
    setPlanner,
    setLoaded,
    reportError,
    setDocFolders,
  ])

  // Le note cambiano anche dai post-it sul desktop.
  useEffect(
    () => window.desktop.onNotesChanged(() => void window.desktop.notes.list().then(setNotes)),
    [setNotes],
  )

  usePersistCollection('projects', projectsAtom, loaded, baselines, reportError)
  usePersistCollection('sprints', sprintsAtom, loaded, baselines, reportError)
  usePersistCollection('tasks', tasksAtom, loaded, baselines, reportError)
  usePersistCollection('estimates', estimatesAtom, loaded, baselines, reportError)

  // Planner: impostazioni + promemoria in settings.json, ogni settimana nel proprio file.
  useEffect(() => {
    if (!loaded) return
    const base = baselines.current.plannerSettings
    if (!base || Object.is(base, planner)) return
    const timer = setTimeout(() => {
      const previous = baselines.current.plannerSettings
      baselines.current.plannerSettings = planner
      const tasks: Promise<unknown>[] = []
      if (
        !previous ||
        previous.settings !== planner.settings ||
        previous.retrospectiveAlertWeek !== planner.retrospectiveAlertWeek
      ) {
        tasks.push(
          window.desktop.data.saveSettings({
            planner: planner.settings,
            retrospectiveAlertWeek: planner.retrospectiveAlertWeek,
          }),
        )
      }
      const saved = baselines.current.weeks ?? {}
      for (const [key, week] of Object.entries(planner.weeks)) {
        if (saved[key] !== week) tasks.push(window.desktop.data.saveWeek(key, week))
      }
      for (const key of Object.keys(saved)) {
        if (!(key in planner.weeks)) tasks.push(window.desktop.data.deleteWeek(key))
      }
      baselines.current.weeks = planner.weeks
      Promise.all(tasks).catch(reportError)
    }, DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [planner, loaded, reportError])

  if (!viewsOpen) return <StartupScreen busy={!loaded} ready={ready} />
  return <>{children}</>
}
