import type { CalendarEvent } from './planner/scheduler'

const pad = (n: number) => String(n).padStart(2, '0')
const escapeText = (t: string) =>
  t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')

/** '2026-12-02T09:15:00' → '20261202T091500' (ora locale "flottante", senza fuso). */
const floating = (local: string) => local.replace(/[-:]/g, '').slice(0, 15)

const stamp = (d: Date) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`

/** Esporta gli slot in formato iCalendar, importabile in Google Calendar/Outlook. */
export function eventsToIcs(events: CalendarEvent[], calendarName = 'Dev Hub'): string {
  const now = stamp(new Date())
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Dev Hub//IT',
    `X-WR-CALNAME:${escapeText(calendarName)}`,
  ]
  for (const e of events.filter((ev) => !ev.display && !ev.declined)) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${e.id}@devhub`,
      `DTSTAMP:${now}`,
      `DTSTART:${floating(e.start)}`,
      `DTEND:${floating(e.end)}`,
      `SUMMARY:${escapeText(e.title)}`,
    )
    if (e.meetLink) lines.push(`URL:${e.meetLink}`, `LOCATION:${escapeText(e.meetLink)}`)
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return `${lines.join('\r\n')}\r\n`
}

export interface IcsEvent {
  title: string
  start: string
  end: string
  meetLink?: string
  /** Identificativo dell'evento nel calendario di origine (UID). */
  uid?: string
  /** true se l'evento ha una regola di ripetizione (RRULE/RDATE) o è un'eccezione (RECURRENCE-ID). */
  recurring?: boolean
  /** Regola di ripetizione (RRULE), da espandere nelle singole date. */
  rrule?: string
  /** Date escluse dalla regola (EXDATE), come tempi locali. */
  exdates?: string[]
  /** Per un'eccezione: la data originale dell'occorrenza che sostituisce (RECURRENCE-ID), locale. */
  recurrenceId?: string
  /** RDATE: date aggiunte a mano, non supportate. */
  rdate?: boolean
  /** Partecipanti che hanno rifiutato l'invito (PARTSTAT=DECLINED), in minuscolo. */
  declinedBy?: string[]
}

function parseIcsDate(value: string): string | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(value.trim())
  if (!m) return null
  const [, y, mo, d, h = '00', mi = '00', s = '00', z] = m
  if (z) {
    const date = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s)))
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  }
  return `${y}-${mo}-${d}T${h}:${mi}:${s}`
}

/** Indirizzi di riunione riconosciuti (Meet, Teams, Zoom) per il link della call. */
const MEETING_HOST =
  /^https:\/\/(meet\.google\.com|teams\.microsoft\.com|teams\.live\.com|[\w-]+\.zoom\.us)\//i
const URL_IN_TEXT = /https?:\/\/[^\s"<>]+/g

/** Link della call: il primo indirizzo di riunione in URL, LOCATION o DESCRIPTION; altrimenti l'URL dell'evento. */
export function meetingLinkOf(url?: string, ...texts: (string | undefined)[]): string | undefined {
  // Google scrive i link con le barre escapate (https\://) e va a capo con \n: l'a capo diventa uno spazio
  // (altrimenti il link si attaccherebbe al testo successivo), poi si tolgono le altre barre.
  const found = [url, ...texts].flatMap(
    (text) => (text ?? '').replace(/\\n/gi, ' ').replace(/\\(.)/g, '$1').match(URL_IN_TEXT) ?? [],
  )
  return found.find((link) => MEETING_HOST.test(link)) ?? (url && /^https?:\/\//.test(url) ? url : undefined)
}

const unescapeText = (t: string) => t.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1')

/** Campi della ricorrenza (regola, eccezioni, occorrenza sostituita), solo quando ci sono. */
function recurrenceFields(fieldAll: (name: string) => string[]): Partial<IcsEvent> {
  const rrule = fieldAll('RRULE')[0]
  const exdates = fieldAll('EXDATE')
    .flatMap((value) => value.split(','))
    .map((value) => parseIcsDate(value))
    .filter((value): value is string => value !== null)
  const recurrenceRaw = fieldAll('RECURRENCE-ID')[0]
  const recurrenceId = recurrenceRaw ? (parseIcsDate(recurrenceRaw) ?? undefined) : undefined
  return {
    ...(rrule ? { rrule } : {}),
    ...(exdates.length ? { exdates } : {}),
    ...(recurrenceId ? { recurrenceId } : {}),
    ...(fieldAll('RDATE').length ? { rdate: true } : {}),
  }
}

/** Chi ha rifiutato l'invito: righe ATTENDEE con PARTSTAT=DECLINED (solo se ci sono). */
function declinedFields(lines: string[]): Partial<IcsEvent> {
  const declinedBy = lines.flatMap((line) => {
    const colon = line.indexOf(':')
    if (colon < 0) return []
    const params = line.slice(0, colon)
    if (!/^ATTENDEE/i.test(params) || !/PARTSTAT=DECLINED/i.test(params)) return []
    const mail = line
      .slice(colon + 1)
      .replace(/^mailto:/i, '')
      .trim()
      .toLowerCase()
    return mail ? [mail] : []
  })
  return declinedBy.length ? { declinedBy } : {}
}

/** Legge i VEVENT di un file .ics (eventi con data/ora; ignora ricorrenze e giornate intere). */
export function parseIcs(text: string): IcsEvent[] {
  const unfolded = text.replace(/\r?\n[ \t]/g, '')
  const events: IcsEvent[] = []
  for (const block of unfolded.split('BEGIN:VEVENT').slice(1)) {
    const body = block.split('END:VEVENT')[0] ?? ''
    const lines = body.split(/\r?\n/)
    const fieldAll = (name: string): string[] =>
      lines
        .filter((l) => l.toUpperCase().startsWith(`${name}:`) || l.toUpperCase().startsWith(`${name};`))
        .map((l) => l.slice(l.indexOf(':') + 1))
    const field = (name: string): string | undefined => fieldAll(name)[0]
    const startRaw = field('DTSTART')
    const endRaw = field('DTEND')
    if (!startRaw || (startRaw.length < 15 && !startRaw.includes('T'))) continue
    const start = parseIcsDate(startRaw)
    if (!start) continue
    const end = (endRaw && parseIcsDate(endRaw)) || start
    const url = field('URL')
    events.push({
      title: unescapeText(field('SUMMARY') ?? 'Evento importato'),
      start,
      end,
      meetLink: meetingLinkOf(url, field('LOCATION'), field('DESCRIPTION')),
      uid: field('UID'),
      recurring: Boolean(field('RRULE') || field('RDATE') || field('RECURRENCE-ID')),
      ...recurrenceFields(fieldAll),
      ...declinedFields(lines),
    })
  }
  return events
}
