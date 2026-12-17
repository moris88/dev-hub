import { type Alarm, dueOccurrence } from '@shared/alarms'
import { IPC } from '@shared/ipc'
import { BrowserWindow, Notification } from 'electron'
import { getStorage, hasStorage } from './app-config'
import { notifyApp } from './app-notify'

const CHECK_EVERY_MS = 10_000

let timer: NodeJS.Timeout | null = null
let checking = false
let showMain: () => BrowserWindow = () => {
  throw new Error('Allarmi non inizializzati')
}

const xml = (s: string): string =>
  s.replace(
    /[<>&"']/g,
    (c) =>
      ({
        '<': '&lt;',
        '>': '&gt;',
        '&': '&amp;',
        '"': '&quot;',
        "'": '&apos;',
      })[c] ?? c,
  )

/** Toast di Windows in modalità «sveglia»: resta a schermo, suona in loop e ha Posticipa/Ignora di sistema. */
function alarmToast(title: string, body: string, sound: boolean): string {
  const audio = sound
    ? '<audio src="ms-winsoundevent:Notification.Looping.Alarm" loop="true"/>'
    : '<audio silent="true"/>'
  return `<toast scenario="alarm" launch="alarm"><visual><binding template="ToastGeneric"><text>${xml(title)}</text><text>${xml(body)}</text></binding></visual>${audio}<actions><input id="snoozeTime" type="selection" defaultInput="5"><selection id="5" content="5 minuti"/><selection id="10" content="10 minuti"/><selection id="30" content="30 minuti"/><selection id="60" content="1 ora"/></input><action activationType="system" arguments="snooze" hint-inputId="snoozeTime" content=""/><action activationType="system" arguments="dismiss" content=""/></actions></toast>`
}

export function openAlarms(): void {
  const win = showMain()
  win.webContents.send(IPC.events.quickOpen, { view: 'alarms' })
}

/** Mostra la notifica; se il toast personalizzato viene rifiutato ripiega su quella semplice. */
export function notifyNow(title: string, body: string, sound: boolean): void {
  if (!Notification.isSupported()) return
  const plain = () => {
    const n = new Notification({ title, body, silent: !sound })
    n.on('click', openAlarms)
    n.show()
  }
  if (process.platform !== 'win32') {
    plain()
    return
  }
  const n = new Notification({
    title,
    body,
    toastXml: alarmToast(title, body, sound),
  })
  n.on('click', openAlarms)
  n.on('failed', plain)
  n.show()
}

/** La sveglia passa da `notifyApp`: di sistema (con il suo toast) oppure nel fumetto, secondo le impostazioni. */
const show = (alarm: Alarm): void => {
  const title = alarm.label.trim() || 'Sveglia'
  const body = `${alarm.time} · Dev Hub`
  void notifyApp(title, body, {
    onClick: openAlarms,
    silent: !alarm.sound,
    toastXml: alarmToast(title, body, alarm.sound),
  })
}

/** «Prova»: la stessa notifica, senza cambiare lo stato della sveglia. */
export async function testAlarm(alarm: Alarm): Promise<void> {
  show(alarm)
}

export async function checkAlarms(now = new Date()): Promise<void> {
  if (checking || !hasStorage()) return
  checking = true
  try {
    const storage = getStorage()
    let changed = false
    for (const alarm of await storage.listAlarms()) {
      if (!dueOccurrence(alarm, now)) continue
      show(alarm)
      await storage.saveAlarm({
        ...alarm,
        lastFiredAt: now.toISOString(),
        // Una sveglia singola ha finito il suo lavoro.
        enabled: alarm.days.length ? alarm.enabled : false,
      })
      changed = true
    }
    if (changed)
      for (const win of BrowserWindow.getAllWindows())
        if (!win.isDestroyed()) win.webContents.send(IPC.events.alarmsChanged)
  } finally {
    checking = false
  }
}

export function startAlarms(showMainWindow: () => BrowserWindow): void {
  showMain = showMainWindow
  if (timer) clearInterval(timer)
  timer = setInterval(() => void checkAlarms().catch(() => undefined), CHECK_EVERY_MS)
  void checkAlarms().catch(() => undefined)
}

export function stopAlarms(): void {
  if (timer) clearInterval(timer)
  timer = null
}
