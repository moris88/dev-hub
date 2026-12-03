import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  addTime,
  describeDuration,
  formatClock,
  isTimerDue,
  normalizeTimer,
  pauseTimer,
  remainingSec,
  restartTimer,
  resumeTimer,
  startTimer,
  TIMER_MAX_SEC,
  TIMER_PRESETS,
} from '../src/shared/timers'

const T0 = new Date('2026-12-03T10:00:00.000Z')
const at = (sec: number) => new Date(T0.getTime() + sec * 1000)

describe('countdown', () => {
  it('ha i tempi pronti richiesti', () => {
    expect(TIMER_PRESETS.map((p) => p.label)).toEqual(
      expect.arrayContaining(['5 min', '10 min', '15 min', '30 min', '60 min']),
    )
  })

  it('parte subito e scala i secondi (arrotondando per eccesso)', () => {
    const t = startTimer(300, 'Pasta', T0)
    expect(t.state).toBe('running')
    expect(remainingSec(t, T0)).toBe(300)
    expect(remainingSec(t, at(0.4))).toBe(300)
    expect(remainingSec(t, at(299.2))).toBe(1)
    expect(remainingSec(t, at(400))).toBe(0)
    expect(isTimerDue(t, at(299))).toBe(false)
    expect(isTimerDue(t, at(300))).toBe(true)
  })

  it('limita la durata', () => {
    expect(startTimer(0, '', T0).durationSec).toBe(1)
    expect(startTimer(10 ** 9, '', T0).durationSec).toBe(TIMER_MAX_SEC)
  })

  it('pausa e riprende senza perdere tempo', () => {
    const t = startTimer(600, '', T0)
    const paused = pauseTimer(t, at(100))
    expect(paused.state).toBe('paused')
    expect(remainingSec(paused, at(5000))).toBe(500)
    expect(isTimerDue(paused, at(5000))).toBe(false)
    const resumed = resumeTimer(paused, at(1000))
    expect(resumed.state).toBe('running')
    expect(remainingSec(resumed, at(1000))).toBe(500)
    expect(remainingSec(resumed, at(1200))).toBe(300)
  })

  it('aggiunge tempo e riavvia', () => {
    const t = startTimer(300, '', T0)
    expect(remainingSec(addTime(t, 60, at(100)), at(100))).toBe(260)
    expect(remainingSec(addTime(pauseTimer(t, at(100)), 60, at(500)), at(500))).toBe(260)
    const extended = addTime(startTimer(60, '', T0), 60, at(10))
    expect(remainingSec(extended, at(10))).toBe(110)
    expect(extended.durationSec).toBe(110)
    expect(remainingSec(extended, at(70))).toBe(50)
    const done = { ...t, state: 'finished' as const, endsAt: null, remainingSec: 0 }
    expect(addTime(done, 60, at(10))).toBe(done)
    const again = restartTimer(done, at(1000))
    expect(again.state).toBe('running')
    expect(remainingSec(again, at(1000))).toBe(300)
  })

  it('normalizza file malformati', () => {
    expect(normalizeTimer({ id: 'x', state: 'running' }).state).toBe('finished') // senza fine
    expect(normalizeTimer({ id: 'x', durationSec: -5 as never }).durationSec).toBe(1)
    expect(normalizeTimer({ id: 'x', state: 'boh' as never }).state).toBe('finished')
  })

  it('formatta il tempo', () => {
    expect(formatClock(300)).toBe('5:00')
    expect(formatClock(59)).toBe('0:59')
    expect(formatClock(3725)).toBe('1:02:05')
    expect(describeDuration(45)).toBe('45 s')
    expect(describeDuration(300)).toBe('5 min')
    expect(describeDuration(5400)).toBe('1 h 30 min')
    expect(describeDuration(7200)).toBe('2 h')
  })
})

const mocks = vi.hoisted(() => ({
  notified: [] as { title: string; body: string }[],
  saved: [] as { id: string; state: string }[],
  list: [] as unknown[],
  sent: [] as string[],
}))
vi.mock('electron', () => ({
  BrowserWindow: {
    getAllWindows: () => [
      { isDestroyed: () => false, webContents: { send: (c: string) => mocks.sent.push(c) } },
    ],
  },
}))
vi.mock('../src/main/services/alarms', () => ({
  notifyNow: (title: string, body: string) => mocks.notified.push({ title, body }),
}))
vi.mock('../src/main/services/app-config', () => ({
  hasStorage: () => true,
  getStorage: () => ({
    listTimers: async () => mocks.list,
    saveTimer: async (t: { id: string; state: string }) => {
      mocks.saved.push(t)
      return t
    },
  }),
}))

describe('countdown: servizio', () => {
  beforeEach(() => {
    mocks.notified.length = 0
    mocks.saved.length = 0
    mocks.sent.length = 0
  })

  it('notifica una sola volta quando il tempo finisce', async () => {
    const { checkTimers, refreshTimers } = await import('../src/main/services/timers')
    mocks.list = [startTimer(60, 'Tè', T0), startTimer(600, 'Lungo', T0)]
    await refreshTimers()
    await checkTimers(at(30))
    expect(mocks.notified).toHaveLength(0)
    await checkTimers(at(61))
    expect(mocks.notified).toEqual([{ title: 'Tè', body: 'Tempo scaduto (1 min)' }])
    expect(mocks.saved.map((s) => s.state)).toEqual(['finished'])
    expect(mocks.sent).toContain('events:alarms-changed')
    await checkTimers(at(62)) // già finito: niente doppioni
    expect(mocks.notified).toHaveLength(1)
  })
})
