import { type AiEngine, parseAiEngine } from '@shared/ai-engine'
import { useEffect, useState } from 'react'

/** Il motore vale per questo computer, come l'installazione di Claude Code. */
const KEY = 'devhub.git.aiEngine'

const read = (): AiEngine => {
  try {
    return parseAiEngine(localStorage.getItem(KEY))
  } catch {
    return 'api'
  }
}

/** API o Claude Code per tutte le funzioni AI di Git: ricordato qui, comunicato al main a ogni cambio. */
export function useGitAiEngine(): [AiEngine, (engine: AiEngine) => void] {
  const [engine, setEngine] = useState<AiEngine>(read)
  useEffect(() => {
    void window.desktop.git.setAiEngine(engine)
    try {
      localStorage.setItem(KEY, engine)
    } catch {
      // senza localStorage la scelta vale solo per questa sessione
    }
  }, [engine])
  return [engine, setEngine]
}
