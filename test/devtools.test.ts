import { describe, expect, it } from 'vitest'
import {
  base64Decode,
  base64Encode,
  convertCase,
  dateToTimestamp,
  decodeJwt,
  describeAwsSchedule,
  digestHex,
  generatePassword,
  jsonTransform,
  lineDiff,
  nextAwsRuns,
  parseAwsSchedule,
  parseColor,
  parseQuery,
  regexMatches,
  timestampToDate,
  urlDecode,
} from '../src/shared/devtools'

describe('strumenti per sviluppatori', () => {
  it('JSON: formatta, minifica, ordina e segnala gli errori', () => {
    expect(jsonTransform('{"b":1,"a":{"d":1,"c":2}}', 'format')).toEqual({
      ok: true,
      value: '{\n  "b": 1,\n  "a": {\n    "d": 1,\n    "c": 2\n  }\n}',
    })
    expect(jsonTransform('{ "a": 1 }', 'minify')).toEqual({ ok: true, value: '{"a":1}' })
    expect(jsonTransform('{"b":1,"a":2}', 'sort')).toMatchObject({ ok: true })
    const sorted = jsonTransform('{"b":1,"a":2}', 'minify')
    expect(sorted).toEqual({ ok: true, value: '{"b":1,"a":2}' })
    expect(jsonTransform('{"b":1,"a":2}', 'sort', 0)).toEqual({ ok: true, value: '{"a":2,"b":1}' })
    expect(jsonTransform('{rotto', 'format').ok).toBe(false)
  })

  it('Base64: round trip con accenti ed emoji, URL-safe e input non valido', () => {
    const text = 'Città è così 😀'
    expect(base64Decode(base64Encode(text))).toEqual({ ok: true, value: text })
    expect(base64Encode('??>>', true)).not.toMatch(/[+/=]/)
    expect(base64Decode(base64Encode('??>>', true))).toEqual({ ok: true, value: '??>>' })
    expect(base64Decode('%%%').ok).toBe(false)
  })

  it('URL: decodifica e parametri query', () => {
    expect(urlDecode('a%20b+c')).toEqual({ ok: true, value: 'a b c' })
    expect(urlDecode('%E0%A4%A').ok).toBe(false)
    expect(parseQuery('https://x.it/api?id=42&f=a%20b')).toEqual({
      ok: true,
      value: [
        { key: 'id', value: '42' },
        { key: 'f', value: 'a b' },
      ],
    })
  })

  it('JWT: legge il payload e indica se è scaduto', () => {
    const enc = (o: unknown) => base64Encode(JSON.stringify(o), true)
    const token = `${enc({ alg: 'HS256' })}.${enc({ sub: '1', exp: 1_000 })}.firma`
    const result = decodeJwt(token, 2_000_000)
    expect(result.ok && result.value.payload).toEqual({ sub: '1', exp: 1_000 })
    expect(result.ok && result.value.dates[0]).toMatchObject({ claim: 'exp', expired: true })
    expect(decodeJwt('abc').ok).toBe(false)
  })

  it('Timestamp: secondi o millisecondi e conversione inversa', () => {
    expect(timestampToDate('0')).toMatchObject({
      ok: true,
      value: { iso: '1970-01-01T00:00:00.000Z', unit: 's' },
    })
    expect(timestampToDate('1796254933000')).toMatchObject({ ok: true, value: { unit: 'ms' } })
    expect(timestampToDate('abc').ok).toBe(false)
    expect(dateToTimestamp('1970-01-01T00:01:00Z')).toEqual({
      ok: true,
      value: { seconds: 60, milliseconds: 60_000 },
    })
    expect(dateToTimestamp('boh').ok).toBe(false)
  })

  it('Stili: camel, snake, kebab, costante', () => {
    expect(convertCase('nome utenteCompleto-ID', 'camelCase')).toBe('nomeUtenteCompletoId')
    expect(convertCase('nome utente', 'snake_case')).toBe('nome_utente')
    expect(convertCase('nomeUtente', 'kebab-case')).toBe('nome-utente')
    expect(convertCase('nome utente', 'CONSTANT_CASE')).toBe('NOME_UTENTE')
    expect(convertCase('uno due\ntre quattro', 'PascalCase')).toBe('UnoDue\nTreQuattro')
  })

  it('Colori: HEX, RGB e HSL', () => {
    const red = parseColor('#f00')
    expect(red).toMatchObject({
      ok: true,
      value: { hex: '#ff0000', rgb: 'rgb(255, 0, 0)', hsl: 'hsl(0, 100%, 50%)' },
    })
    expect(parseColor('rgb(16, 185, 129)')).toMatchObject({ ok: true, value: { hex: '#10b981' } })
    expect(parseColor('hsl(120, 100%, 25%)')).toMatchObject({ ok: true, value: { hex: '#008000' } })
    expect(parseColor('rgb(300, 0, 0)').ok).toBe(false)
    expect(parseColor('verdino').ok).toBe(false)
  })

  it('Regex: corrispondenze, gruppi ed errori di sintassi', () => {
    expect(regexMatches('(\\d+)-(\\d+)', '', 'a 1-2 e 33-44')).toEqual({
      ok: true,
      value: [
        { index: 2, text: '1-2', groups: ['1', '2'] },
        { index: 8, text: '33-44', groups: ['33', '44'] },
      ],
    })
    expect(regexMatches('(', 'g', 'x').ok).toBe(false)
    expect(regexMatches('', 'g', 'x')).toEqual({ ok: true, value: [] })
  })

  it('Diff: righe uguali, aggiunte e rimosse', () => {
    expect(lineDiff('a\nb\nc', 'a\nc\nd')).toEqual([
      { type: 'same', text: 'a' },
      { type: 'del', text: 'b' },
      { type: 'same', text: 'c' },
      { type: 'add', text: 'd' },
    ])
    expect(lineDiff('x', 'x').every((l) => l.type === 'same')).toBe(true)
  })

  it('Password: lunghezza, gruppi richiesti e nessun gruppo', () => {
    const pass = generatePassword(30, { lower: true, upper: true, digits: true, symbols: true })
    expect(pass).toHaveLength(30)
    expect(pass).toMatch(/[a-z]/)
    expect(pass).toMatch(/[A-Z]/)
    expect(pass).toMatch(/[0-9]/)
    expect(pass).toMatch(/[^a-zA-Z0-9]/)
    expect(generatePassword(10, { lower: false, upper: false, digits: false, symbols: false })).toBe('')
    expect(generatePassword(12, { lower: false, upper: false, digits: true, symbols: false })).toMatch(
      /^[2-9]{12}$/,
    )
  })

  it('Hash: SHA-256 noto', async () => {
    expect(await digestHex('abc', 'SHA-256')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    )
  })
})

describe('schedulazioni AWS', () => {
  const from = new Date('2026-12-03T10:00:00Z')
  const runs = (expr: string, n = 3) => {
    const parsed = parseAwsSchedule(expr)
    if (!parsed.ok) throw new Error(parsed.error)
    return nextAwsRuns(parsed.value, from, n).map((d) => d.toISOString().slice(0, 16))
  }

  it('cron giornaliero e orario di lavoro', () => {
    expect(runs('cron(0 8 * * ? *)')).toEqual(['2026-12-04T08:00', '2026-12-05T08:00', '2026-12-06T08:00'])
    // 3 dic 2026 = giovedì: poi venerdì, e dopo il weekend lunedì.
    expect(runs('cron(30 7 ? * MON-FRI *)')).toEqual([
      '2026-12-04T07:30',
      '2026-12-07T07:30',
      '2026-12-08T07:30',
    ])
    expect(runs('cron(0/15 10-11 ? * THU *)', 4)).toEqual([
      '2026-12-03T10:15',
      '2026-12-03T10:30',
      '2026-12-03T10:45',
      '2026-12-03T11:00',
    ])
  })

  it('ultimo giorno, primo lunedì, giorno feriale più vicino', () => {
    expect(runs('cron(0 12 L * ? *)')).toEqual(['2026-12-31T12:00', '2027-01-31T12:00', '2027-02-28T12:00'])
    expect(runs('cron(0 9 ? * 2#1 *)', 2)).toEqual(['2026-12-07T09:00', '2027-01-04T09:00'])
    // 15 agosto 2026 è sabato (venerdì 14), ma è già passato: nessuna esecuzione futura.
    expect(runs('cron(0 0 15W 8 ? 2026)', 1)).toEqual([])
    expect(runs('cron(0 0 15W 8 ? 2027)', 1)).toEqual(['2027-08-16T00:00'])
    expect(runs('cron(0 6 ? * 6L *)', 2)).toEqual(['2026-12-25T06:00', '2027-01-29T06:00'])
  })

  it('rate e at', () => {
    expect(runs('rate(5 minutes)', 2)).toEqual(['2026-12-03T10:05', '2026-12-03T10:10'])
    expect(runs('at(2026-12-31T23:00:00)')).toEqual(['2026-12-31T23:00'])
    expect(runs('at(2020-01-01T00:00:00)')).toEqual([])
  })

  it('segnala le espressioni non valide', () => {
    for (const bad of [
      'cron(0 8 * * * *)', // manca «?»
      'cron(0 8 15 * MON *)', // tutti e due valorizzati
      'cron(61 8 * * ? *)',
      'cron(0 8 * * ?)', // 5 campi
      'rate(1 minutes)',
      'rate(5 minute)',
      'rate(0 hours)',
      'at(ieri)',
      'ogni giorno',
      'cron(0 8 ? * FOO *)',
    ])
      expect(parseAwsSchedule(bad).ok, bad).toBe(false)
  })

  it('spiega in italiano', () => {
    const parsed = parseAwsSchedule('cron(30 7 ? * MON-FRI *)')
    expect(parsed.ok && describeAwsSchedule(parsed.value).summary).toContain('alle 07:30 UTC')
    const every = parseAwsSchedule('rate(1 hour)')
    expect(every.ok && describeAwsSchedule(every.value).summary).toBe('Ogni ora.')
  })
})
