/** Sezione Allegati: i file nella cartella dati e a cosa sono collegati. Codice puro. */
import type { Attachment, Doc, Estimate, MailMessage, Note, Task } from './types'

/** Cartella (in `attachments/`) delle catture dal «+» e dal menu dell'icona, e dei file senza task o nota. */
export const CAPTURES_OWNER = 'catture'
/** Cartella dei file scaricati dal browser dell'app e salvati negli allegati. */
export const DOWNLOADS_OWNER = 'download'
/** Cartella dell'audio delle registrazioni delle riunioni (collegato alla trascrizione con `audioId`). */
export const MEETINGS_AUDIO_OWNER = 'riunioni'

export interface StoredFile extends Attachment {
  ownerId: string
}

export type FileSource =
  | 'capture'
  | 'download'
  | 'meeting'
  | 'task'
  | 'note'
  | 'doc'
  | 'estimate'
  | 'mail'
  | 'orphan'

export const SOURCE_LABEL: Record<FileSource, string> = {
  capture: 'Catture e file liberi',
  download: 'Download dal browser',
  meeting: 'Registrazioni delle riunioni',
  task: 'Task',
  note: 'Note adesive',
  doc: 'Documenti',
  estimate: 'Stime AI',
  mail: 'Email',
  orphan: 'Non collegati',
}

export interface ListedFile extends StoredFile {
  source: FileSource
  /** Titolo del task, della nota o della stima. */
  owner: string
  /** L'elemento a cui è collegato è nel cestino. */
  trashed: boolean
}

export function classifyFiles(
  files: StoredFile[],
  data: {
    tasks: Task[]
    notes: Note[]
    estimates: Estimate[]
    mails?: MailMessage[]
    docs?: Doc[]
  },
): ListedFile[] {
  const tasks = new Map(data.tasks.map((t) => [t.id, t]))
  const notes = new Map(data.notes.map((n) => [n.id, n]))
  const estimates = new Map(data.estimates.map((e) => [e.input.sourceId ?? e.id, e]))
  const mails = new Map((data.mails ?? []).map((m) => [m.id, m]))
  const docs = new Map((data.docs ?? []).map((d) => [d.id, d]))
  return files.map((file) => {
    const as = (source: FileSource, owner: string, trashed = false, name = file.name): ListedFile => ({
      ...file,
      name,
      source,
      owner,
      trashed,
    })
    if (file.ownerId === CAPTURES_OWNER) return as('capture', '')
    if (file.ownerId === DOWNLOADS_OWNER) return as('download', '')
    if (file.ownerId === MEETINGS_AUDIO_OWNER) return as('meeting', '')
    // collegato solo se l'elemento elenca davvero quel file
    const find = (list: Attachment[] | undefined) => list?.find((a) => a.id === file.id)
    const task = tasks.get(file.ownerId)
    const inTask = find(task?.attachments)
    if (task && inTask) return as('task', task.title, !!task.deletedAt, inTask.name)
    const note = notes.get(file.ownerId)
    const inNote = find(note?.attachments)
    if (note && inNote)
      return as('note', note.title || note.content.split('\n')[0] || 'Nota', !!note.deletedAt, inNote.name)
    const doc = docs.get(file.ownerId)
    const inDoc = find(doc?.attachments)
    if (doc && inDoc) return as('doc', doc.title || 'Documento', !!doc.deletedAt, inDoc.name)
    const estimate = estimates.get(file.ownerId)
    const inEstimate = find(estimate?.input.files)
    if (estimate && inEstimate) return as('estimate', estimate.name, !!estimate.deletedAt, inEstimate.name)
    const mail = mails.get(file.ownerId)
    const inMail = mail?.attachments.find((a) => a.savedId === file.id)
    if (mail && inMail) return as('mail', mail.subject || '(senza oggetto)', !!mail.deletedAt, inMail.name)
    return as('orphan', '')
  })
}

export function usageBySource(files: ListedFile[]): { source: FileSource; count: number; bytes: number }[] {
  return (Object.keys(SOURCE_LABEL) as FileSource[]).map((source) => {
    const own = files.filter((f) => f.source === source)
    return { source, count: own.length, bytes: totalBytes(own) }
  })
}

export const totalBytes = (files: { size: number }[]): number => files.reduce((n, f) => n + f.size, 0)
