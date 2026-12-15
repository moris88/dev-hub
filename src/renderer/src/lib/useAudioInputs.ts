import { useCallback, useEffect, useState } from 'react'

export interface AudioInput {
  deviceId: string
  label: string
}

/** Id che il browser riserva ai dispositivi «predefiniti»: sono duplicati di un microfono reale. */
const ALIAS_IDS = new Set(['default', 'communications'])

/**
 * Microfoni collegati. Finché l'app non ha già usato un microfono il browser non ne rivela i nomi:
 * `unlock` chiede il permesso una volta e li sblocca.
 */
export function useAudioInputs() {
  const [inputs, setInputs] = useState<AudioInput[]>([])
  const [named, setNamed] = useState(false)

  const refresh = useCallback(async () => {
    const devices = await navigator.mediaDevices.enumerateDevices()
    const audio = devices.filter((device) => device.kind === 'audioinput' && !ALIAS_IDS.has(device.deviceId))
    setNamed(audio.some((device) => device.label !== ''))
    setInputs(
      audio.map((device, index) => ({
        deviceId: device.deviceId,
        label: device.label || `Microfono ${index + 1}`,
      })),
    )
  }, [])

  useEffect(() => {
    void refresh()
    navigator.mediaDevices.addEventListener('devicechange', refresh)
    return () => navigator.mediaDevices.removeEventListener('devicechange', refresh)
  }, [refresh])

  const unlock = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    for (const track of stream.getTracks()) track.stop()
    await refresh()
  }, [refresh])

  return { inputs, named, unlock }
}
