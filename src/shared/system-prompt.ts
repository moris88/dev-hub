/** Lunghezza massima del system prompt personalizzato (caratteri). */
export const MAX_SYSTEM_PROMPT = 10_000

/** Normalizza il testo salvato: stringa, senza spazi ai bordi, entro il limite. */
export function normalizeSystemPrompt(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, MAX_SYSTEM_PROMPT) : ''
}

export interface SystemBlock {
  type: 'text'
  text: string
  cache_control?: { type: 'ephemeral' }
}

/**
 * Antepone le istruzioni dell'utente al system prompt specifico della funzione.
 * Senza istruzioni utente restituisce il system originale invariato.
 */
export function mergeSystem(
  user: string,
  base: string | SystemBlock[] | undefined,
): string | SystemBlock[] | undefined {
  if (!user) return base
  const blocks: SystemBlock[] = [{ type: 'text', text: user }]
  if (typeof base === 'string') {
    if (base) blocks.push({ type: 'text', text: base })
  } else if (base) {
    blocks.push(...base)
  }
  return blocks
}
