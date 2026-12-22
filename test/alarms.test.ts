import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  type Alarm,
  defaultDate,
  describeRepeat,
  dueOccurrence,
  newAlarm,
  nextOccurrence,
  normalizeAlarm,
  timeUntil,
} from '../src/shared/alarms'

// 3 dicembre 2026 = giovedì (getDay 4)
const at = (h: number, m = 0, day = 3) => new Date(2026, 11, day, h, m, 0, 0)
const make = (over: Partial<Alarm>) => newAlarm({ id: 'a1', ...over }, at(6))

describe('sveglie: normalizzazione', () => {
  it('riporta ai valori predefiniti i campi sbagliati', () => {
    const a = normalizeAlarm({
      id: 'x',
      time: '25:99',
      days: [1, 1, 9, -1, 3] as never,
      date: 'boh' as never,
    })
    expect(a.time).toBe('07:00')
    expect(a.days).toEqual([1, 3])
    expect(a.date).toBeNull()
    expect(a.enabled).toBe(true)
    expect(a.sound).toBe(true)
  })
  it('accetta orari validi e taglia il nome', () => {
    expect(normalizeAlarm({ time: '07:30', label: 'x'.repeat(300) }).label).toHaveLength(100)
    expect(normalizeAlarm({ time: '07:30' }).time).toBe('07:30')
  })
})

describe('sveglie: calcolo delle occorrenze', () => {
  it('data proposta: oggi se futura, domani se passata', () => {
    expect(defaultDate('18:00', at(10))).toBe('2026-12-03')
    expect(defaultDate('08:00', at(10))).toBe('2026-12-04')
  })

  it('singola: prossima occorrenza solo se futura', () => {
    const a = make({ time: '18:00', date: '2026-12-03' })
    expect(nextOccurrence(a, at(10))).toEqual(at(18))
    expect(nextOccurrence(a, at(19))).toBeNull()
  })

  it('ricorrente: oggi se l’orario non è passato, altrimenti il giorno utile successivo', () => {
    const feriale = make({ time: '08:00', days: [1, 2, 3, 4, 5] })
    expect(nextOccurrence(feriale, at(7))).toEqual(at(8)) // giovedì
    expect(nextOccurrence(feriale, at(9))).toEqual(at(8, 0, 4)) // venerdì
    expect(nextOccurrence(feriale, at(9, 0, 4))).toEqual(at(8, 0, 7)) // lunedì 7
    const weekend = make({ time: '10:00', days: [6, 0] })
    expect(nextOccurrence(weekend, at(9))).toEqual(at(10, 0, 5)) // sabato 5
  })

  it('suona solo nella finestra di tolleranza e una volta sola', () => {
    const a = make({ time: '08:00', days: [4] })
    expect(dueOccurrence(a, at(7, 59))).toBeNull()
    expect(dueOccurrence(a, at(8, 0))).toEqual(at(8))
    expect(dueOccurrence(a, at(8, 9))).toEqual(at(8))
    expect(dueOccurrence(a, at(8, 11))).toBeNull() // mancata di troppo
    expect(dueOccurrence({ ...a, lastFiredAt: at(8, 0).toISOString() }, at(8, 1))).toBeNull()
    expect(dueOccurrence({ ...a, enabled: false }, at(8, 1))).toBeNull()
  })

  it('vede anche l’occorrenza di ieri subito dopo la mezzanotte', () => {
    const a = make({ time: '23:58', days: [4] }) // giovedì 3
    expect(dueOccurrence(a, at(0, 3, 4))).toEqual(at(23, 58, 3))
  })

  it('singola con data passata non suona', () => {
    expect(dueOccurrence(make({ time: '08:00', date: '2026-12-01' }), at(8, 1))).toBeNull()
  })
})

describe('sveglie: testi', () => {
  it('descrive la ripetizione', () => {
    expect(describeRepeat({ days: [], date: null })).toBe('Una volta')
    expect(describeRepeat({ days: [0, 1, 2, 3, 4, 5, 6], date: null })).toBe('Ogni giorno')
    expect(describeRepeat({ days: [5, 4, 3, 2, 1], date: null })).toBe('Lun–Ven')
    expect(describeRepeat({ days: [0, 6], date: null })).toBe('Sab e dom')
    expect(describeRepeat({ days: [5, 1, 3], date: null })).toBe('Lun, Mer, Ven')
  })
  it('conta alla rovescia', () => {
    expect(timeUntil(at(10, 0, 3), at(10, 0, 3))).toBe('tra meno di un minuto')
    expect(timeUntil(at(10, 8), at(10))).toBe('tra 8 min')
    expect(timeUntil(at(12, 15), at(10))).toBe('tra 2 h 15 min')
    expect(timeUntil(at(12), at(10))).toBe('tra 2 h')
    expect(timeUntil(at(12, 0, 5), at(10))).toBe('tra 2 giorni e 2 h')
  })
})

// ── Servizio: cosa succede quando una sveglia scatta ──
const mocks = vi.hoisted(() => ({
  shown: [] as { title: string; xml?: string }[],
  saved: [] as unknown[],
  alarms: [] as unknown[],
  sent: [] as string[],
}))

vi.mock('electron', () => ({
  Notification: class {
    static isSupported = () => true
    opts: { title: string; toastXml?: string }
    constructor(opts: { title: string; toastXml?: string }) {
      this.opts = opts
    }
    on() {}
    show() {
      mocks.shown.push({ title: this.opts.title, xml: this.opts.toastXml })
    }
  },
  BrowserWindow: {
    getFocusedWindow: () => null,
    getAllWindows: () => [
      {
        isDestroyed: () => false,
        isVisible: () => true,
        isMinimized: () => false,
        webContents: { send: (c: string) => mocks.sent.push(c) },
      },
    ],
  },
}))
vi.mock('../src/main/services/app-config', () => ({
  hasStorage: () => true,
  getStorage: () => ({
    listAlarms: async () => mocks.alarms,
    saveAlarm: async (a: unknown) => {
      mocks.saved.push(a)
      return a
    },
  }),
}))

describe('sveglie: servizio', () => {
  beforeEach(() => {
    mocks.shown.length = 0
    mocks.saved.length = 0
    mocks.sent.length = 0
    mocks.alarms = []
  })

  it('mostra la notifica, segna l’ultimo squillo e spegne le sveglie singole', async () => {
    const { checkAlarms } = await import('../src/main/services/alarms')
    mocks.alarms = [
      make({
        id: 'once',
        label: 'Pausa & caffè',
        time: '08:00',
        date: '2026-12-03',
      }),
      make({ id: 'rep', time: '08:00', days: [4] }),
      make({ id: 'later', time: '20:00', days: [4] }),
    ]
    await checkAlarms(at(8, 1))
    expect(mocks.shown).toHaveLength(2)
    const saved = mocks.saved as Alarm[]
    expect(saved.map((s) => s.id)).toEqual(['once', 'rep'])
    expect(saved[0]?.enabled).toBe(false) // singola: dopo lo squillo si spegne
    expect(saved[1]?.enabled).toBe(true) // ripetuta: resta attiva
    expect(saved.every((s) => s.lastFiredAt)).toBe(true)
    expect(mocks.sent).toContain('events:alarms-changed')
  })

  it('non suona se non c’è nulla di scaduto', async () => {
    const { checkAlarms } = await import('../src/main/services/alarms')
    mocks.alarms = [make({ time: '20:00', days: [4] })]
    await checkAlarms(at(8, 1))
    expect(mocks.shown).toHaveLength(0)
    expect(mocks.sent).toHaveLength(0)
  })
})
