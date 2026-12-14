/** Temi stagionali: periodi di festa (date fisse o calcolate ogni anno). Funzioni pure, testabili. */

export type SeasonId = 'natale' | 'carnevale' | 'pasqua' | 'halloween' | 'estate'

export interface Season {
  id: SeasonId
  /** Nome mostrato nelle impostazioni. */
  label: string
  /** Colore primario durante il periodo (#rrggbb). */
  accent: string
  /** Periodo, da mostrare nelle impostazioni. */
  period: string
}

export const SEASONS: Record<SeasonId, Season> = {
  natale: {
    id: 'natale',
    label: 'Natale',
    accent: '#e11d48',
    period: '8 dicembre – 6 gennaio',
  },
  carnevale: {
    id: 'carnevale',
    label: 'Carnevale',
    accent: '#a855f7',
    period: 'dal 7 gennaio al Martedì grasso',
  },
  pasqua: {
    id: 'pasqua',
    label: 'Pasqua',
    accent: '#a3e635',
    period: 'dalla Domenica delle Palme a Pasquetta',
  },
  halloween: {
    id: 'halloween',
    label: 'Halloween',
    accent: '#f97316',
    period: '1 ottobre – 2 novembre',
  },
  estate: {
    id: 'estate',
    label: 'Estate',
    accent: '#06b6d4',
    period: '1 agosto – 31 agosto',
  },
}

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Domenica di Pasqua (cattolica, algoritmo di Meeus/Jones/Butcher). Restituisce mese (1-12) e giorno.
 */
export function easterSunday(year: number): { month: number; day: number } {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return { month, day }
}

/** Data (UTC, mezzogiorno) di un giorno del calendario, per fare somme di giorni senza fuso orario. */
const utcDay = (year: number, month: number, day: number) => Date.UTC(year, month - 1, day, 12)

/** Chiave numerica di un giorno del calendario (AAAAMMGG): confronti semplici tra date. */
const dayKey = (year: number, month: number, day: number) => year * 10000 + month * 100 + day

/** Martedì grasso = 47 giorni prima della Pasqua. */
export function shroveTuesday(year: number): { month: number; day: number } {
  const easter = easterSunday(year)
  const d = new Date(utcDay(year, easter.month, easter.day) - 47 * DAY_MS)
  return { month: d.getUTCMonth() + 1, day: d.getUTCDate() }
}

/** Domenica delle Palme = 7 giorni prima della Pasqua. */
function palmSunday(year: number): { month: number; day: number } {
  const easter = easterSunday(year)
  const d = new Date(utcDay(year, easter.month, easter.day) - 7 * DAY_MS)
  return { month: d.getUTCMonth() + 1, day: d.getUTCDate() }
}

/** Pasquetta = giorno dopo la Pasqua. */
function easterMonday(year: number): { month: number; day: number } {
  const easter = easterSunday(year)
  const d = new Date(utcDay(year, easter.month, easter.day) + DAY_MS)
  return { month: d.getUTCMonth() + 1, day: d.getUTCDate() }
}

/**
 * Stagione attiva per una data (giorno del calendario locale), oppure null. I periodi non si
 * sovrappongono; Natale include il 1-6 gennaio, Carnevale parte dal 7 gennaio.
 */
export function seasonOn(date: Date): Season | null {
  const year = date.getFullYear()
  const month = date.getMonth() + 1
  const day = date.getDate()
  const key = dayKey(year, month, day)

  if ((month === 12 && day >= 8) || (month === 1 && day <= 6)) return SEASONS.natale
  const palm = palmSunday(year)
  const pasquetta = easterMonday(year)
  if (key >= dayKey(year, palm.month, palm.day) && key <= dayKey(year, pasquetta.month, pasquetta.day)) {
    return SEASONS.pasqua
  }
  const shrove = shroveTuesday(year)
  if (key >= dayKey(year, 1, 7) && key <= dayKey(year, shrove.month, shrove.day)) return SEASONS.carnevale
  if (month === 10 || (month === 11 && day <= 2)) return SEASONS.halloween
  if (month === 8) return SEASONS.estate
  return null
}
