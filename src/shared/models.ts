/** Modelli Claude proposti nelle impostazioni (si può comunque scrivere un ID a mano). */
export const CLAUDE_MODELS: { id: string; label: string }[] = [
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (consigliato)' },
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (veloce)' },
  { id: 'claude-fable-5-2', label: 'Claude Fable 5.2' },
]
export const DEFAULT_MODEL = 'claude-sonnet-5-5'
