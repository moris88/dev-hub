// Accesso remoto: operazioni sui dati chiamate dal server HTTP. Rilegge sempre dal disco
// e dopo ogni scrittura avvisa le finestre, che ricaricano.
import { type Alarm, newAlarm } from '@shared/alarms'
import { newDoc, newEmail, newId, newNote, newTask, nowIso } from '@shared/factories'
import { IPC } from '@shared/ipc'
import {
  parseAlarmPatch,
  parseEmailPatch,
  parseEventInput,
  parseTaskPatch,
  parseTextPatch,
  type TextPatch,
  weekKeyOf,
} from '@shared/remote'
import type { Doc, Note, WeekPlannerData } from '@shared/types'
import { getStorage } from './app-config'

export interface ApiResult {
  status: number
  body: unknown
}

type Notify = (channel: string) => void

const ok = (body: unknown): ApiResult => ({ status: 200, body })
const notFound = (): ApiResult => ({
  status: 404,
  body: { error: 'Elemento non trovato.' },
})
const bad = (error: string): ApiResult => ({ status: 400, body: { error } })
const alive = <T extends { deletedAt: string | null }>(items: T[]) => items.filter((i) => !i.deletedAt)
const byUpdated = <T extends { updatedAt: string | null; createdAt: string }>(a: T, b: T) =>
  (b.updatedAt ?? b.createdAt).localeCompare(a.updatedAt ?? a.createdAt)

const emptyWeek = (): WeekPlannerData => ({
  projects: [],
  events: [],
  declinedFixed: [],
  planAlerts: [],
  retrospective: { nextWeek: '' },
})

/** Note e documenti: stesso schema (titolo + Markdown, cestino con `deletedAt`). */
async function textItems<T extends Note | Doc>(
  method: string,
  id: string | undefined,
  body: unknown,
  list: T[],
  save: (item: T) => Promise<T>,
  create: (patch: TextPatch) => T,
  done: () => void,
): Promise<ApiResult> {
  if (method === 'GET' && !id) return ok(alive(list).sort(byUpdated))
  if (method === 'POST' && !id) {
    const saved = await save(create(parseTextPatch(body)))
    done()
    return ok(saved)
  }
  const item = list.find((i) => i.id === id && !i.deletedAt)
  if (!item) return notFound()
  const now = nowIso()
  if (method === 'PATCH' || method === 'DELETE') {
    const patch = method === 'PATCH' ? parseTextPatch(body) : { deletedAt: now }
    const saved = await save({ ...item, ...patch, updatedAt: now })
    done()
    return ok(method === 'PATCH' ? saved : { ok: true })
  }
  return { status: 405, body: { error: 'Operazione non disponibile.' } }
}

/** Smista una richiesta `/api/...` (esclusi i file). `parts` = segmenti dopo `/api/`. */
export async function handleData(
  method: string,
  parts: string[],
  query: URLSearchParams,
  body: unknown,
  notify: Notify,
): Promise<ApiResult> {
  const storage = getStorage()
  const [area, id] = parts
  const changed = (...channels: string[]) => {
    for (const c of [IPC.events.dataDirChanged, ...channels]) notify(c)
  }

  switch (area) {
    case 'tasks': {
      const tasks = await storage.readCollection('tasks')
      if (method === 'GET' && !id) {
        const projects = alive(await storage.readCollection('projects')).map((p) => ({
          id: p.id,
          name: p.name,
        }))
        return ok({ tasks: alive(tasks).sort(byUpdated), projects })
      }
      if (method === 'POST' && !id) {
        const patch = parseTaskPatch(body)
        if (!patch.title?.trim()) return bad('Il titolo è obbligatorio.')
        const task = newTask({ ...patch, title: patch.title.trim() })
        await storage.writeCollection('tasks', [...tasks, task])
        changed()
        return ok(task)
      }
      const task = tasks.find((t) => t.id === id && !t.deletedAt)
      if (!task) return notFound()
      const now = nowIso()
      if (method === 'PATCH') {
        const patch = parseTaskPatch(body)
        const next = { ...task, ...patch, updatedAt: now }
        if (patch.completed !== undefined && patch.completed !== task.completed) {
          next.completedAt = patch.completed ? now : null
          if (patch.completed && !patch.status) next.status = 'done'
        }
        await storage.writeCollection(
          'tasks',
          tasks.map((t) => (t.id === id ? next : t)),
        )
        changed()
        return ok(next)
      }
      if (method === 'DELETE') {
        await storage.writeCollection(
          'tasks',
          tasks.map((t) => (t.id === id ? { ...t, deletedAt: now } : t)),
        )
        changed()
        return ok({ ok: true })
      }
      break
    }

    case 'notes':
      return textItems(
        method,
        id,
        body,
        await storage.listNotes(),
        (n) => storage.saveNote(n),
        newNote,
        () => changed(IPC.events.notesChanged),
      )
    case 'docs':
      return textItems(
        method,
        id,
        body,
        await storage.listDocuments(),
        (d) => storage.saveDocument(d),
        (p) => newDoc({ title: 'Nuovo documento', ...p }),
        () => changed(),
      )

    case 'emails': {
      const list = await storage.listEmails()
      if (method === 'GET' && !id) return ok(alive(list).sort(byUpdated))
      if (method === 'POST' && !id) {
        const saved = await storage.saveEmail(newEmail({ title: 'Nuova email', ...parseEmailPatch(body) }))
        changed()
        return ok(saved)
      }
      const item = list.find((i) => i.id === id && !i.deletedAt)
      if (!item) return notFound()
      if (method === 'PATCH') {
        const saved = await storage.saveEmail({
          ...item,
          ...parseEmailPatch(body),
          updatedAt: nowIso(),
        })
        changed()
        return ok(saved)
      }
      break
    }

    case 'mail': {
      if (method !== 'GET') break
      const list = alive(await storage.listMailMessages())
      if (id) {
        const m = list.find((x) => x.id === id)
        return m ? ok(m) : notFound()
      }
      const sorted = list.sort((a, b) => (b.date ?? b.receivedAt).localeCompare(a.date ?? a.receivedAt))
      return ok(
        sorted.slice(0, 200).map((m) => ({
          id: m.id,
          from: m.from,
          to: m.to,
          subject: m.subject,
          date: m.date ?? m.receivedAt,
          direction: m.direction,
          preview: m.text.slice(0, 160),
        })),
      )
    }

    case 'alarms': {
      const list = await storage.listAlarms()
      if (method === 'GET' && !id) return ok(list.sort((a, b) => a.time.localeCompare(b.time)))
      const done = () => changed(IPC.events.alarmsChanged)
      if (method === 'POST' && !id) {
        const saved = await storage.saveAlarm(newAlarm(parseAlarmPatch(body)))
        done()
        return ok(saved)
      }
      const alarm = list.find((a) => a.id === id)
      if (!alarm) return notFound()
      if (method === 'PATCH') {
        const patch = parseAlarmPatch(body)
        const next: Alarm = { ...alarm, ...patch, updatedAt: nowIso() }
        // Cambiare orario o giorni riarma la sveglia (come dal PC).
        const rearm =
          next.time !== alarm.time ||
          next.date !== alarm.date ||
          next.days.join() !== alarm.days.join() ||
          (!alarm.enabled && next.enabled)
        const saved = await storage.saveAlarm({
          ...next,
          lastFiredAt: rearm ? null : alarm.lastFiredAt,
        })
        done()
        return ok(saved)
      }
      if (method === 'DELETE') {
        await storage.removeAlarm(alarm.id)
        done()
        return ok({ ok: true })
      }
      break
    }

    case 'calendar': {
      const day = query.get('day') ?? ''
      const key = weekKeyOf(day)
      if (!key) return bad('Giorno non valido.')
      const weeks = await storage.listWeeks()
      const week = weeks[key] ?? emptyWeek()
      if (method === 'GET' && !id) {
        const events = week.events
          .filter((e) => e.start.startsWith(day) && !e.declined && e.display !== 'background')
          .sort((a, b) => a.start.localeCompare(b.start))
        const due = alive(await storage.readCollection('tasks'))
          .filter((t) => t.dueDate === day && !t.completed)
          .map((t) => ({ id: t.id, title: t.title, priority: t.priority }))
        return ok({ day, events, due })
      }
      if (method === 'POST' && !id) {
        const input = parseEventInput(body)
        if (!input?.start.startsWith(day)) return bad('Evento non valido.')
        const event = { id: newId(), source: 'manual' as const, ...input }
        await storage.saveWeek(key, {
          ...week,
          events: [...week.events, event],
        })
        changed()
        return ok(event)
      }
      const event = week.events.find((e) => e.id === id)
      if (!event) return notFound()
      if (event.source !== 'manual') return bad('Gli eventi generati dal piano si modificano dal PC.')
      if (method === 'PATCH') {
        const input = parseEventInput(body)
        if (!input?.start.startsWith(day)) return bad('Evento non valido.')
        const next = { ...event, ...input }
        await storage.saveWeek(key, {
          ...week,
          events: week.events.map((e) => (e.id === id ? next : e)),
        })
        changed()
        return ok(next)
      }
      if (method === 'DELETE') {
        await storage.saveWeek(key, {
          ...week,
          events: week.events.filter((e) => e.id !== id),
        })
        changed()
        return ok({ ok: true })
      }
      break
    }
  }
  return { status: 405, body: { error: 'Operazione non disponibile.' } }
}
