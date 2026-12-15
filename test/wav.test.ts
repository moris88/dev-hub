import { describe, expect, it } from 'vitest'
import { floatToPcm16, WAV_HEADER_BYTES, wavHeader } from '../src/shared/wav'

describe('floatToPcm16', () => {
  it('mappa -1..1 su -32768..32767 e satura i valori fuori range', () => {
    const out = floatToPcm16(new Float32Array([0, 1, -1, 2, -3]))
    expect(Array.from(out)).toEqual([0, 32767, -32768, 32767, -32768])
  })

  it('un valore non numerico diventa silenzio', () => {
    expect(Array.from(floatToPcm16(new Float32Array([Number.NaN])))).toEqual([0])
  })
})

describe('wavHeader', () => {
  it('scrive un’intestazione RIFF PCM mono 16 kHz 16 bit', () => {
    const bytes = wavHeader(3200)
    const view = new DataView(bytes.buffer)
    const text = (offset: number, length: number) =>
      String.fromCharCode(...bytes.slice(offset, offset + length))

    expect(bytes.length).toBe(WAV_HEADER_BYTES)
    expect(text(0, 4)).toBe('RIFF')
    expect(view.getUint32(4, true)).toBe(36 + 3200)
    expect(text(8, 4)).toBe('WAVE')
    expect(view.getUint16(20, true)).toBe(1) // PCM
    expect(view.getUint16(22, true)).toBe(1) // mono
    expect(view.getUint32(24, true)).toBe(16000)
    expect(view.getUint32(28, true)).toBe(32000)
    expect(view.getUint16(34, true)).toBe(16)
    expect(text(36, 4)).toBe('data')
    expect(view.getUint32(40, true)).toBe(3200)
  })
})
