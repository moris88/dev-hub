import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import {
  GCAL_MAX_BYTES,
  GCAL_MAX_CALENDARS,
  GCAL_TIMEOUT_MS,
  type GcalCalendarInput,
  type GcalState,
  type GcalSyncResult,
  gcalFromToday,
  icalOwnerOf,
  icalUrlError,
  icsToGcalEvents,
  isGcalInterval,
  normalizeGcalEvents,
  normalizeGcalState,
} from '@shared/google-calendar'
import { parseIcs } from '@shared/ics'
import { IPC } from '@shared/ipc'
import type { CalendarEvent } from '@shared/types'
import { app, BrowserWindow, safeStorage } from 'electron'
import { encryptionAvailable } from './github-token'

/**
 * Calendari Google in sola importazione. Tutto sta in userData (per computer, fuori dal backup):
 * stato pubblico, URL segreti cifrati con safeStorage ed eventi scaricati.
 */
const file = (name: string) => path.join(app.getPath('userData'), name)
const STATE = 'google-calendar.json'
const SECRETS = 'google-calendar-secrets.json'
const EVENTS = 'google-events.json'

let timer: NodeJS.Timeout | null = null
let running: Promise<GcalSyncResult> | null = null

async function readJson(name: string): Promise<unknown> {
  try {
    return JSON.parse(await fs.readFile(file(name), 'utf-8'))
  } catch {
    return null
  }
}

async function writeJson(name: string, value: unknown): Promise<void> {
  const target = file(name)
  const tmp = `${target}.tmp`
  await fs.writeFile(tmp, `${JSON.stringify(value)}\n`, { mode: 0o600 })
  await fs.rename(tmp, target)
}

export const gcalState = async (): Promise<GcalState> => normalizeGcalState(await readJson(STATE))

export const gcalEvents = async (): Promise<CalendarEvent[]> =>
  gcalFromToday(normalizeGcalEvents(await readJson(EVENTS)))

async function readSecrets(): Promise<Record<string, string>> {
  const raw = await readJson(SECRETS)
  if (!raw || typeof raw !== 'object') return {}
  return Object.fromEntries(
    Object.entries(raw as Record<string, unknown>).filter(
      (e): e is [string, string] => typeof e[1] === 'string',
    ),
  )
}

async function readUrl(id: string): Promise<string | null> {
  const stored = (await readSecrets())[id]
  if (!stored || !(await encryptionAvailable())) return null
  try {
    return (await safeStorage.decryptStringAsync(Buffer.from(stored, 'base64'))).result
  } catch {
    return null
  }
}

function broadcast(): void {
  for (const win of BrowserWindow.getAllWindows())
    if (!win.isDestroyed()) win.webContents.send(IPC.events.gcalChanged)
}

/** Attiva/disattiva e cambia l'intervallo automatico. Spegnendo si tolgono gli eventi importati. */
export async function gcalSetOptions(enabled: boolean, intervalMinutes: number): Promise<GcalState> {
  const state = await gcalState()
  const next = {
    ...state,
    enabled: enabled === true,
    intervalMinutes: isGcalInterval(intervalMinutes) ? intervalMinutes : 0,
  }
  await writeJson(STATE, next)
  if (!next.enabled) await writeJson(EVENTS, [])
  scheduleGcal(next)
  broadcast()
  return next
}

export async function gcalSaveCalendar(input: GcalCalendarInput): Promise<GcalState> {
  const state = await gcalState()
  const name =
    String(input?.name ?? '')
      .trim()
      .slice(0, 80) || 'Google Calendar'
  const existing = input?.id ? state.calendars.find((c) => c.id === input.id) : undefined
  if (input?.id && !existing) throw new Error('Calendario non trovato.')
  if (!existing && state.calendars.length >= GCAL_MAX_CALENDARS)
    throw new Error(`Puoi aggiungere al massimo ${GCAL_MAX_CALENDARS} calendari.`)
  const id = existing?.id ?? randomUUID()
  if (input.url !== null || !existing) {
    const url = String(input.url ?? '').trim()
    const error = icalUrlError(url)
    if (error) throw new Error(error)
    if (!(await encryptionAvailable()))
      throw new Error(
        "Su questo computer non è disponibile la cifratura di sistema (safeStorage): per sicurezza l'indirizzo non viene salvato.",
      )
    const secrets = await readSecrets()
    secrets[id] = Buffer.from(await safeStorage.encryptStringAsync(url)).toString('base64')
    await writeJson(SECRETS, secrets)
  }
  const calendar = { id, name, enabled: input.enabled !== false }
  const calendars = existing
    ? state.calendars.map((c) => (c.id === id ? calendar : c))
    : [...state.calendars, calendar]
  const next = { ...state, calendars }
  await writeJson(STATE, next)
  return next
}

export async function gcalRemoveCalendar(id: string): Promise<GcalState> {
  const state = await gcalState()
  const next = {
    ...state,
    calendars: state.calendars.filter((c) => c.id !== id),
  }
  await writeJson(STATE, next)
  const secrets = await readSecrets()
  delete secrets[id]
  await writeJson(SECRETS, secrets)
  const events = (await gcalEvents()).filter((e) => !e.id.startsWith(`gcal-${id}-`))
  await writeJson(EVENTS, events)
  broadcast()
  return next
}

async function download(url: string): Promise<string> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(GCAL_TIMEOUT_MS),
    redirect: 'follow',
  })
  if (!response.ok)
    throw new Error(
      response.status === 404
        ? 'indirizzo non più valido (rigenerato su Google?)'
        : `risposta HTTP ${response.status}`,
    )
  const length = Number(response.headers.get('content-length') ?? 0)
  if (length > GCAL_MAX_BYTES) throw new Error('calendario troppo grande')
  const text = await response.text()
  if (text.length > GCAL_MAX_BYTES) throw new Error('calendario troppo grande')
  if (!text.includes('BEGIN:VCALENDAR')) throw new Error('la risposta non è un calendario iCal')
  return text
}

function errorText(error: unknown): string {
  if (error instanceof Error && error.name === 'TimeoutError') return 'tempo scaduto'
  return error instanceof Error ? error.message : String(error)
}

/**
 * Scarica i calendari attivi e sostituisce gli eventi importati. Un calendario che fallisce tiene
 * gli eventi della sincronizzazione precedente. Una sola sincronizzazione alla volta.
 */
export function gcalSync(): Promise<GcalSyncResult> {
  running ??= (async () => {
    const state = await gcalState()
    if (!state.enabled)
      throw new Error('La sincronizzazione con Google Calendar è disattivata nelle Impostazioni.')
    const previous = await gcalEvents()
    const events: CalendarEvent[] = []
    const errors: string[] = []
    let skipped = 0
    for (const calendar of state.calendars.filter((c) => c.enabled)) {
      try {
        const url = await readUrl(calendar.id)
        if (!url) throw new Error('indirizzo non salvato o non decifrabile: inseriscilo di nuovo')
        const result = icsToGcalEvents(
          calendar.id,
          parseIcs(await download(url)),
          new Date(),
          icalOwnerOf(url),
        )
        events.push(...result.events)
        skipped += result.skipped
      } catch (error) {
        errors.push(`${calendar.name}: ${errorText(error)}`)
        events.push(...previous.filter((e) => e.id.startsWith(`gcal-${calendar.id}-`)))
      }
    }
    // Si salvano solo gli eventi da oggi: i passati vengono tolti dal file, non solo nascosti.
    const upcoming = gcalFromToday(events)
    await writeJson(EVENTS, upcoming)
    await writeJson(STATE, {
      ...state,
      lastSyncAt: new Date().toISOString(),
      lastErrors: errors,
      lastCount: upcoming.length,
      lastSkipped: skipped,
    })
    broadcast()
    return { count: upcoming.length, skipped, errors }
  })().finally(() => {
    running = null
  })
  return running
}

function scheduleGcal(state: GcalState): void {
  if (timer) clearInterval(timer)
  timer = null
  if (!state.enabled || !state.intervalMinutes) return
  timer = setInterval(() => void gcalSync().catch(() => undefined), state.intervalMinutes * 60_000)
}

export async function startGcal(): Promise<void> {
  const state = await gcalState()
  scheduleGcal(state)
  if (state.enabled && state.intervalMinutes) void gcalSync().catch(() => undefined)
}

export function stopGcal(): void {
  if (timer) clearInterval(timer)
  timer = null
}
