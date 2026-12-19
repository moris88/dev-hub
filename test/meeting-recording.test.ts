import { describe, expect, it } from 'vitest'
import {
  IDLE_RECORDING,
  isRecordingCommand,
  normalizeRecordingSnapshot,
  RECORDING_TITLE_MAX,
} from '../src/shared/meeting-recording'

describe('normalizeRecordingSnapshot', () => {
  it('senza registrazione attiva torna lo stato vuoto', () => {
    expect(normalizeRecordingSnapshot(null)).toEqual(IDLE_RECORDING)
    expect(normalizeRecordingSnapshot('x')).toEqual(IDLE_RECORDING)
    expect(normalizeRecordingSnapshot({ active: false, title: 'Riunione' })).toEqual(IDLE_RECORDING)
  })

  it('tiene i dati della registrazione attiva', () => {
    expect(
      normalizeRecordingSnapshot({
        active: true,
        startedAt: 1_700_000_000_000,
        title: 'Cliente Alfa',
        groupKey: 'progetto-1',
        meetingId: 'riunione-9',
      }),
    ).toEqual({
      active: true,
      startedAt: 1_700_000_000_000,
      title: 'Cliente Alfa',
      groupKey: 'progetto-1',
      meetingId: 'riunione-9',
    })
  })

  it('usa un titolo di riserva e tronca il titolo troppo lungo', () => {
    const snap = normalizeRecordingSnapshot({ active: true, startedAt: null, title: '' })
    expect(snap.title).toBe('Riunione')
    const long = normalizeRecordingSnapshot({ active: true, startedAt: 1, title: 'a'.repeat(500) })
    expect(long.title.length).toBe(RECORDING_TITLE_MAX)
  })

  it('scarta l’orario non numerico', () => {
    expect(normalizeRecordingSnapshot({ active: true, startedAt: 'ieri', title: 'x' }).startedAt).toBeNull()
  })
})

describe('isRecordingCommand', () => {
  it('ammette solo stop e open', () => {
    expect(isRecordingCommand('stop')).toBe(true)
    expect(isRecordingCommand('open')).toBe(true)
    expect(isRecordingCommand('delete')).toBe(false)
    expect(isRecordingCommand(undefined)).toBe(false)
  })
})
