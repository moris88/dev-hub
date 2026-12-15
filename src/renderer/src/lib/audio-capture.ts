import { floatToPcm16, WAV_SAMPLE_RATE } from '@shared/wav'

export interface AudioCapture {
  /** Ferma microfono e audio di sistema. La registrazione nel main va chiusa a parte. */
  stop(): void
  /** Avvisi per l'utente, per esempio audio di sistema non disponibile. */
  warnings: string[]
}

/** Campioni per blocco: a 16 kHz circa 256 ms per blocco. */
const BLOCK_SAMPLES = 4096
/** Ogni sorgente pesa la metà, così due voci piene non saturano la somma. */
const SOURCE_GAIN = 0.5

/**
 * Avvia il microfono e, se il sistema lo concede, l'audio di sistema (loopback su Windows).
 * Mixa tutto a mono 16 kHz e passa i blocchi PCM 16 bit a `onChunk`.
 * Il microfono è obbligatorio; l'audio di sistema è facoltativo e segnala la sua assenza.
 */
export async function startAudioCapture(
  onChunk: (pcm: Uint8Array) => void,
  microphoneId = '',
): Promise<AudioCapture> {
  const mic = await navigator.mediaDevices
    .getUserMedia({
      audio: microphoneId ? { deviceId: { exact: microphoneId } } : true,
    })
    .catch((error: unknown) => {
      if (error instanceof DOMException && error.name === 'OverconstrainedError')
        throw new Error(
          'Il microfono scelto non è collegato. Sceglilo di nuovo in Impostazioni → Trascrizione.',
        )
      throw error
    })
  const streams: MediaStream[] = [mic]
  const warnings: string[] = []

  try {
    const display = await navigator.mediaDevices.getDisplayMedia({
      audio: true,
      video: true,
    })
    // Il video non serve: si ferma subito, resta solo l'audio di sistema.
    for (const track of display.getVideoTracks()) track.stop()
    if (display.getAudioTracks().length > 0) streams.push(display)
    else warnings.push('Audio di sistema non disponibile: registrato solo il microfono.')
  } catch {
    warnings.push('Audio di sistema non disponibile: registrato solo il microfono.')
  }

  const context = new AudioContext({ sampleRate: WAV_SAMPLE_RATE })
  void context.resume()
  const mixer = context.createGain()
  const processor = context.createScriptProcessor(BLOCK_SAMPLES, 1, 1)
  // Il processore deve arrivare alla destinazione per girare, ma a volume zero: niente eco del microfono.
  const silence = context.createGain()
  silence.gain.value = 0
  mixer.connect(processor)
  processor.connect(silence)
  silence.connect(context.destination)

  const sources = streams.map((stream) => {
    const input = context.createMediaStreamSource(stream)
    const gain = context.createGain()
    gain.gain.value = SOURCE_GAIN
    input.connect(gain)
    gain.connect(mixer)
    return input
  })

  processor.onaudioprocess = (event) => {
    const block = floatToPcm16(event.inputBuffer.getChannelData(0))
    onChunk(new Uint8Array(block.buffer))
  }

  return {
    warnings,
    stop: () => {
      processor.onaudioprocess = null
      processor.disconnect()
      mixer.disconnect()
      for (const source of sources) source.disconnect()
      for (const stream of streams) for (const track of stream.getTracks()) track.stop()
      void context.close()
    },
  }
}
