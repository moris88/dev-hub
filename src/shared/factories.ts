import type { Note, Project, Sprint, Task } from './types'

export const PALETTE = [
  '#6366f1',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#06b6d4',
  '#a855f7',
  '#ec4899',
  '#84cc16',
]

export const newId = (): string => crypto.randomUUID()
export const nowIso = (): string => new Date().toISOString()

export function newTask(partial: Partial<Task> = {}): Task {
  return {
    id: newId(),
    title: '',
    description: '',
    completed: false,
    createdAt: nowIso(),
    updatedAt: null,
    completedAt: null,
    dueDate: null,
    notify: false,
    priority: 'medium',
    status: 'todo',
    subtasks: [],
    tags: [],
    comments: [],
    attachments: [],
    timeEntries: [],
    recurrence: null,
    projectId: null,
    sprintId: null,
    estimateMinutes: null,
    noteId: null,
    estimateId: null,
    deletedAt: null,
    ...partial,
  }
}

export function newProject(partial: Partial<Project> = {}): Project {
  return {
    id: newId(),
    name: '',
    description: '',
    color: PALETTE[0] ?? '#6366f1',
    status: 'active',
    tags: [],
    createdAt: nowIso(),
    updatedAt: null,
    deletedAt: null,
    ...partial,
  }
}

export function newSprint(projectId: string, partial: Partial<Sprint> = {}): Sprint {
  return {
    id: newId(),
    name: '',
    color: PALETTE[1] ?? '#10b981',
    description: '',
    startDate: null,
    dueDate: null,
    status: 'planning',
    projectId,
    estimateId: null,
    createdAt: nowIso(),
    updatedAt: null,
    deletedAt: null,
    ...partial,
  }
}

export function newNote(partial: Partial<Note> = {}): Note {
  const now = nowIso()
  return {
    id: newId(),
    title: '',
    content: '',
    color: 'sand',
    tags: [],
    dueDate: null,
    pinned: false,
    taskId: null,
    attachments: [],
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    ...partial,
  }
}
