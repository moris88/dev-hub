import { describe, expect, it } from 'vitest'
import { randomTrackIndex } from '../src/shared/music'

describe('randomTrackIndex', () => {
  it('playlist vuota: nessun brano', () => {
    expect(randomTrackIndex(0, -1)).toBeNull()
  })
  it('un solo brano: sempre quello', () => {
    expect(randomTrackIndex(1, 0)).toBe(0)
  })
  it('non ripete il brano in ascolto e copre tutti gli altri', () => {
    const seen = new Set<number>()
    for (let i = 0; i < 1000; i++) {
      const r = randomTrackIndex(4, 2, () => i / 1000)
      expect(r).not.toBe(2)
      if (r !== null) seen.add(r)
    }
    expect([...seen].sort()).toEqual([0, 1, 3])
  })
  it('senza brano in ascolto sceglie tra tutti', () => {
    expect(randomTrackIndex(3, -1, () => 0)).toBe(0)
    expect(randomTrackIndex(3, -1, () => 0.999)).toBe(2)
  })
})
