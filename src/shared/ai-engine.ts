/** Chi esegue le funzioni AI della sezione Git: l'API Anthropic o Claude Code installato. */
export type AiEngine = 'api' | 'claude-code'

export const parseAiEngine = (value: unknown): AiEngine => (value === 'claude-code' ? 'claude-code' : 'api')

/** Testo del prompt per Claude Code (riceve solo testo su stdin); altri blocchi = errore. */
export function promptText(prompt: string | readonly { type: string; text?: string }[]): string {
  if (typeof prompt === 'string') return prompt
  return prompt
    .map((b) => {
      if (b.type !== 'text' || typeof b.text !== 'string')
        throw new Error(
          'Questa richiesta contiene file o immagini: con Claude Code non si può inviare, usa l’API.',
        )
      return b.text
    })
    .join('\n\n')
}
