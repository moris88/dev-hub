/** Sveglia con notifica di Windows: singola (data) o ricorrente (giorni della settimana). */
export interface Alarm {
  id: string
  label: string
  /** Orario locale `HH:MM`. */
  time: string
  /** Giorni di ripetizione come `Date.getDay()` (0 = domenica … 6 = sabato). Vuoto = una sola volta. */
  days: number[]
  /** Data `YYYY-MM-DD` della sveglia singola (ignorata se ripetuta). */
  date: string | null
  enabled: boolean
  /** Suono della notifica (altrimenti silenziosa). */
  sound: boolean
  /** Ultimo squillo: evita di suonare due volte per la stessa occorrenza. */
  lastFiredAt: string | null
  createdAt: string
  updatedAt: string
}

/** Una sveglia mancata da più di questo tempo (app chiusa) non suona più. */
export const ALARM_GRACE_MS = 10 * 60_000
export const MAX_ALARM_LABEL = 100

/** Giorni in ordine italiano (lunedì per primo) con sigla e nome. */
export const WEEK_DAYS: { day: number; short: string; name: string }[] = [
  { day: 1, short: 'L', name: 'Lunedì' },
  { day: 2, short: 'M', name: 'Martedì' },
  { day: 3, short: 'M', name: 'Mercoledì' },
  { day: 4, short: 'G', name: 'Giovedì' },
  { day: 5, short: 'V', name: 'Venerdì' },
  { day: 6, short: 'S', name: 'Sabato' },
  { day: 0, short: 'D', name: 'Domenica' },
]

export const WEEKDAYS_ONLY = [1, 2, 3, 4, 5]
export const WEEKEND_ONLY = [6, 0]
export const EVERY_DAY = [1, 2, 3, 4, 5, 6, 0]

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/
const DATE = /^\d{4}-\d{2}-\d{2}$/

export const isValidTime = (v: unknown): v is string => typeof v === 'string' && TIME.test(v)

const pad = (n: number): string => String(n).padStart(2, '0')

export const dayKey = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** File vecchi o modificati a mano: i campi mancanti o sbagliati tornano ai valori predefiniti. */
export function normalizeAlarm(raw: Partial<Alarm>): Alarm {
  const text = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback)
  const created = text(raw.createdAt, new Date(0).toISOString())
  const days = Array.isArray(raw.days)
    ? [...new Set(raw.days.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))]
    : []
  return {
    id: text(raw.id, ''),
    label: text(raw.label, '').slice(0, MAX_ALARM_LABEL),
    time: isValidTime(raw.time) ? raw.time : '07:00',
    days,
    date: typeof raw.date === 'string' && DATE.test(raw.date) ? raw.date : null,
    enabled: raw.enabled !== false,
    sound: raw.sound !== false,
    lastFiredAt: typeof raw.lastFiredAt === 'string' ? raw.lastFiredAt : null,
    createdAt: created,
    updatedAt: text(raw.updatedAt, created),
  }
}

export function newAlarm(partial: Partial<Alarm> = {}, now = new Date()): Alarm {
  const at = now.toISOString()
  return normalizeAlarm({
    id: crypto.randomUUID(),
    label: '',
    time: '07:00',
    days: [],
    date: null,
    enabled: true,
    sound: true,
    lastFiredAt: null,
    createdAt: at,
    updatedAt: at,
    ...partial,
  })
}

/** Data/ora di `time` nel giorno `day` (ora locale). */
function at(day: Date, time: string): Date {
  const [h, m] = time.split(':').map(Number) as [number, number]
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m, 0, 0)
}

/** Data proposta per una sveglia singola: oggi se l'orario è ancora futuro, altrimenti domani. */
export function defaultDate(time: string, now: Date): string {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (at(today, time).getTime() > now.getTime()) return dayKey(today)
  today.setDate(today.getDate() + 1)
  return dayKey(today)
}

/** L'occorrenza della sveglia in un certo giorno, se vi è prevista. */
export function occurrenceOn(alarm: Alarm, day: Date): Date | null {
  if (alarm.days.length) return alarm.days.includes(day.getDay()) ? at(day, alarm.time) : null
  if (!alarm.date) return null
  return alarm.date === dayKey(day) ? at(day, alarm.time) : null
}

/** Prossima volta che suona (dopo `now`); null se è una sveglia singola già passata. */
export function nextOccurrence(alarm: Alarm, now: Date): Date | null {
  if (!alarm.days.length) {
    const d = alarm.date ? occurrenceOn(alarm, new Date(`${alarm.date}T12:00:00`)) : null
    return d && d.getTime() > now.getTime() ? d : null
  }
  for (let i = 0; i < 8; i++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)
    const occ = occurrenceOn(alarm, day)
    if (occ && occ.getTime() > now.getTime()) return occ
  }
  return null
}

/**
 * L'occorrenza che deve suonare adesso: scaduta da non più di `graceMs` e non ancora suonata.
 * Si controllano oggi e ieri (per le sveglie vicine alla mezzanotte).
 */
export function dueOccurrence(alarm: Alarm, now: Date, graceMs = ALARM_GRACE_MS): Date | null {
  if (!alarm.enabled) return null
  const last = alarm.lastFiredAt ? new Date(alarm.lastFiredAt).getTime() : 0
  for (let i = 0; i <= 1; i++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)
    const occ = occurrenceOn(alarm, day)
    if (!occ) continue
    const diff = now.getTime() - occ.getTime()
    if (diff >= 0 && diff <= graceMs && last < occ.getTime()) return occ
  }
  return null
}

/** Descrizione della ripetizione, es. «Ogni giorno», «Lun–Ven», «Lun, Mer, Ven» o «Una volta». */
export function describeRepeat(alarm: Pick<Alarm, 'days' | 'date'>): string {
  const set = new Set(alarm.days)
  if (!set.size) return 'Una volta'
  if (set.size === 7) return 'Ogni giorno'
  if (WEEKDAYS_ONLY.every((d) => set.has(d)) && set.size === 5) return 'Lun–Ven'
  if (WEEKEND_ONLY.every((d) => set.has(d)) && set.size === 2) return 'Sab e dom'
  return WEEK_DAYS.filter((w) => set.has(w.day))
    .map((w) => w.name.slice(0, 3))
    .join(', ')
}

/** «tra 2 h 15 min», «tra 8 min», «tra meno di un minuto». */
export function timeUntil(target: Date, now: Date): string {
  const mins = Math.max(0, Math.ceil((target.getTime() - now.getTime()) / 60_000))
  if (mins < 1) return 'tra meno di un minuto'
  if (mins < 60) return `tra ${mins} min`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  if (h < 24) return m ? `tra ${h} h ${m} min` : `tra ${h} h`
  const d = Math.floor(h / 24)
  return `tra ${d} ${d === 1 ? 'giorno' : 'giorni'}${h % 24 ? ` e ${h % 24} h` : ''}`
}
