import { describe, expect, it } from 'vitest'
import {
  cleanText,
  DEFAULT_WHISPER_MODEL,
  formatClock,
  MAX_RECORDING_MS,
  MIN_RECORDING_MS,
  parseWhisperJson,
  parseWhisperModel,
  recordingDurationError,
  recordingUnavailableReason,
  segmentsToText,
} from '../src/shared/transcribe'

describe('parseWhisperModel', () => {
  it('accetta solo i modelli noti', () => {
    expect(parseWhisperModel('base')).toBe('base')
    expect(parseWhisperModel('small')).toBe('small')
    expect(parseWhisperModel('large')).toBeNull()
    expect(parseWhisperModel(undefined)).toBeNull()
  })

  it('il modello predefinito è valido', () => {
    expect(parseWhisperModel(DEFAULT_WHISPER_MODEL)).toBe(DEFAULT_WHISPER_MODEL)
  })
})

describe('recordingUnavailableReason', () => {
  it('su Windows la registrazione è disponibile', () => {
    expect(recordingUnavailableReason('win32')).toBeNull()
  })

  it('altrove dà un messaggio chiaro, non un errore grezzo', () => {
    expect(recordingUnavailableReason('linux')).toBe('La registrazione è disponibile solo su Windows.')
    expect(recordingUnavailableReason('darwin')).not.toBeNull()
  })
})

describe('recordingDurationError', () => {
  it('rifiuta registrazioni troppo brevi, troppo lunghe o non valide', () => {
    expect(recordingDurationError(MIN_RECORDING_MS - 1)).not.toBeNull()
    expect(recordingDurationError(MAX_RECORDING_MS + 1)).not.toBeNull()
    expect(recordingDurationError(Number.NaN)).not.toBeNull()
  })

  it('accetta i limiti inclusi', () => {
    expect(recordingDurationError(MIN_RECORDING_MS)).toBeNull()
    expect(recordingDurationError(MAX_RECORDING_MS)).toBeNull()
  })
})

describe('formatClock', () => {
  it('formatta hh:mm:ss e tronca i millisecondi', () => {
    expect(formatClock(0)).toBe('00:00:00')
    expect(formatClock(65_999)).toBe('00:01:05')
    expect(formatClock(3_723_000)).toBe('01:02:03')
  })

  it('valori negativi o non finiti diventano zero', () => {
    expect(formatClock(-5000)).toBe('00:00:00')
    expect(formatClock(Number.NaN)).toBe('00:00:00')
  })
})

describe('cleanText', () => {
  it('toglie i marcatori di silenzio e normalizza gli spazi', () => {
    expect(cleanText('  [BLANK_AUDIO]  ')).toBe('')
    expect(cleanText('ciao   [silence]  mondo')).toBe('ciao mondo')
  })
})

describe('parseWhisperJson', () => {
  it('legge offset in millisecondi e scarta i pezzi vuoti o malformati', () => {
    const raw = {
      transcription: [
        { offsets: { from: 0, to: 2000 }, text: ' Buongiorno a tutti.' },
        { offsets: { from: 2000, to: 3000 }, text: '[BLANK_AUDIO]' },
        { offsets: { from: 3000, to: 4500 }, text: 'Iniziamo.' },
        { offsets: { from: 'x', to: 1 }, text: 'rotto' },
        { text: 'senza offset' },
        null,
      ],
    }
    expect(parseWhisperJson(raw)).toEqual([
      { startMs: 0, endMs: 2000, text: 'Buongiorno a tutti.' },
      { startMs: 3000, endMs: 4500, text: 'Iniziamo.' },
    ])
  })

  it('output senza la lista restituisce un elenco vuoto', () => {
    expect(parseWhisperJson(null)).toEqual([])
    expect(parseWhisperJson({ result: 'altro' })).toEqual([])
    expect(parseWhisperJson({ transcription: 'non una lista' })).toEqual([])
  })
})

describe('segmentsToText', () => {
  it('ordina per orario e scrive una riga per segmento', () => {
    const text = segmentsToText([
      { startMs: 65_000, endMs: 66_000, text: 'Secondo.' },
      { startMs: 0, endMs: 2000, text: 'Primo.' },
    ])
    expect(text).toBe('[00:00:00] Primo.\n[00:01:05] Secondo.')
  })

  it('senza segmenti il testo è vuoto', () => {
    expect(segmentsToText([])).toBe('')
  })
})
