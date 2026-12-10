import { type AiEngine, parseAiEngine } from '@shared/ai-engine'
import { useEffect, useState } from 'react'
import { chip } from '../../components/ui'

/** Il motore vale per questo computer, come l'installazione di Claude Code. */
const KEY = 'devhub.git.aiEngine'

const read = (): AiEngine => {
  try {
    return parseAiEngine(localStorage.getItem(KEY))
  } catch {
    return 'api'
  }
}

/** API o Claude Code per tutte le funzioni AI della sezione Git; la scelta va al main appena cambia. */
export function AiEngineSwitch() {
  const [engine, setEngine] = useState<AiEngine>(read)
  useEffect(() => {
    void window.desktop.git.setAiEngine(engine)
    try {
      localStorage.setItem(KEY, engine)
    } catch {
      // senza localStorage la scelta vale solo per questa sessione
    }
  }, [engine])
  return (
    <div
      role="radiogroup"
      aria-label="Motore AI di Git"
      className="flex items-center gap-1 text-xs"
      title="Chi esegue le funzioni AI di Git. Claude Code riceve solo lo stesso testo dell'API, senza accesso ai file."
    >
      <span className="text-slate-500">AI:</span>
      {(
        [
          ['api', 'API'],
          ['claude-code', 'Claude Code'],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={engine === id}
          className={chip(engine === id, true)}
          onClick={() => setEngine(id)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
