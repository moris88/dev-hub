import { buildMeetingGroups, plannedMeetings } from '@shared/meeting-groups'
import type { ProjectMeetings } from '@shared/meetings'
import { useAtomValue } from 'jotai'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useToast } from '../../components/ui'
import { plannerDataAtom, projectsAtom } from '../../store/atoms'

/** Riunioni salvate (per progetto) unite agli eventi Meeting del Planner, con un'operazione che aggiorna la lista. */
export function useMeetings() {
  const [stored, setStored] = useState<ProjectMeetings[]>([])
  const [loaded, setLoaded] = useState(false)
  const planner = useAtomValue(plannerDataAtom)
  const projects = useAtomValue(projectsAtom)
  const toast = useToast()

  useEffect(() => {
    let alive = true
    window.desktop.meetings
      .list()
      .then((list) => alive && setStored(list))
      .catch(() => toast('error', 'Non riesco a leggere le riunioni.'))
      .finally(() => alive && setLoaded(true))
    return () => {
      alive = false
    }
  }, [toast])

  // Modifiche fatte altrove (es. task creato da un'azione): la lista si aggiorna senza cambiare vista.
  useEffect(
    () =>
      window.desktop.onDataDirChanged(() => {
        window.desktop.meetings
          .list()
          .then((list) => setStored(list))
          .catch(() => undefined)
      }),
    [],
  )

  const upsert = useCallback(
    (pm: ProjectMeetings) => setStored((all) => [pm, ...all.filter((p) => p.id !== pm.id)]),
    [],
  )

  /** Esegue un'operazione sul main; in caso di errore mostra il messaggio e restituisce null. */
  const run = useCallback(
    async (operation: () => Promise<ProjectMeetings>): Promise<ProjectMeetings | null> => {
      try {
        const pm = await operation()
        upsert(pm)
        return pm
      } catch (error) {
        toast('error', error instanceof Error ? error.message : 'Operazione non riuscita.')
        return null
      }
    },
    [toast, upsert],
  )

  const groups = useMemo(
    () => buildMeetingGroups(plannedMeetings(planner.weeks), projects, stored),
    [planner.weeks, projects, stored],
  )

  return { loaded, stored, groups, run }
}
