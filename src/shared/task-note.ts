import { newNote } from './factories'
import type { Note, Task } from './types'

/** La copia di un task come nota adesiva: testo, sottotask, tag e scadenza. Gli allegati si copiano a parte. */
export function noteFromTask(task: Task): Note {
  const subtasks = task.subtasks.map((s) => `- [${s.completed ? 'x' : ' '}] ${s.title}`).join('\n')
  return newNote({
    title: task.title,
    content: [task.description.trim(), subtasks].filter(Boolean).join('\n\n'),
    tags: [...task.tags],
    dueDate: task.dueDate,
    taskId: task.id,
  })
}
