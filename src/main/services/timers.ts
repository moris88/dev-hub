import { IPC } from '@shared/ipc'
import { type CountdownTimer, describeDuration, isTimerDue } from '@shared/timers'
import { BrowserWindow } from 'electron'
import { notifyNow } from './alarms'
import { getStorage, hasStorage } from './app-config'

/** Copia in memoria dei countdown: così il controllo a ogni secondo non legge il disco. */
let cache: CountdownTimer[] = []
let timer: NodeJS.Timeout | null = null
let checking = false

export async function refreshTimers(): Promise<void> {
  cache = hasStorage() ? await getStorage().listTimers() : []
}

export async function checkTimers(now = new Date()): Promise<void> {
  if (checking) return
  const due = cache.filter((t) => isTimerDue(t, now))
  if (!due.length) return
  checking = true
  try {
    for (const t of due) {
      notifyNow(t.label.trim() || 'Countdown', `Tempo scaduto (${describeDuration(t.durationSec)})`, true)
      const saved = await getStorage().saveTimer({ ...t, state: 'finished', endsAt: null, remainingSec: 0 })
      cache = cache.map((x) => (x.id === saved.id ? saved : x))
    }
    for (const win of BrowserWindow.getAllWindows())
      if (!win.isDestroyed()) win.webContents.send(IPC.events.alarmsChanged)
  } finally {
    checking = false
  }
}

export function startTimers(): void {
  if (timer) clearInterval(timer)
  void refreshTimers()
    .catch(() => undefined)
    .then(() => checkTimers())
    .catch(() => undefined)
  timer = setInterval(() => void checkTimers().catch(() => undefined), 1000)
}

export function stopTimers(): void {
  if (timer) clearInterval(timer)
  timer = null
}
