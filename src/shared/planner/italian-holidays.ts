/** Feste nazionali italiane calcolate in locale, senza servizi esterni (puro). */

const pad = (n: number) => String(n).padStart(2, '0')
const key = (year: number, month: number, day: number) => `${year}-${pad(month)}-${pad(day)}`

/** Feste a data fissa: [mese, giorno]. */
const FIXED: [number, number][] = [
  [1, 1], // Capodanno
  [1, 6], // Epifania
  [4, 25], // Festa della Liberazione
  [5, 1], // Festa del Lavoro
  [6, 2], // Festa della Repubblica
  [8, 15], // Ferragosto
  [11, 1], // Ognissanti
  [12, 8], // Immacolata
  [12, 25], // Natale
  [12, 26], // Santo Stefano
]

/** Domenica di Pasqua (calendario gregoriano, algoritmo di Meeus/Jones/Butcher): [mese, giorno]. */
export function easterSunday(year: number): [number, number] {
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
  return [month, day]
}

/** Feste nazionali dell'anno (AAAA-MM-GG, ordinate), Lunedì dell'Angelo compreso; Pasqua è di domenica. */
export function italianHolidays(year: number): string[] {
  const [month, day] = easterSunday(year)
  const monday = new Date(Date.UTC(year, month - 1, day + 1))
  const easterMonday = key(year, monday.getUTCMonth() + 1, monday.getUTCDate())
  return [...FIXED.map(([m, d]) => key(year, m, d)), easterMonday].sort()
}

/** Unisce ai festivi esistenti quelli nazionali degli anni dati, senza doppioni. */
export function withItalianHolidays(existing: string[], years: number[]): string[] {
  return [...new Set([...existing, ...years.flatMap(italianHolidays)])].sort()
}
