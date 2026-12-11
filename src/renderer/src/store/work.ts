import { newTask, nowIso } from '@shared/factories'
import { cleanLogItems, logTask, type TaskLogItem } from '@shared/planner/retro-stats'
import { closeEntries, isRunning, nextOccurrence, startEntry } from '@shared/time'
import type { Estimate, Project, Sprint, Task, TimeEntry } from '@shared/types'
import { useAtom } from 'jotai'
import { useCallback } from 'react'
import { estimatesAtom, projectsAtom, sprintsAtom, tasksAtom } from './atoms'

const upsert = <T extends { id: string }>(list: T[], item: T): T[] =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [item, ...list]

/** Chiusura di un task: ferma il cronometro e, se ricorrente, crea la prossima occorrenza. */
function finish(task: Task, all: Task[]): Task[] {
  const closed = closeEntries(task)
  const next = nextOccurrence(closed)
  const out = all.map((t) => (t.id === closed.id ? closed : t))
  return next ? [next, ...out] : out
}

/** Cestino unico: ogni entità ha `deletedAt`; eliminare un progetto porta con sé sprint e task. */
export function useWork() {
  const [tasks, setTasks] = useAtom(tasksAtom)
  const [projects, setProjects] = useAtom(projectsAtom)
  const [sprints, setSprints] = useAtom(sprintsAtom)
  const [estimates, setEstimates] = useAtom(estimatesAtom)

  const saveTask = useCallback(
    (task: Task) => {
      const done = task.status === 'done'
      const next: Task = {
        ...task,
        completed: done,
        completedAt: done ? (task.completedAt ?? nowIso()) : null,
        updatedAt: nowIso(),
      }
      setTasks((all) => {
        const wasDone = all.find((t) => t.id === task.id)?.completed ?? false
        const saved = upsert(all, next)
        return done && !wasDone ? finish(next, saved) : saved
      })
      return next
    },
    [setTasks],
  )

  const toggleTask = useCallback(
    (id: string) =>
      setTasks((all) => {
        const t = all.find((x) => x.id === id)
        if (!t) return all
        const done = !t.completed
        const next: Task = {
          ...t,
          completed: done,
          status: done ? 'done' : 'todo',
          completedAt: done ? nowIso() : null,
          updatedAt: nowIso(),
        }
        const saved = all.map((x) => (x.id === id ? next : x))
        return done ? finish(next, saved) : saved
      }),
    [setTasks],
  )

  /** «Registra» del Planner: tempo reale del giorno e, con «terminato», chiusura (con l'eventuale ricorrenza). */
  const logTasks = useCallback(
    (day: string, items: TaskLogItem[]) =>
      setTasks((all) =>
        cleanLogItems(items).reduce((list, item) => {
          const current = list.find((t) => t.id === item.taskId)
          if (!current) return list
          const next = logTask(current, day, item)
          const saved = list.map((t) => (t.id === next.id ? next : t))
          return item.done && !current.completed ? finish(next, saved) : saved
        }, all),
      ),
    [setTasks],
  )

  const addTasks = useCallback((list: Task[]) => setTasks((all) => [...list, ...all]), [setTasks])

  /** Avvia il cronometro sul task (e ferma quello eventualmente in corso altrove). */
  const startTimer = useCallback(
    (id: string) =>
      setTasks((all) =>
        all.map((t) => {
          if (t.id === id) {
            const started = startEntry(t)
            return t.status === 'backlog' || t.status === 'todo'
              ? { ...started, status: 'progress' }
              : started
          }
          return isRunning(t) ? closeEntries(t) : t
        }),
      ),
    [setTasks],
  )
  const stopTimer = useCallback(
    () => setTasks((all) => all.map((t) => (isRunning(t) ? closeEntries(t) : t))),
    [setTasks],
  )
  const setTimeEntries = useCallback(
    (id: string, entries: TimeEntry[]) =>
      setTasks((all) =>
        all.map((t) => (t.id === id ? { ...t, timeEntries: entries, updatedAt: nowIso() } : t)),
      ),
    [setTasks],
  )

  const removeTask = useCallback(
    (id: string) => setTasks((all) => all.map((t) => (t.id === id ? { ...t, deletedAt: nowIso() } : t))),
    [setTasks],
  )
  const restoreTask = useCallback(
    (id: string) => setTasks((all) => all.map((t) => (t.id === id ? { ...t, deletedAt: null } : t))),
    [setTasks],
  )
  const purgeTask = useCallback(
    (id: string) => {
      void window.desktop.attachments.removeTask(id).catch(() => undefined)
      setTasks((all) => all.filter((t) => t.id !== id))
    },
    [setTasks],
  )

  const saveProject = useCallback(
    (project: Project) => setProjects((all) => upsert(all, { ...project, updatedAt: nowIso() })),
    [setProjects],
  )

  const removeProject = useCallback(
    (id: string) => {
      const at = nowIso()
      setProjects((all) => all.map((p) => (p.id === id ? { ...p, deletedAt: at } : p)))
      setSprints((all) => all.map((s) => (s.projectId === id && !s.deletedAt ? { ...s, deletedAt: at } : s)))
      setTasks((all) => all.map((t) => (t.projectId === id && !t.deletedAt ? { ...t, deletedAt: at } : t)))
    },
    [setProjects, setSprints, setTasks],
  )
  /** Ripristina il progetto e ciò che era stato eliminato insieme a lui (stesso istante). */
  const restoreProject = useCallback(
    (id: string) => {
      const at = projects.find((p) => p.id === id)?.deletedAt
      setProjects((all) => all.map((p) => (p.id === id ? { ...p, deletedAt: null } : p)))
      setSprints((all) =>
        all.map((s) => (s.projectId === id && s.deletedAt === at ? { ...s, deletedAt: null } : s)),
      )
      setTasks((all) =>
        all.map((t) => (t.projectId === id && t.deletedAt === at ? { ...t, deletedAt: null } : t)),
      )
    },
    [projects, setProjects, setSprints, setTasks],
  )
  const purgeProject = useCallback(
    (id: string) => {
      setProjects((all) => all.filter((p) => p.id !== id))
      setSprints((all) => all.filter((s) => s.projectId !== id))
      for (const t of tasks) {
        if (t.projectId === id) void window.desktop.attachments.removeTask(t.id).catch(() => undefined)
      }
      setTasks((all) => all.filter((t) => t.projectId !== id))
    },
    [setProjects, setSprints, setTasks, tasks],
  )

  const saveSprint = useCallback(
    (sprint: Sprint) => setSprints((all) => upsert(all, { ...sprint, updatedAt: nowIso() })),
    [setSprints],
  )
  const addSprints = useCallback((list: Sprint[]) => setSprints((all) => [...list, ...all]), [setSprints])
  const removeSprint = useCallback(
    (id: string) => {
      setSprints((all) => all.map((s) => (s.id === id ? { ...s, deletedAt: nowIso() } : s)))
      setTasks((all) => all.map((t) => (t.sprintId === id ? { ...t, sprintId: null } : t)))
    },
    [setSprints, setTasks],
  )
  const restoreSprint = useCallback(
    (id: string) => setSprints((all) => all.map((s) => (s.id === id ? { ...s, deletedAt: null } : s))),
    [setSprints],
  )
  const purgeSprint = useCallback(
    (id: string) => setSprints((all) => all.filter((s) => s.id !== id)),
    [setSprints],
  )

  const saveEstimate = useCallback(
    (estimate: Estimate) => setEstimates((all) => upsert(all, { ...estimate, updatedAt: nowIso() })),
    [setEstimates],
  )
  const removeEstimate = useCallback(
    (id: string) => setEstimates((all) => all.map((e) => (e.id === id ? { ...e, deletedAt: nowIso() } : e))),
    [setEstimates],
  )
  const restoreEstimate = useCallback(
    (id: string) => setEstimates((all) => all.map((e) => (e.id === id ? { ...e, deletedAt: null } : e))),
    [setEstimates],
  )
  const purgeEstimate = useCallback(
    (id: string) => {
      setEstimates((all) => all.filter((e) => e.id !== id))
      void window.desktop.attachments.removeTask(id).catch(() => undefined) // file allegati della stima
    },
    [setEstimates],
  )

  return {
    tasks,
    projects,
    sprints,
    estimates,
    saveTask,
    addTasks,
    toggleTask,
    logTasks,
    startTimer,
    stopTimer,
    setTimeEntries,
    removeTask,
    restoreTask,
    purgeTask,
    saveProject,
    removeProject,
    restoreProject,
    purgeProject,
    saveSprint,
    addSprints,
    removeSprint,
    restoreSprint,
    purgeSprint,
    saveEstimate,
    removeEstimate,
    restoreEstimate,
    purgeEstimate,
    newTask,
  }
}
