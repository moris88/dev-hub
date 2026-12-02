import { app, type BrowserWindow, Notification, shell } from 'electron'
import { getStorage, hasStorage } from './app-config'

/** Chiavi già notificate in questa esecuzione (una notifica per scadenza/call). */
const fired = new Set<string>()
let timer: NodeJS.Timeout | null = null
let showMain: () => BrowserWindow = () => {
  throw new Error('Promemoria non inizializzati')
}

const CHECK_EVERY_MS = 30_000
/** Una scadenza o call già passata da più di questo tempo non genera più avvisi (es. app aperta in ritardo). */
const GRACE_MS = 10 * 60_000

function notify(key: string, title: string, body: string, onClick: () => void): void {
  if (fired.has(key) || !Notification.isSupported()) return
  fired.add(key)
  const n = new Notification({ title, body })
  n.on('click', onClick)
  n.show()
}

const dayKey = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Lunedì (YYYY-MM-DD) della settimana di `d`, come usato per i file del calendario. */
function mondayKey(d: Date): string {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7))
  return dayKey(m)
}

export async function checkReminders(): Promise<void> {
  if (!hasStorage()) return
  const storage = getStorage()
  const settings = await storage.readSettings()
  const cfg = settings.reminders
  if (!cfg.enabled) return
  const now = new Date()
  const nowMs = now.getTime()

  // Scadenze dei task con «Avvisami» (solo data → all'ora configurata).
  const tasks = await storage.readCollection('tasks')
  for (const t of tasks) {
    if (!t.notify || t.completed || t.deletedAt || !t.dueDate) continue
    const [y, mo, da] = t.dueDate.split('-').map(Number)
    if (!y || !mo || !da) continue
    const at = new Date(y, mo - 1, da, cfg.dueHour, 0, 0).getTime()
    if (nowMs >= at && nowMs - at < GRACE_MS * 6) {
      notify(`due-${t.id}-${t.dueDate}`, 'Task in scadenza oggi', t.title, () => showMain())
    }
  }

  // Note adesive con scadenza: stesso orario dei task (solo data → all'ora configurata).
  const notes = await storage.listNotes()
  for (const n of notes) {
    if (n.deletedAt || !n.dueDate) continue
    const [y, mo, da] = n.dueDate.split('-').map(Number)
    if (!y || !mo || !da) continue
    const at = new Date(y, mo - 1, da, cfg.dueHour, 0, 0).getTime()
    if (nowMs >= at && nowMs - at < GRACE_MS * 6) {
      const title =
        n.title.trim() ||
        n.content
          .trim()
          .split('\n')[0]
          ?.replace(/^#+\s*/, '')
          .slice(0, 60) ||
        'Nota senza titolo'
      notify(`note-due-${n.id}-${n.dueDate}`, 'Nota in scadenza oggi', title, () => showMain())
    }
  }

  // Call/meeting della settimana corrente (e della precedente/successiva ai confini di settimana).
  const weeks = await storage.listWeeks()
  const keys = new Set([
    mondayKey(now),
    mondayKey(new Date(nowMs + 86_400_000)),
    mondayKey(new Date(nowMs - 86_400_000)),
  ])
  for (const key of keys) {
    for (const ev of weeks[key]?.events ?? []) {
      if (ev.type !== 'MEETING' || ev.declined) continue
      const start = new Date(ev.start).getTime()
      if (Number.isNaN(start)) continue
      const fireAt = start - cfg.meetingLeadMinutes * 60_000
      if (nowMs >= fireAt && nowMs < start + GRACE_MS) {
        const mins = Math.max(0, Math.round((start - nowMs) / 60_000))
        const link = ev.meetLink
        notify(
          `ev-${ev.id}-${ev.start}`,
          mins > 0 ? `${ev.title} tra ${mins} min` : `${ev.title} è iniziata`,
          link ? 'Clicca per aprire il link della call' : 'Clicca per aprire Dev Hub',
          () => {
            if (link && /^https?:\/\//i.test(link)) void shell.openExternal(link)
            else showMain()
          },
        )
      }
    }
  }
}

export function startReminders(showMainWindow: () => BrowserWindow): void {
  showMain = showMainWindow
  // Necessario perché Windows mostri le notifiche con il nome dell'app.
  app.setAppUserModelId('com.devhub.app')
  if (timer) clearInterval(timer)
  timer = setInterval(() => void checkReminders().catch(() => undefined), CHECK_EVERY_MS)
  void checkReminders().catch(() => undefined)
}

export function stopReminders(): void {
  if (timer) clearInterval(timer)
  timer = null
}
