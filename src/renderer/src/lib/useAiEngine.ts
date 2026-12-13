import type { AiEngine } from '@shared/ai-engine'
import { useEffect, useState } from 'react'

/**
 * Motore AI unico (Impostazioni → Intelligenza artificiale): API Anthropic o Claude Code.
 * Lo legge dal main e si aggiorna quando cambia da un'altra finestra.
 */
export function useAiEngine(): AiEngine {
  const [engine, setEngine] = useState<AiEngine>('api')
  useEffect(() => {
    const load = () => {
      window.desktop.ai
        .engine()
        .then(setEngine)
        .catch(() => undefined)
    }
    load()
    return window.desktop.onAiEngineChanged(load)
  }, [])
  return engine
}
