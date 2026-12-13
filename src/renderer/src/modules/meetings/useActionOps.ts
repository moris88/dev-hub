import type { MeetingGroup, openActionsOf } from '@shared/meeting-groups'
import type { ProjectMeetings } from '@shared/meetings'
import type { Task } from '@shared/types'
import { useState } from 'react'
import { useWork } from '../../store/work'
import { taskFromAction } from './meetingHelpers'

export type OpenAction = ReturnType<typeof openActionsOf>[number]
type Run = (op: () => Promise<ProjectMeetings>) => Promise<ProjectMeetings | null>

/** Task in bozza aperto dalla riga di un'azione: il form resta dentro la sezione Riunioni. */
export interface ActionTaskDraft {
  task: Task
  group: MeetingGroup
  item: OpenAction
}

/** Operazioni su un'azione aperta: creare il task (form precompilato in popup) oppure scartarla. */
export function useActionOps(run: Run) {
  const work = useWork()
  const [draft, setDraft] = useState<ActionTaskDraft | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const createTask = (group: MeetingGroup, item: OpenAction) => {
    setDraft({ task: taskFromAction(group, item.row, item.transcript, item.action), group, item })
  }

  /** Salva il task e chiude l'azione: sparisce dalla lista senza cambiare sezione. */
  const saveTask = (task: Task) => {
    if (!draft) return
    const { group, item } = draft
    work.saveTask(task)
    setDraft(null)
    void run(() =>
      window.desktop.meetings.setActionStatus(
        group.key,
        item.row.id,
        item.transcript?.id ?? '',
        item.action.id,
        { status: 'task', taskId: task.id },
      ),
    )
  }

  const dismiss = async (group: MeetingGroup, item: OpenAction) => {
    setBusy(item.action.id)
    try {
      await run(() =>
        window.desktop.meetings.setActionStatus(
          group.key,
          item.row.id,
          item.transcript?.id ?? '',
          item.action.id,
          {
            status: 'dismissed',
            taskId: null,
          },
        ),
      )
    } finally {
      setBusy(null)
    }
  }

  return { busy, draft, createTask, saveTask, closeTask: () => setDraft(null), dismiss }
}
