import { describe, expect, it } from 'vitest'
import {
  isIpv4,
  isTextFileName,
  parseAlarmPatch,
  parseEmailPatch,
  parseEventInput,
  parseTaskPatch,
  parseTextPatch,
  parseTextSend,
  REMOTE_MAX_TEXT,
  remoteUrl,
  safeFileName,
  textFileName,
  uniqueName,
  validPort,
  weekKeyOf,
} from '../src/shared/remote'

describe('remote', () => {
  it('valida porta e indirizzo', () => {
    expect(validPort(4780)).toBe(true)
    expect(validPort(80)).toBe(false)
    expect(validPort(70000)).toBe(false)
    expect(isIpv4('192.168.1.10')).toBe(true)
    expect(isIpv4('300.1.1.1')).toBe(false)
    expect(isIpv4('::1')).toBe(false)
  })

  it('mette il token nel frammento', () => {
    expect(remoteUrl('192.168.1.2', 4780, 'abc')).toBe('http://192.168.1.2:4780/#t=abc')
  })

  it('senza codice di accesso l URL non ha frammento', () => {
    expect(remoteUrl('192.168.1.2', 4780, null)).toBe('http://192.168.1.2:4780/')
  })

  it('rifiuta nomi file pericolosi', () => {
    expect(safeFileName('foto.jpg')).toBe('foto.jpg')
    for (const bad of ['../x', 'a/b', 'a\\b', '..', 'con.txt', 'x.', 'a:b', '', 42])
      expect(safeFileName(bad)).toBeNull()
  })

  it('rende unici i nomi', () => {
    expect(uniqueName('a.txt', new Set())).toBe('a.txt')
    expect(uniqueName('a.txt', new Set(['a.txt', 'a (2).txt']))).toBe('a (3).txt')
    expect(uniqueName('README', new Set(['readme']))).toBe('README (2)')
  })

  it('filtra le modifiche ai task', () => {
    expect(
      parseTaskPatch({
        title: 'x',
        priority: 'bad',
        status: 'done',
        dueDate: '2026-01-02',
        id: 'z',
      }),
    ).toEqual({ title: 'x', status: 'done', dueDate: '2026-01-02' })
    expect(parseTaskPatch({ dueDate: null, completed: true })).toEqual({
      dueDate: null,
      completed: true,
    })
    expect(parseTaskPatch('x')).toEqual({})
  })

  it('filtra note, documenti ed email', () => {
    expect(parseTextPatch({ title: 'a', content: 'b', deletedAt: 'x' })).toEqual({ title: 'a', content: 'b' })
    expect(parseEmailPatch({ subject: 's', context: 'no' })).toEqual({
      subject: 's',
    })
  })

  it('filtra gli allarmi', () => {
    expect(parseAlarmPatch({ time: '25:00', days: [1, 1, 9], enabled: false })).toEqual({
      days: [1],
      enabled: false,
    })
  })

  it('valida gli eventi', () => {
    expect(
      parseEventInput({
        title: ' Call ',
        start: '2026-12-09T10:00',
        end: '2026-12-09T11:00',
        type: 'MEETING',
      }),
    ).toEqual({
      title: 'Call',
      start: '2026-12-09T10:00:00',
      end: '2026-12-09T11:00:00',
      type: 'MEETING',
    })
    expect(
      parseEventInput({
        title: 'x',
        start: '2026-12-09T11:00',
        end: '2026-12-09T10:00',
      }),
    ).toBeNull()
    expect(
      parseEventInput({
        title: 'x',
        start: '2026-12-09T10:00',
        end: '2026-12-10T11:00',
      }),
    ).toBeNull()
    expect(
      parseEventInput({
        title: 'x',
        start: '2026-12-09T10:00',
        end: '2026-12-09T11:00',
        type: 'PROJECT_P1',
      })?.type,
    ).toBe('CUSTOM')
    expect(
      parseEventInput({
        title: 'x',
        start: '2026-12-09T10:00',
        end: '2026-12-09T11:00',
        meetLink: 'javascript:alert(1)',
      }),
    ).not.toHaveProperty('meetLink')
  })

  it('calcola il lunedì della settimana', () => {
    expect(weekKeyOf('2026-12-09')).toBe('2026-12-07')
    expect(weekKeyOf('2026-12-13')).toBe('2026-12-07')
    expect(weekKeyOf('2026-02-30')).toBeNull()
  })
})

describe('testo dal telefono al PC', () => {
  it('valida il testo: non vuoto, normalizzato, entro il limite', () => {
    expect(parseTextSend({ text: '  ciao\r\nmondo  ' })).toBe('ciao\nmondo')
    expect(() => parseTextSend({ text: '   ' })).toThrow('vuoto')
    expect(() => parseTextSend({})).toThrow('mancante')
    expect(() => parseTextSend({ text: 'a'.repeat(REMOTE_MAX_TEXT + 1) })).toThrow('troppo lungo')
  })

  it('dà al file un nome datato .txt', () => {
    expect(textFileName(new Date(2026, 11, 13, 9, 30, 15))).toBe('testo-20261213-093015.txt')
    expect(isTextFileName('Appunti.TXT')).toBe(true)
    expect(isTextFileName('foto.png')).toBe(false)
  })
})
