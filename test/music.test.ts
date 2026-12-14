import { describe, expect, it } from 'vitest'
import {
  afterEnd,
  formatMusicTime,
  isMusicFile,
  musicTitle,
  musicTrackUrl,
  parseRange,
  stepTrack,
} from '../src/shared/music'

describe('parseRange', () => {
  it('legge bytes=a-b, bytes=a- e bytes=-n dentro il file', () => {
    expect(parseRange('bytes=0-99', 1000)).toEqual({ start: 0, end: 99 })
    expect(parseRange('bytes=500-', 1000)).toEqual({ start: 500, end: 999 })
    expect(parseRange('bytes=-100', 1000)).toEqual({ start: 900, end: 999 })
    expect(parseRange('bytes=0-5000', 1000)).toEqual({ start: 0, end: 999 })
  })

  it('rifiuta intervalli fuori dal file o non validi', () => {
    expect(parseRange('bytes=1000-', 1000)).toBeNull()
    expect(parseRange('bytes=50-10', 1000)).toBeNull()
    expect(parseRange('bytes=-0', 1000)).toBeNull()
    expect(parseRange('items=0-1', 1000)).toBeNull()
  })
})

describe('isMusicFile', () => {
  it('accetta solo gli mp3, senza distinguere le maiuscole', () => {
    expect(isMusicFile('brano.mp3')).toBe(true)
    expect(isMusicFile('BRANO.MP3')).toBe(true)
    expect(isMusicFile('.mp3')).toBe(false)
    expect(isMusicFile('brano.m4a')).toBe(false)
    expect(isMusicFile('brano.mp3.txt')).toBe(false)
  })
})

describe('musicTitle e musicTrackUrl', () => {
  it('toglie l’estensione e costruisce l’URL del protocollo', () => {
    expect(musicTitle('Lofi Mix.MP3')).toBe('Lofi Mix')
    expect(musicTrackUrl('abc')).toBe('devhub-music://track/abc')
  })
})

describe('afterEnd', () => {
  it('senza ripetizione la playlist si ferma alla fine', () => {
    expect(afterEnd(0, 3, 'off')).toBe(1)
    expect(afterEnd(2, 3, 'off')).toBeNull()
  })

  it('brano in loop riparte sempre dallo stesso indice', () => {
    expect(afterEnd(1, 3, 'one')).toBe(1)
    expect(afterEnd(2, 3, 'one')).toBe(2)
  })

  it('playlist in loop torna al primo brano alla fine', () => {
    expect(afterEnd(1, 3, 'all')).toBe(2)
    expect(afterEnd(2, 3, 'all')).toBe(0)
  })

  it('con una playlist vuota o un indice fuori intervallo non va avanti', () => {
    expect(afterEnd(0, 0, 'all')).toBeNull()
    expect(afterEnd(-1, 3, 'all')).toBeNull()
    expect(afterEnd(3, 3, 'all')).toBeNull()
  })
})

describe('stepTrack', () => {
  it('avanti e indietro dentro la playlist', () => {
    expect(stepTrack(0, 3, 1, 'off')).toBe(1)
    expect(stepTrack(1, 3, -1, 'off')).toBe(0)
  })

  it('ai bordi si ferma senza ripetizione playlist', () => {
    expect(stepTrack(2, 3, 1, 'off')).toBeNull()
    expect(stepTrack(0, 3, -1, 'one')).toBeNull()
  })

  it('con playlist in loop gira ai bordi', () => {
    expect(stepTrack(2, 3, 1, 'all')).toBe(0)
    expect(stepTrack(0, 3, -1, 'all')).toBe(2)
  })
})

describe('formatMusicTime', () => {
  it('formatta minuti e secondi, con le ore oltre un’ora', () => {
    expect(formatMusicTime(0)).toBe('0:00')
    expect(formatMusicTime(65.9)).toBe('1:05')
    expect(formatMusicTime(3725)).toBe('1:02:05')
  })

  it('valori non validi diventano 0:00', () => {
    expect(formatMusicTime(Number.NaN)).toBe('0:00')
    expect(formatMusicTime(Number.POSITIVE_INFINITY)).toBe('0:00')
    expect(formatMusicTime(-4)).toBe('0:00')
  })
})
