/** Funzioni pure per gli strumenti per sviluppatori (nessuna dipendenza, testabili). */

export type Result<T> = { ok: true; value: T } | { ok: false; error: string }

const fail = (e: unknown): { ok: false; error: string } => ({
  ok: false,
  error: e instanceof Error ? e.message : String(e),
})

// ───────────── JSON ─────────────

const sortKeys = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(sortKeys)
    : value && typeof value === 'object'
      ? Object.fromEntries(
          Object.entries(value as Record<string, unknown>)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, v]) => [k, sortKeys(v)]),
        )
      : value

export function jsonTransform(text: string, mode: 'format' | 'minify' | 'sort', indent = 2): Result<string> {
  try {
    const parsed: unknown = JSON.parse(text)
    const data = mode === 'sort' ? sortKeys(parsed) : parsed
    return { ok: true, value: JSON.stringify(data, null, mode === 'minify' ? 0 : indent) }
  } catch (e) {
    return fail(e)
  }
}

// ───────────── Base64 / URL ─────────────

export function base64Encode(text: string, urlSafe = false): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  const out = btoa(binary)
  return urlSafe ? out.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : out
}

export function base64Decode(text: string): Result<string> {
  try {
    const normalized = text.trim().replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4)
    const binary = atob(padded)
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
    return { ok: true, value: new TextDecoder('utf-8', { fatal: true }).decode(bytes) }
  } catch {
    return { ok: false, error: 'Base64 non valido.' }
  }
}

export function urlDecode(text: string): Result<string> {
  try {
    return { ok: true, value: decodeURIComponent(text.replace(/\+/g, ' ')) }
  } catch {
    return { ok: false, error: 'Sequenza % non valida.' }
  }
}

export function parseQuery(url: string): Result<{ key: string; value: string }[]> {
  try {
    const parsed = new URL(url.includes('://') ? url : `http://x/${url.replace(/^[/?]/, '?')}`)
    return { ok: true, value: [...parsed.searchParams].map(([key, value]) => ({ key, value })) }
  } catch (e) {
    return fail(e)
  }
}

// ───────────── JWT ─────────────

export interface JwtInfo {
  header: unknown
  payload: unknown
  /** Date leggibili per exp/iat/nbf, se presenti. */
  dates: { claim: string; iso: string; expired?: boolean }[]
}

export function decodeJwt(token: string, now = Date.now()): Result<JwtInfo> {
  const parts = token
    .trim()
    .replace(/^Bearer\s+/i, '')
    .split('.')
  if (parts.length < 2) return { ok: false, error: 'Un JWT ha almeno header e payload separati da un punto.' }
  const header = base64Decode(parts[0] ?? '')
  const payload = base64Decode(parts[1] ?? '')
  if (!header.ok || !payload.ok) return { ok: false, error: 'Header o payload non sono Base64 validi.' }
  try {
    const h: unknown = JSON.parse(header.value)
    const p = JSON.parse(payload.value) as Record<string, unknown>
    const dates: JwtInfo['dates'] = []
    for (const claim of ['iat', 'nbf', 'exp'] as const) {
      const v = p[claim]
      if (typeof v === 'number')
        dates.push({
          claim,
          iso: new Date(v * 1000).toISOString(),
          ...(claim === 'exp' ? { expired: v * 1000 < now } : {}),
        })
    }
    return { ok: true, value: { header: h, payload: p, dates } }
  } catch {
    return { ok: false, error: 'Header o payload non sono JSON validi.' }
  }
}

// ───────────── Timestamp ─────────────

export function timestampToDate(input: string): Result<{ iso: string; local: string; unit: 's' | 'ms' }> {
  const n = Number(input.trim())
  if (!input.trim() || !Number.isFinite(n)) return { ok: false, error: 'Inserisci un numero.' }
  // Sotto 1e11 sono secondi (fino all'anno 5138), altrimenti millisecondi.
  const unit = Math.abs(n) < 1e11 ? 's' : 'ms'
  const date = new Date(unit === 's' ? n * 1000 : n)
  if (Number.isNaN(date.getTime())) return { ok: false, error: 'Data fuori intervallo.' }
  return { ok: true, value: { iso: date.toISOString(), local: date.toLocaleString('it-IT'), unit } }
}

export function dateToTimestamp(input: string): Result<{ seconds: number; milliseconds: number }> {
  const date = new Date(input.trim())
  if (!input.trim() || Number.isNaN(date.getTime())) return { ok: false, error: 'Data non riconosciuta.' }
  return { ok: true, value: { seconds: Math.floor(date.getTime() / 1000), milliseconds: date.getTime() } }
}

// ───────────── Maiuscole/minuscole ─────────────

export function splitWords(text: string): string[] {
  return text
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
}

export const CASES = {
  camelCase: (w: string[]) => w.map((x, i) => (i ? cap(x) : x.toLowerCase())).join(''),
  PascalCase: (w: string[]) => w.map(cap).join(''),
  snake_case: (w: string[]) => w.map((x) => x.toLowerCase()).join('_'),
  'kebab-case': (w: string[]) => w.map((x) => x.toLowerCase()).join('-'),
  CONSTANT_CASE: (w: string[]) => w.map((x) => x.toUpperCase()).join('_'),
  'Title Case': (w: string[]) => w.map(cap).join(' '),
} as const

function cap(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
}

export function convertCase(text: string, style: keyof typeof CASES): string {
  return text
    .split('\n')
    .map((line) => CASES[style](splitWords(line)))
    .join('\n')
}

// ───────────── Colori ─────────────

export interface ColorInfo {
  hex: string
  rgb: string
  hsl: string
  r: number
  g: number
  b: number
}

export function parseColor(input: string): Result<ColorInfo> {
  const text = input.trim().toLowerCase()
  let r: number
  let g: number
  let b: number
  const hex = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/.exec(text)
  const rgb = /^rgba?\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})/.exec(text)
  const hsl = /^hsla?\(\s*(-?\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)%\s*[,\s]\s*(\d+(?:\.\d+)?)%/.exec(text)
  if (hex?.[1]) {
    const h = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join('') : hex[1]
    r = Number.parseInt(h.slice(0, 2), 16)
    g = Number.parseInt(h.slice(2, 4), 16)
    b = Number.parseInt(h.slice(4, 6), 16)
  } else if (rgb) {
    ;[r, g, b] = [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] as [number, number, number]
    if (r > 255 || g > 255 || b > 255) return { ok: false, error: 'I canali RGB vanno da 0 a 255.' }
  } else if (hsl) {
    const hue = ((Number(hsl[1]) % 360) + 360) % 360
    const s = Math.min(100, Number(hsl[2])) / 100
    const l = Math.min(100, Number(hsl[3])) / 100
    const k = (n: number) => (n + hue / 30) % 12
    const a = s * Math.min(l, 1 - l)
    const f = (n: number) =>
      Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))))
    ;[r, g, b] = [f(0), f(8), f(4)]
  } else return { ok: false, error: 'Formato non riconosciuto: usa #RRGGBB, rgb(r, g, b) o hsl(h, s%, l%).' }
  const hh = (n: number) => n.toString(16).padStart(2, '0')
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  const d = max - min
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  let h = 0
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6
    else if (max === gn) h = (bn - rn) / d + 2
    else h = (rn - gn) / d + 4
    h = Math.round(h * 60)
    if (h < 0) h += 360
  }
  return {
    ok: true,
    value: {
      hex: `#${hh(r)}${hh(g)}${hh(b)}`,
      rgb: `rgb(${r}, ${g}, ${b})`,
      hsl: `hsl(${h}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`,
      r,
      g,
      b,
    },
  }
}

// ───────────── Regex ─────────────

export interface RegexMatch {
  index: number
  text: string
  groups: string[]
}

export function regexMatches(pattern: string, flags: string, text: string): Result<RegexMatch[]> {
  if (!pattern) return { ok: true, value: [] }
  try {
    const re = new RegExp(pattern, flags.includes('g') ? flags : `${flags}g`)
    const out: RegexMatch[] = []
    for (const m of text.matchAll(re)) {
      out.push({ index: m.index ?? 0, text: m[0], groups: m.slice(1).map((g) => g ?? '') })
      if (out.length >= 500) break
    }
    return { ok: true, value: out }
  } catch (e) {
    return fail(e)
  }
}

// ───────────── Diff di righe ─────────────

export interface DiffLine {
  type: 'same' | 'add' | 'del'
  text: string
}

export function lineDiff(a: string, b: string): DiffLine[] {
  const x = a.split('\n')
  const y = b.split('\n')
  const n = x.length
  const m = y.length
  const width = m + 1
  const lcs = new Int32Array((n + 1) * width)
  const at = (i: number, j: number) => lcs[i * width + j] ?? 0
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      lcs[i * width + j] = x[i] === y[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1))
  const out: DiffLine[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (x[i] === y[j]) {
      out.push({ type: 'same', text: x[i] ?? '' })
      i++
      j++
    } else if (at(i + 1, j) >= at(i, j + 1)) out.push({ type: 'del', text: x[i++] ?? '' })
    else out.push({ type: 'add', text: y[j++] ?? '' })
  }
  while (i < n) out.push({ type: 'del', text: x[i++] ?? '' })
  while (j < m) out.push({ type: 'add', text: y[j++] ?? '' })
  return out
}

// ───────────── Password ─────────────

export function generatePassword(
  length: number,
  sets: { lower: boolean; upper: boolean; digits: boolean; symbols: boolean },
  random: (max: number) => number = (max) => {
    const buffer = new Uint32Array(1)
    // Rifiuto dei valori fuori dal multiplo di `max` per evitare distorsioni.
    const limit = Math.floor(0x1_0000_0000 / max) * max
    do crypto.getRandomValues(buffer)
    while ((buffer[0] ?? 0) >= limit)
    return (buffer[0] ?? 0) % max
  },
): string {
  const pools = [
    sets.lower ? 'abcdefghijkmnopqrstuvwxyz' : '',
    sets.upper ? 'ABCDEFGHJKLMNPQRSTUVWXYZ' : '',
    sets.digits ? '23456789' : '',
    sets.symbols ? '!@#$%^&*()-_=+[]{};:,.?' : '',
  ].filter(Boolean)
  if (!pools.length) return ''
  const all = pools.join('')
  const size = Math.max(pools.length, Math.min(128, length))
  // Almeno un carattere per ogni gruppo scelto, poi il resto a caso e un rimescolamento.
  const chars = pools.map((p) => p[random(p.length)] ?? '')
  while (chars.length < size) chars.push(all[random(all.length)] ?? '')
  for (let i = chars.length - 1; i > 0; i--) {
    const j = random(i + 1)
    ;[chars[i], chars[j]] = [chars[j] ?? '', chars[i] ?? '']
  }
  return chars.join('')
}

// ───────────── Hash ─────────────

export async function digestHex(
  text: string,
  algorithm: 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512',
): Promise<string> {
  const buffer = await crypto.subtle.digest(algorithm, new TextEncoder().encode(text))
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

// ───────────── Schedulazioni AWS (EventBridge / CloudWatch Events) ─────────────

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] // SUN = 1 come in AWS
const WEEKDAY_IT = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato']
const MONTH_IT = [
  'gennaio',
  'febbraio',
  'marzo',
  'aprile',
  'maggio',
  'giugno',
  'luglio',
  'agosto',
  'settembre',
  'ottobre',
  'novembre',
  'dicembre',
]

export const AWS_CRON_FIELDS = [
  'Minuti',
  'Ore',
  'Giorno del mese',
  'Mese',
  'Giorno della settimana',
  'Anno',
] as const

interface FieldSpec {
  min: number
  max: number
  names?: string[]
  /** Valore del primo nome (es. SUN = 1). */
  nameBase?: number
}

const FIELD_SPECS: FieldSpec[] = [
  { min: 0, max: 59 },
  { min: 0, max: 23 },
  { min: 1, max: 31 },
  { min: 1, max: 12, names: MONTHS, nameBase: 1 },
  { min: 1, max: 7, names: WEEKDAYS, nameBase: 1 },
  { min: 1970, max: 2199 },
]

interface Matcher {
  any: boolean
  /** Valori ammessi per elenchi, intervalli e passi. */
  values: Set<number>
  last: boolean
  /** Giorno del mese `nW`: il giorno feriale più vicino. */
  weekdayNear: number[]
  lastWeekday: boolean
  /** Giorno della settimana `d#n` (n-esimo) o `dL` (ultimo). */
  nth: { day: number; n: number }[]
  lastOf: number[]
}

const emptyMatcher = (): Matcher => ({
  any: false,
  values: new Set(),
  last: false,
  weekdayNear: [],
  lastWeekday: false,
  nth: [],
  lastOf: [],
})

function toNumber(token: string, spec: FieldSpec): number | null {
  const upper = token.toUpperCase()
  const named = spec.names?.indexOf(upper) ?? -1
  if (named >= 0) return named + (spec.nameBase ?? 0)
  if (!/^\d+$/.test(token)) return null
  const n = Number(token)
  return n >= spec.min && n <= spec.max ? n : null
}

function parseField(text: string, index: number): Result<Matcher> {
  const spec = FIELD_SPECS[index] as FieldSpec
  const label = AWS_CRON_FIELDS[index]
  const m = emptyMatcher()
  if (text === '?') {
    if (index !== 2 && index !== 4)
      return { ok: false, error: `«?» è ammesso solo in giorno del mese e giorno della settimana.` }
    m.any = true
    return { ok: true, value: m }
  }
  for (const part of text.split(',')) {
    if (!part) return { ok: false, error: `${label}: elemento vuoto.` }
    if (part === '*') {
      for (let v = spec.min; v <= spec.max; v++) m.values.add(v)
      m.any = true
      continue
    }
    if (index === 2 && part.toUpperCase() === 'L') {
      m.last = true
      continue
    }
    if (index === 2 && part.toUpperCase() === 'LW') {
      m.lastWeekday = true
      continue
    }
    const w = index === 2 ? /^(\d{1,2})W$/i.exec(part) : null
    if (w) {
      const d = Number(w[1])
      if (d < 1 || d > 31) return { ok: false, error: `${label}: giorno non valido in «${part}».` }
      m.weekdayNear.push(d)
      continue
    }
    if (index === 4) {
      const nth = /^([A-Za-z0-9]+)#([1-5])$/.exec(part)
      if (nth) {
        const d = toNumber(nth[1] as string, spec)
        if (d === null) return { ok: false, error: `${label}: giorno non valido in «${part}».` }
        m.nth.push({ day: d, n: Number(nth[2]) })
        continue
      }
      const lastOf = /^([A-Za-z0-9]+)L$/i.exec(part)
      if (lastOf && toNumber(lastOf[1] as string, spec) !== null) {
        m.lastOf.push(toNumber(lastOf[1] as string, spec) as number)
        continue
      }
    }
    const step = /^(.+)\/(\d+)$/.exec(part)
    const base = step ? (step[1] as string) : part
    const stepSize = step ? Number(step[2]) : 1
    if (step && stepSize < 1) return { ok: false, error: `${label}: il passo deve essere almeno 1.` }
    let from: number | null
    let to: number | null
    if (base === '*') {
      from = spec.min
      to = spec.max
    } else if (base.includes('-')) {
      const [a, b] = base.split('-') as [string, string]
      from = toNumber(a, spec)
      to = toNumber(b, spec)
    } else {
      from = toNumber(base, spec)
      to = step ? spec.max : from
    }
    if (from === null || to === null)
      return { ok: false, error: `${label}: valore non valido «${part}» (ammessi ${spec.min}-${spec.max}).` }
    if (to < from) return { ok: false, error: `${label}: intervallo al contrario «${part}».` }
    for (let v = from; v <= to; v += stepSize) m.values.add(v)
  }
  return { ok: true, value: m }
}

export type AwsSchedule =
  | { kind: 'cron'; fields: string[]; matchers: Matcher[] }
  | { kind: 'rate'; value: number; unit: 'minute' | 'hour' | 'day'; ms: number }
  | { kind: 'at'; date: Date }

export function parseAwsSchedule(expression: string): Result<AwsSchedule> {
  const text = expression.trim()
  const cron = /^cron\((.*)\)$/i.exec(text)
  if (cron) {
    const fields = (cron[1] ?? '').trim().split(/\s+/)
    if (fields.length !== 6)
      return {
        ok: false,
        error: 'Un cron AWS ha 6 campi: minuti ore giorno-mese mese giorno-settimana anno.',
      }
    const matchers: Matcher[] = []
    for (let i = 0; i < 6; i++) {
      const parsed = parseField(fields[i] as string, i)
      if (!parsed.ok) return parsed
      matchers.push(parsed.value)
    }
    if ((fields[2] === '?') === (fields[4] === '?'))
      return {
        ok: false,
        error: 'Giorno del mese e giorno della settimana: uno dei due deve essere «?» e l’altro no.',
      }
    return { ok: true, value: { kind: 'cron', fields, matchers } }
  }
  const rate = /^rate\(\s*(\d+)\s+(minutes?|hours?|days?)\s*\)$/i.exec(text)
  if (rate) {
    const value = Number(rate[1])
    const unitWord = (rate[2] as string).toLowerCase()
    const unit = unitWord.startsWith('minute') ? 'minute' : unitWord.startsWith('hour') ? 'hour' : 'day'
    if (value < 1) return { ok: false, error: 'Il valore di rate deve essere almeno 1.' }
    if ((value === 1) !== !unitWord.endsWith('s'))
      return {
        ok: false,
        error:
          value === 1
            ? 'Con valore 1 l’unità è singolare (minute, hour, day).'
            : 'Con valore maggiore di 1 l’unità è plurale (minutes, hours, days).',
      }
    const ms = value * (unit === 'minute' ? 60_000 : unit === 'hour' ? 3_600_000 : 86_400_000)
    return { ok: true, value: { kind: 'rate', value, unit, ms } }
  }
  const at = /^at\((\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})\)$/i.exec(text)
  if (at) {
    const date = new Date(`${at[1]}Z`)
    if (Number.isNaN(date.getTime())) return { ok: false, error: 'Data non valida in at().' }
    return { ok: true, value: { kind: 'at', date } }
  }
  return { ok: false, error: 'Usa cron(…), rate(…) oppure at(AAAA-MM-GGThh:mm:ss).' }
}

function dayMatches(schedule: Extract<AwsSchedule, { kind: 'cron' }>, date: Date): boolean {
  const [, , dom, month, dow, year] = schedule.matchers as [
    Matcher,
    Matcher,
    Matcher,
    Matcher,
    Matcher,
    Matcher,
  ]
  if (!year.values.has(date.getUTCFullYear()) || !month.values.has(date.getUTCMonth() + 1)) return false
  const day = date.getUTCDate()
  const weekday = date.getUTCDay() + 1 // domenica = 1
  const daysInMonth = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()
  if (!dom.any) {
    const isWeekday = (d: number) => {
      const w = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), d)).getUTCDay()
      return w >= 1 && w <= 5
    }
    const nearest = (target: number): number => {
      const t = Math.min(target, daysInMonth)
      if (isWeekday(t)) return t
      const w = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), t)).getUTCDay()
      if (w === 6) return t - 1 >= 1 ? t - 1 : t + 2 // sabato → venerdì (o lunedì se è il giorno 1)
      return t + 1 <= daysInMonth ? t + 1 : t - 2 // domenica → lunedì (o venerdì a fine mese)
    }
    if (dom.values.has(day)) return true
    if (dom.last && day === daysInMonth) return true
    if (dom.lastWeekday) {
      let d = daysInMonth
      while (!isWeekday(d)) d--
      if (day === d) return true
    }
    return dom.weekdayNear.some((t) => nearest(t) === day)
  }
  if (!dow.any) {
    if (dow.values.has(weekday)) return true
    if (dow.lastOf.includes(weekday) && day + 7 > daysInMonth) return true
    return dow.nth.some((n) => n.day === weekday && Math.ceil(day / 7) === n.n)
  }
  return true
}

/** Prossime esecuzioni (UTC) a partire da `from`, escluso. Per rate() parte da `from` + intervallo. */
export function nextAwsRuns(schedule: AwsSchedule, from: Date, count = 10): Date[] {
  if (schedule.kind === 'at') return schedule.date > from ? [schedule.date] : []
  if (schedule.kind === 'rate')
    return Array.from({ length: count }, (_, i) => new Date(from.getTime() + schedule.ms * (i + 1)))
  const minutes = [...(schedule.matchers[0] as Matcher).values].sort((a, b) => a - b)
  const hours = [...(schedule.matchers[1] as Matcher).values].sort((a, b) => a - b)
  const out: Date[] = []
  const day = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()))
  const limit = Date.UTC(from.getUTCFullYear() + 8, 0, 1)
  while (out.length < count && day.getTime() < limit) {
    if (dayMatches(schedule, day))
      for (const h of hours)
        for (const m of minutes) {
          const run = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), h, m))
          if (run > from && out.length < count) out.push(run)
        }
    day.setUTCDate(day.getUTCDate() + 1)
  }
  return out
}

function describeField(text: string, index: number): string {
  if (text === '?') return 'qualsiasi'
  const name = (v: string): string => {
    const spec = FIELD_SPECS[index] as FieldSpec
    const n = toNumber(v, spec)
    if (n === null) return v
    if (index === 3) return MONTH_IT[n - 1] ?? v
    if (index === 4) return WEEKDAY_IT[n - 1] ?? v
    return String(n)
  }
  return text
    .split(',')
    .map((part) => {
      if (part === '*') return 'ogni valore'
      if (/^L$/i.test(part)) return 'ultimo giorno del mese'
      if (/^LW$/i.test(part)) return 'ultimo giorno feriale del mese'
      const w = /^(\d+)W$/i.exec(part)
      if (w) return `giorno feriale più vicino al ${w[1]}`
      const nth = /^(.+)#(\d)$/.exec(part)
      if (nth) return `${nth[2]}° ${name(nth[1] as string)} del mese`
      const lastOf = index === 4 ? /^(.+)L$/i.exec(part) : null
      if (lastOf) return `ultimo ${name(lastOf[1] as string)} del mese`
      const step = /^(.+)\/(\d+)$/.exec(part)
      if (step) return `ogni ${step[2]} a partire da ${step[1] === '*' ? 'inizio' : name(step[1] as string)}`
      if (part.includes('-')) {
        const [a, b] = part.split('-') as [string, string]
        return `da ${name(a)} a ${name(b)}`
      }
      return name(part)
    })
    .join(', ')
}

/** Spiegazione in italiano: riepilogo e dettaglio campo per campo. */
export function describeAwsSchedule(schedule: AwsSchedule): { summary: string; details: string[] } {
  if (schedule.kind === 'at')
    return {
      summary: `Una sola volta il ${schedule.date.toISOString().replace('T', ' ').slice(0, 19)} UTC.`,
      details: [],
    }
  if (schedule.kind === 'rate') {
    const unit = { minute: 'minuti', hour: 'ore', day: 'giorni' }[schedule.unit]
    return {
      summary:
        schedule.value === 1
          ? `Ogni ${{ minute: 'minuto', hour: 'ora', day: 'giorno' }[schedule.unit]}.`
          : `Ogni ${schedule.value} ${unit}.`,
      details: [],
    }
  }
  const [min, hour, dom, month, dow, year] = schedule.fields as [
    string,
    string,
    string,
    string,
    string,
    string,
  ]
  const details = schedule.fields.map((f, i) => `${AWS_CRON_FIELDS[i]}: ${describeField(f, i)}`)
  const pad = (v: string) => v.padStart(2, '0')
  const time =
    /^\d+$/.test(min) && /^\d+$/.test(hour)
      ? `alle ${pad(hour)}:${pad(min)} UTC`
      : `(minuti: ${describeField(min, 0)}; ore: ${describeField(hour, 1)}) UTC`
  const when =
    dom === '*' && dow === '?' && month === '*'
      ? 'Ogni giorno'
      : dow !== '?'
        ? `Nei giorni della settimana: ${describeField(dow, 4)}`
        : `Nei giorni del mese: ${describeField(dom, 2)}`
  const extra = [
    month !== '*' ? `mese: ${describeField(month, 3)}` : '',
    year !== '*' ? `anno: ${year}` : '',
  ].filter(Boolean)
  return { summary: `${when} ${time}${extra.length ? ` · ${extra.join(', ')}` : ''}.`, details }
}
