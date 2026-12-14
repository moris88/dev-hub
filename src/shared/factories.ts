import { CSV_SOURCE_ID, type SqlConnection, type SqlQuery } from './sql'
import type {
  ApiCollection,
  ApiEnvironment,
  ApiRequest,
  Doc,
  DocFolder,
  EmailDraft,
  Note,
  Project,
  Prompt,
  Snippet,
  Sprint,
  Task,
} from './types'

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
    githubIssue: null,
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

export function newDoc(partial: Partial<Doc> = {}): Doc {
  const now = nowIso()
  return {
    id: newId(),
    title: '',
    content: '',
    tags: [],
    attachments: [],
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    folderId: null,
    ...partial,
  }
}

export function newDocFolder(partial: Partial<DocFolder> = {}): DocFolder {
  const now = nowIso()
  return { id: newId(), name: '', createdAt: now, updatedAt: now, ...partial }
}

export function newEmail(partial: Partial<EmailDraft> = {}): EmailDraft {
  const now = nowIso()
  return {
    id: newId(),
    title: '',
    tags: [],
    context: '',
    mode: 'refine',
    draft: '',
    instructions: '',
    persona: 'dev',
    tone: 'friendly',
    detail: 'balanced',
    language: 'it',
    structure: 'paragraphs',
    keywords: '',
    generateSubject: true,
    subject: '',
    result: '',
    resultSource: null,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    reply: null,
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

export const DEFAULT_SNIPPET_CODE = "console.log('Ciao da Node', process.version)\n"

export function newSnippet(partial: Partial<Snippet> = {}): Snippet {
  const now = nowIso()
  return {
    id: newId(),
    title: '',
    tags: [],
    code: DEFAULT_SNIPPET_CODE,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    ...partial,
  }
}

export function newApiCollection(partial: Partial<ApiCollection> = {}): ApiCollection {
  const now = nowIso()
  return {
    id: newId(),
    name: '',
    description: '',
    baseUrl: '',
    variables: [],
    createdAt: now,
    updatedAt: now,
    ...partial,
  }
}

export function newApiEnvironment(partial: Partial<ApiEnvironment> = {}): ApiEnvironment {
  const now = nowIso()
  return {
    id: newId(),
    name: '',
    variables: [],
    createdAt: now,
    updatedAt: now,
    ...partial,
  }
}

export function newApiRequest(partial: Partial<ApiRequest> = {}): ApiRequest {
  const now = nowIso()
  return {
    id: newId(),
    title: '',
    tags: [],
    collectionId: null,
    method: 'GET',
    url: '',
    params: [],
    pathVars: [],
    headers: [],
    bodyType: 'none',
    body: '',
    form: [],
    auth: { type: 'none', token: '', username: '', password: '' },
    timeoutSec: 30,
    followRedirects: true,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    ...partial,
  }
}

export function newSqlQuery(partial: Partial<SqlQuery> = {}): SqlQuery {
  const now = nowIso()
  return {
    id: newId(),
    title: '',
    sql: '',
    source: CSV_SOURCE_ID,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    ...partial,
  }
}

export function newSqlConnection(partial: Partial<SqlConnection> = {}): SqlConnection {
  const now = nowIso()
  return {
    id: newId(),
    name: '',
    engine: 'postgres',
    file: '',
    host: 'localhost',
    port: 5432,
    database: '',
    user: '',
    password: '',
    ssl: false,
    createdAt: now,
    updatedAt: now,
    ...partial,
  }
}

export function newPrompt(partial: Partial<Prompt> = {}): Prompt {
  const now = nowIso()
  return {
    id: newId(),
    title: '',
    kind: 'other',
    tags: [],
    text: '',
    variables: [],
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    ...partial,
  }
}
