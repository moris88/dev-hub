/** Modelli Claude proposti nelle impostazioni (si può comunque scrivere un ID a mano). */
export const CLAUDE_MODELS: { id: string; label: string }[] = [
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (consigliato)' },
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (veloce)' },
  { id: 'claude-fable-5-2', label: 'Claude Fable 5.2' },
]
export const DEFAULT_MODEL = 'claude-sonnet-5-5'

export interface ClaudeModel {
  id: string
  label: string
}

/**
 * Elenco dall'API `GET /v1/models` (già dal più recente): nome leggibile, voci senza id scartate.
 * Il modello scelto resta sempre selezionabile, anche se non compare più nell'elenco.
 */
export function modelsFromApi(
  items: { id?: unknown; display_name?: unknown }[],
  current: string,
): ClaudeModel[] {
  const list: ClaudeModel[] = []
  for (const item of items) {
    if (typeof item.id !== 'string' || !item.id || list.some((m) => m.id === item.id)) continue
    const name =
      typeof item.display_name === 'string' && item.display_name.trim() ? item.display_name.trim() : item.id
    list.push({ id: item.id, label: item.id === DEFAULT_MODEL ? `${name} (consigliato)` : name })
  }
  if (current && !list.some((m) => m.id === current))
    list.push({ id: current, label: `${current} (non più elencato)` })
  return list
}
