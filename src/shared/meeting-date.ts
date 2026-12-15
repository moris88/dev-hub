// Filtri della lista riunioni: data (preimpostata o precisa) e presenza del PDF. Puro, date ISO AAAA-MM-GG.

import type { MeetingGroup } from './meeting-groups'

/** Preimpostazioni della data: l'ultima, «exact», usa la data scelta a mano. */
export const DATE_PRESETS = [
  { id: 'any', label: 'Qualsiasi data' },
  { id: 'today', label: 'Oggi' },
  { id: 'yesterday', label: 'Ieri' },
  { id: 'thisWeek', label: 'Questa settimana' },
  { id: 'lastWeek', label: 'Settimana scorsa' },
  { id: 'last30', label: 'Ultimi 30 giorni' },
  { id: 'thisMonth', label: 'Questo mese' },
  { id: 'lastMonth', label: 'Mese scorso' },
  { id: 'exact', label: 'Data precisa…' },
] as const

export type DatePreset = (typeof DATE_PRESETS)[number]['id']

/** Intervallo di date inclusivo (AAAA-MM-GG). */
export interface DateRange {
  from: string
  to: string
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/** Data locale di oggi come AAAA-MM-GG (senza passare da UTC, che sposterebbe il giorno). */
export function localIsoDate(now: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

const toIso = (d: Date): string => d.toISOString().slice(0, 10)

/** Aggiunge giorni a una data ISO (aritmetica in UTC, così niente ora legale). */
export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return toIso(d)
}

/** Lunedì della settimana della data (la settimana italiana inizia di lunedì). */
export function weekStart(iso: string): string {
  const dow = new Date(`${iso}T00:00:00Z`).getUTCDay()
  return addDays(iso, -((dow + 6) % 7))
}

/** Primo e ultimo giorno del mese `offset` mesi rispetto alla data. */
function monthRange(iso: string, offset: number): DateRange {
  const year = Number(iso.slice(0, 4))
  const month = Number(iso.slice(5, 7)) - 1 + offset
  return {
    from: toIso(new Date(Date.UTC(year, month, 1))),
    to: toIso(new Date(Date.UTC(year, month + 1, 0))),
  }
}

/**
 * Intervallo della preimpostazione rispetto a «oggi». `null` = nessun filtro di data.
 * «exact» senza una data valida non filtra.
 */
export function rangeOf(preset: DatePreset, today: string, exact = ''): DateRange | null {
  switch (preset) {
    case 'any':
      return null
    case 'today':
      return { from: today, to: today }
    case 'yesterday':
      return { from: addDays(today, -1), to: addDays(today, -1) }
    case 'thisWeek': {
      const start = weekStart(today)
      return { from: start, to: addDays(start, 6) }
    }
    case 'lastWeek': {
      const start = weekStart(today)
      return { from: addDays(start, -7), to: addDays(start, -1) }
    }
    case 'last30':
      return { from: addDays(today, -29), to: today }
    case 'thisMonth':
      return monthRange(today, 0)
    case 'lastMonth':
      return monthRange(today, -1)
    case 'exact':
      return ISO_DATE.test(exact) ? { from: exact, to: exact } : null
  }
}

/** Vero se la data della riunione cade nell'intervallo. Una data vuota o non ISO non corrisponde mai. */
export function inRange(date: string, range: DateRange): boolean {
  return ISO_DATE.test(date) && date >= range.from && date <= range.to
}

export interface MeetingFilters {
  range: DateRange | null
  /** Solo riunioni con almeno un PDF. */
  pdfOnly: boolean
}

/** Applica il filtro di data e quello sui PDF; toglie i gruppi rimasti vuoti. Puro. */
export function applyMeetingFilters(groups: MeetingGroup[], filters: MeetingFilters): MeetingGroup[] {
  return groups
    .map((g) => ({
      ...g,
      meetings: g.meetings.filter(
        (m) =>
          (!filters.pdfOnly || m.transcripts.length > 0) &&
          (!filters.range || inRange(m.date, filters.range)),
      ),
    }))
    .filter((g) => g.meetings.length > 0)
}
