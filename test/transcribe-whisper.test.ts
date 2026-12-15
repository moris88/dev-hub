import { describe, expect, it } from 'vitest'
import { runWhisper, whisperArgs } from '../src/main/services/transcribe/whisper'
import { parseWhisperJson } from '../src/shared/transcribe'

/** Output reale di whisper-cli b5907 (modello base, 16 kHz mono), senza i campi di sistema. */
const REAL_OUTPUT = {
  result: { language: 'it' },
  transcription: [
    {
      timestamps: { from: '00:00:00,000', to: '00:00:02,000' },
      offsets: { from: 0, to: 2000 },
      text: ' buongiorno a tutti.',
    },
    {
      timestamps: { from: '00:00:02,000', to: '00:00:06,000' },
      offsets: { from: 2000, to: 6000 },
      text: " Iniziamo la riunione con il primo punto all'ordine del giorno.",
    },
  ],
}

/** Test end-to-end: gira solo con le variabili WHISPER_BIN, WHISPER_MODEL e WHISPER_WAV. */
const WHISPER_BIN = process.env.WHISPER_BIN
const WHISPER_MODEL = process.env.WHISPER_MODEL
const WHISPER_WAV = process.env.WHISPER_WAV

describe('output reale di whisper-cli', () => {
  it('il parser legge la struttura prodotta dal motore', () => {
    const segments = parseWhisperJson(REAL_OUTPUT)
    expect(segments).toHaveLength(2)
    expect(segments[1]).toEqual({
      startMs: 2000,
      endMs: 6000,
      text: "Iniziamo la riunione con il primo punto all'ordine del giorno.",
    })
  })
})

describe.skipIf(!WHISPER_BIN || !WHISPER_MODEL || !WHISPER_WAV)('runWhisper con il motore reale', () => {
  it('trascrive il WAV di prova in segmenti', async () => {
    const wav = WHISPER_WAV as string
    const segments = await runWhisper({
      binPath: WHISPER_BIN as string,
      modelPath: WHISPER_MODEL as string,
      wavPath: wav,
      outBase: `${wav}.out`,
      language: 'it',
      threads: 4,
    })
    expect(segments.length).toBeGreaterThan(0)
    expect(
      segments
        .map((s) => s.text)
        .join(' ')
        .toLowerCase(),
    ).toContain('riunione')
  })
})

const base = {
  modelPath: 'm.bin',
  wavPath: 'a.wav',
  outBase: 'out',
  language: 'it',
  threads: 4,
}

describe('whisperArgs', () => {
  it('costruisce gli argomenti con output JSON e senza stampa a schermo', () => {
    expect(whisperArgs(base)).toEqual([
      '-m',
      'm.bin',
      '-f',
      'a.wav',
      '-l',
      'it',
      '-t',
      '4',
      '-oj',
      '-of',
      'out',
      '-np',
    ])
  })

  it('accetta auto e rifiuta lingue non valide', () => {
    expect(whisperArgs({ ...base, language: 'auto' })).toContain('auto')
    expect(() => whisperArgs({ ...base, language: 'it; rm -rf' })).toThrow('Lingua')
    expect(() => whisperArgs({ ...base, language: 'ITA' })).toThrow('Lingua')
  })

  it('rifiuta un numero di thread fuori intervallo', () => {
    expect(() => whisperArgs({ ...base, threads: 0 })).toThrow('thread')
    expect(() => whisperArgs({ ...base, threads: 1.5 })).toThrow('thread')
    expect(() => whisperArgs({ ...base, threads: 65 })).toThrow('thread')
  })
})

describe('runWhisper', () => {
  it('rifiuta subito se l’annullamento è già richiesto', async () => {
    const controller = new AbortController()
    controller.abort()
    await expect(
      runWhisper({
        ...base,
        binPath: 'inesistente.exe',
        outBase: 'x',
        signal: controller.signal,
      }),
    ).rejects.toThrow('annullata')
  })

  it('un motore che non si avvia dà un messaggio chiaro', async () => {
    await expect(
      runWhisper({
        ...base,
        binPath: 'percorso-che-non-esiste/whisper-cli.exe',
        outBase: 'x',
      }),
    ).rejects.toThrow('Impossibile avviare')
  })
})
