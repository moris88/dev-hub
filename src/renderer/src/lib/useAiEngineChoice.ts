import type { AiEngine } from '@shared/ai-engine'
import { useEffect, useState } from 'react'
import { readEngine, storeEngine } from './aiEngineDefault'

/**
 * API o Claude Code per una funzione AI, ricordato su questo computer con la chiave indicata.
 * Finché nella sezione non si sceglie, vale il motore predefinito delle Impostazioni.
 */
export function useAiEngineChoice(key: string): [AiEngine, (engine: AiEngine) => void] {
  const [engine, setEngine] = useState<AiEngine>(() => readEngine(key))
  // Scelta cambiata da un'altra finestra (es. cattura rapida): si allinea.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) setEngine(readEngine(key))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [key])
  const change = (next: AiEngine) => {
    setEngine(next)
    storeEngine(key, next)
  }
  return [engine, change]
}
