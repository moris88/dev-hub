import type { AiEngine } from '@shared/ai-engine'
import { useEffect, useState } from 'react'
import { readEngine, storeEngine } from '../../lib/aiEngineDefault'

/** Il motore vale per questo computer, come l'installazione di Claude Code. */
const KEY = 'devhub.git.aiEngine'

/** API o Claude Code per tutte le funzioni AI di Git (predefinito delle Impostazioni finché non si sceglie), comunicato al main. */
export function useGitAiEngine(): [AiEngine, (engine: AiEngine) => void] {
  const [engine, setEngine] = useState<AiEngine>(() => readEngine(KEY))
  useEffect(() => {
    void window.desktop.git.setAiEngine(engine)
  }, [engine])
  const change = (next: AiEngine) => {
    setEngine(next)
    storeEngine(KEY, next)
  }
  return [engine, change]
}
