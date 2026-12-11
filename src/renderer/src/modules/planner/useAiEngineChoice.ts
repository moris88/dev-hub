import { type AiEngine, parseAiEngine } from '@shared/ai-engine'
import { useEffect, useState } from 'react'

/** API o Claude Code per una funzione AI del Planner, ricordato su questo computer con la chiave indicata. */
export function useAiEngineChoice(key: string): [AiEngine, (engine: AiEngine) => void] {
  const [engine, setEngine] = useState<AiEngine>(() => {
    try {
      return parseAiEngine(localStorage.getItem(key))
    } catch {
      return 'api'
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, engine)
    } catch {
      // senza localStorage la scelta vale solo per questa sessione
    }
  }, [key, engine])
  return [engine, setEngine]
}
