import { type AiEngine, parseAiEngine } from '@shared/ai-engine'

/** Motore AI predefinito (Impostazioni → Intelligenza artificiale), per questo computer. */
export const DEFAULT_ENGINE_KEY = 'devhub.ai.defaultEngine'

export function readDefaultEngine(): AiEngine {
  try {
    return parseAiEngine(localStorage.getItem(DEFAULT_ENGINE_KEY))
  } catch {
    return 'api'
  }
}

/** Scelta di una sezione, oppure il predefinito finché la sezione non ne ha una sua. */
export function readEngine(key: string): AiEngine {
  try {
    const own = localStorage.getItem(key)
    return own === null ? readDefaultEngine() : parseAiEngine(own)
  } catch {
    return 'api'
  }
}

export function storeEngine(key: string, engine: AiEngine): void {
  try {
    localStorage.setItem(key, engine)
  } catch {
    // senza localStorage la scelta vale solo per questa sessione
  }
}
