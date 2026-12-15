/** Formato dell'audio che va a whisper: PCM 16 bit, mono, 16 kHz. */
export const WAV_SAMPLE_RATE = 16000
export const WAV_HEADER_BYTES = 44
/** Byte di PCM per millisecondo di audio (16 kHz × 2 byte). */
export const PCM_BYTES_PER_MS = (WAV_SAMPLE_RATE * 2) / 1000

/** Campioni float (-1..1) in PCM 16 bit, con saturazione: un picco non deve tornare indietro di segno. */
export function floatToPcm16(samples: Float32Array): Int16Array {
  const out = new Int16Array(samples.length)
  for (let i = 0; i < samples.length; i++) {
    const value = Math.max(-1, Math.min(1, samples[i] ?? 0))
    out[i] = value < 0 ? Math.round(value * 0x8000) : Math.round(value * 0x7fff)
  }
  return out
}

/** Intestazione WAV (RIFF) per PCM 16 bit mono a 16 kHz, per `dataBytes` byte di audio. */
export function wavHeader(dataBytes: number): Uint8Array {
  const bytes = new Uint8Array(WAV_HEADER_BYTES)
  const view = new DataView(bytes.buffer)
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i))
  }
  text(0, 'RIFF')
  view.setUint32(4, 36 + dataBytes, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  view.setUint32(16, 16, true) // lunghezza del blocco fmt
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // mono
  view.setUint32(24, WAV_SAMPLE_RATE, true)
  view.setUint32(28, WAV_SAMPLE_RATE * 2, true) // byte al secondo
  view.setUint16(32, 2, true) // allineamento del blocco
  view.setUint16(34, 16, true) // bit per campione
  text(36, 'data')
  view.setUint32(40, dataBytes, true)
  return bytes
}
