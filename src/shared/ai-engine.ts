/**
 * Chi esegue le funzioni AI: l'API Anthropic, Claude Code installato, un server LM Studio
 * oppure «llama» (llama-server gestito dall'app con un modello GGUF).
 */
export type AiEngine = 'api' | 'claude-code' | 'lmstudio' | 'llama'

export const AI_ENGINES: readonly AiEngine[] = ['api', 'claude-code', 'lmstudio', 'llama']

export const parseAiEngine = (value: unknown): AiEngine =>
  value === 'claude-code' || value === 'lmstudio' || value === 'llama' ? value : 'api'

/** Motori locali: parlano con un server sul computer, nessuna chiave né rete verso Anthropic. */
export const isLocalEngine = (engine: AiEngine): boolean => engine === 'lmstudio' || engine === 'llama'

/** Testo del prompt per i motori senza allegati (Claude Code, LM Studio); altri blocchi = errore. */
export function promptText(prompt: string | readonly { type: string; text?: string }[]): string {
  if (typeof prompt === 'string') return prompt
  return prompt
    .map((b) => {
      if (b.type !== 'text' || typeof b.text !== 'string')
        throw new Error(
          'Questa richiesta contiene file o immagini: con il motore scelto non si può inviare, usa l’API.',
        )
      return b.text
    })
    .join('\n\n')
}
