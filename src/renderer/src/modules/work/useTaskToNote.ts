import { noteFromTask } from '@shared/task-note'
import type { Task } from '@shared/types'
import { useCallback, useRef } from 'react'
import { useToast } from '../../components/ui'
import { useNotes } from '../../store/notes'
import { cleanError } from '../git/HistoryTab'

/** Copia un task in una nuova nota adesiva (allegati compresi) e la mostra come post-it. Il task resta. */
export function useTaskToNote(): (task: Task) => Promise<void> {
  const { save } = useNotes()
  const toast = useToast()
  const busy = useRef(false)
  return useCallback(
    async (task: Task) => {
      if (busy.current) return
      busy.current = true
      try {
        let note = await save(noteFromTask(task))
        let missing = 0
        if (task.attachments.length) {
          try {
            const attachments = await window.desktop.attachments.copy(
              task.id,
              note.id,
              task.attachments.map((a) => a.id),
            )
            missing = task.attachments.length - attachments.length
            note = await save({ ...note, attachments })
          } catch {
            missing = task.attachments.length
          }
        }
        if (missing) toast('error', `Nota adesiva creata, ma ${missing} allegati non sono stati copiati.`)
        else toast('success', 'Task copiato in una nota adesiva.')
        await window.desktop.sticky.open(note.id)
      } catch (e) {
        toast('error', cleanError(e))
      } finally {
        busy.current = false
      }
    },
    [save, toast],
  )
}
