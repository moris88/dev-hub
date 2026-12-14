// Ricorrenze degli eventi .ics (RRULE): espansione nelle singole date. Logica pura, senza moduli Node.
// Tempi «locali» come nel resto del calendario: stringhe «AAAA-MM-GGTHH:mm:ss» senza fuso.

/** Giorno della settimana di una regola; `nth` = posizione nel mese («2TU» → 2, «-1FR» → -1). */
export interface RuleDay {
  day: number
  nth?: number
}

export interface RecurrenceRule {
  freq: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY'
  interval: number
  /** Numero massimo di occorrenze, contate dalla prima. */
  count?: number
  /** Ultimo istante ammesso, in millisecondi. */
  until?: number
  /** Giorni della settimana (0 = domenica, come Date.getDay()). */
  byDay?: RuleDay[]
  /** Giorno del mese (1-31). */
  byMonthDay?: number
  /** Mesi (1-12), solo per le annuali. */
  byMonth?: number[]
}

/** Occorrenze generate al massimo per evento: evita cicli infiniti su regole anomale. */
const MAX_OCCURRENCES = 2000
/** Periodi (giorni, settimane, mesi, anni) esplorati al massimo. */
const MAX_PERIODS = 20000

const DAY_CODES: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 }
const FREQS = ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'] as const
const KNOWN_KEYS = ['FREQ', 'INTERVAL', 'COUNT', 'UNTIL', 'BYDAY', 'BYMONTHDAY', 'BYMONTH', 'WKST']

const pad = (n: number) => String(n).padStart(2, '0')

/** «AAAA-MM-GGTHH:mm:ss» locale → Date. */
export function localDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/.exec(iso)
  if (!m) return null
  const [, y, mo, d, h, mi, s] = m
  return new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s))
}

/** Date → «AAAA-MM-GGTHH:mm:ss» locale. */
export function localIso(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

/** UNTIL: data (fine giornata inclusa), data-ora locale o data-ora UTC (Z). */
function untilMs(value: string): number | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(value)
  if (!m) return null
  const [, y, mo, d, h, mi, s, z] = m
  const year = Number(y)
  const month = Number(mo) - 1
  const day = Number(d)
  if (h === undefined) return new Date(year, month, day, 23, 59, 59).getTime()
  if (z) return Date.UTC(year, month, day, Number(h), Number(mi), Number(s))
  return new Date(year, month, day, Number(h), Number(mi), Number(s)).getTime()
}

/** «MO», «2TU», «-1FR» → giorno e posizione nel mese. */
function parseRuleDay(code: string): RuleDay | null {
  const m = /^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/i.exec(code.trim())
  if (!m) return null
  const day = DAY_CODES[m[2]?.toUpperCase() ?? '']
  if (day === undefined) return null
  if (m[1] === undefined) return { day }
  const nth = Number(m[1])
  if (!Number.isInteger(nth) || nth === 0 || Math.abs(nth) > 5) return null
  return { day, nth }
}

/**
 * Legge una regola RRULE. Ritorna null se la regola usa parti non supportate
 * (es. BYSETPOS, BYWEEKNO, giorni con numero fuori dal mensile): quegli eventi restano esclusi.
 */
export function parseRrule(text: string): RecurrenceRule | null {
  const parts = new Map<string, string>()
  for (const piece of text.split(';')) {
    const eq = piece.indexOf('=')
    if (eq > 0) parts.set(piece.slice(0, eq).toUpperCase(), piece.slice(eq + 1))
  }
  const freq = parts.get('FREQ')
  if (!freq || !(FREQS as readonly string[]).includes(freq)) return null
  for (const key of parts.keys()) if (!KNOWN_KEYS.includes(key)) return null

  const rule: RecurrenceRule = { freq: freq as RecurrenceRule['freq'], interval: 1 }
  const interval = parts.get('INTERVAL')
  if (interval !== undefined) {
    const n = Number(interval)
    if (!Number.isInteger(n) || n < 1) return null
    rule.interval = n
  }
  const count = parts.get('COUNT')
  if (count !== undefined) {
    const n = Number(count)
    if (!Number.isInteger(n) || n < 1) return null
    rule.count = n
  }
  const until = parts.get('UNTIL')
  if (until !== undefined) {
    const ms = untilMs(until)
    if (ms === null) return null
    rule.until = ms
  }
  const byDay = parts.get('BYDAY')
  if (byDay !== undefined) {
    const days: RuleDay[] = []
    for (const code of byDay.split(',')) {
      const ruleDay = parseRuleDay(code)
      if (!ruleDay) return null
      // Posizioni nel mese solo per le regole mensili/annuali: settimanali e giornaliere non le hanno.
      if (ruleDay.nth !== undefined && rule.freq !== 'MONTHLY') return null
      days.push(ruleDay)
    }
    rule.byDay = days
  }
  const monthDay = parts.get('BYMONTHDAY')
  if (monthDay !== undefined) {
    const n = Number(monthDay)
    if (!Number.isInteger(n) || n < 1 || n > 31) return null
    rule.byMonthDay = n
  }
  const byMonth = parts.get('BYMONTH')
  if (byMonth !== undefined) {
    const months = byMonth.split(',').map(Number)
    if (rule.freq !== 'YEARLY' || months.some((n) => !Number.isInteger(n) || n < 1 || n > 12)) return null
    rule.byMonth = months
  }
  // Combinazioni che non sappiamo espandere in modo affidabile.
  if (rule.byMonthDay !== undefined && rule.byDay !== undefined) return null
  if (rule.freq === 'YEARLY' && rule.byDay !== undefined) return null
  if (rule.freq === 'MONTHLY' && rule.byMonth !== undefined) return null
  return rule
}

/** Giorni del mese (1-31) che cadono nel giorno della settimana, con la posizione richiesta. */
function monthDaysOf(year: number, month: number, ruleDay: RuleDay): number[] {
  const days: number[] = []
  const last = new Date(year, month + 1, 0).getDate()
  for (let d = 1; d <= last; d++) {
    if (new Date(year, month, d).getDay() === ruleDay.day) days.push(d)
  }
  if (ruleDay.nth === undefined) return days
  const picked = ruleDay.nth > 0 ? days[ruleDay.nth - 1] : days[days.length + ruleDay.nth]
  return picked === undefined ? [] : [picked]
}

/**
 * Espande la regola a partire da `startIso` e ritorna le occorrenze (inizio locale) che cadono in
 * [fromMs, toMs], escluse quelle in `exdates`. L'orario resta quello di `startIso`.
 */
export function expandRule(
  startIso: string,
  rule: RecurrenceRule,
  fromMs: number,
  toMs: number,
  exdates: ReadonlySet<string>,
): string[] {
  const base = localDate(startIso)
  if (!base) return []
  const baseMs = base.getTime()
  const by = base.getFullYear()
  const bmo = base.getMonth()
  const bday = base.getDate()
  const at = (y: number, mo: number, d: number) =>
    new Date(y, mo, d, base.getHours(), base.getMinutes(), base.getSeconds())
  const mondayOffset = (base.getDay() + 6) % 7
  const weekDays = rule.byDay ?? [{ day: base.getDay() }]
  const monthDay = rule.byMonthDay ?? bday
  const step = rule.interval
  const out: string[] = []
  let total = 0

  for (let p = 0; p < MAX_PERIODS; p++) {
    // Primo giorno del periodo p: se è oltre la finestra, le occorrenze successive lo sono di sicuro.
    const anchor =
      rule.freq === 'DAILY'
        ? at(by, bmo, bday + p * step)
        : rule.freq === 'WEEKLY'
          ? at(by, bmo, bday - mondayOffset + p * step * 7)
          : rule.freq === 'MONTHLY'
            ? at(by, bmo + p * step, 1)
            : at(by + p * step, 0, 1)
    if (anchor.getTime() > toMs) break

    let candidates: Date[]
    if (rule.freq === 'DAILY') {
      // Con BYDAY (es. feriali) il giorno deve essere tra quelli indicati.
      const wanted = rule.byDay ? rule.byDay.some((d) => d.day === anchor.getDay()) : true
      candidates = wanted ? [anchor] : []
    } else if (rule.freq === 'WEEKLY') {
      const weekMonday = bday - mondayOffset + p * step * 7
      candidates = weekDays
        .map((d) => ({ d, offset: (d.day + 6) % 7 }))
        .sort((a, b) => a.offset - b.offset)
        .map(({ offset }) => at(by, bmo, weekMonday + offset))
    } else if (rule.freq === 'MONTHLY') {
      const year = new Date(by, bmo + p * step, 1).getFullYear()
      const month = new Date(by, bmo + p * step, 1).getMonth()
      const days = rule.byDay
        ? weekDays.flatMap((d) => monthDaysOf(year, month, d))
        : // Il 31 di un mese corto non esiste: quell'occorrenza salta, come nei calendari.
          [monthDay].filter((d) => new Date(year, month, d).getDate() === d)
      candidates = [...new Set(days)].sort((a, b) => a - b).map((d) => at(year, month, d))
    } else {
      const year = by + p * step
      const months = rule.byMonth ?? [bmo + 1]
      candidates = months
        .map((m) => at(year, m - 1, monthDay))
        .filter((date) => date.getDate() === monthDay)
        .sort((a, b) => a.getTime() - b.getTime())
    }

    for (const cand of candidates) {
      if (cand.getTime() < baseMs) continue
      if (rule.until !== undefined && cand.getTime() > rule.until) return out
      total++
      if (rule.count !== undefined && total > rule.count) return out
      const iso = localIso(cand)
      if (cand.getTime() >= fromMs && cand.getTime() <= toMs && !exdates.has(iso)) {
        out.push(iso)
        if (out.length >= MAX_OCCURRENCES) return out
      }
    }
  }
  return out
}

/** Aggiunge una durata in millisecondi a un tempo locale. */
export function addLocal(iso: string, ms: number): string {
  const date = localDate(iso)
  return date ? localIso(new Date(date.getTime() + ms)) : iso
}
