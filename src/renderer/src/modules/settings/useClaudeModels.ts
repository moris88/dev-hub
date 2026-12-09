import { CLAUDE_MODELS, type ClaudeModel } from '@shared/models'
import { useCallback, useEffect, useState } from 'react'

/**
 * Modelli da proporre: quelli dell'API Anthropic per la chiave salvata; senza chiave, offline o in caso
 * di errore si usa l'elenco interno (`CLAUDE_MODELS`) e `error` dice perché.
 */
export function useClaudeModels(hasKey: boolean, current: string) {
  const fallback = useCallback(
    () =>
      CLAUDE_MODELS.some((m) => m.id === current) || !current
        ? CLAUDE_MODELS
        : [...CLAUDE_MODELS, { id: current, label: current }],
    [current],
  )
  const [models, setModels] = useState<ClaudeModel[]>(fallback)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const reload = useCallback(async () => {
    if (!hasKey) {
      setModels(fallback())
      setError('')
      return
    }
    setLoading(true)
    try {
      const list = await window.desktop.ai.models()
      setModels(list.length ? list : fallback())
      setError('')
    } catch (e) {
      setModels(fallback())
      setError(
        (e instanceof Error ? e.message : String(e)).replace(
          /^Error invoking remote method '[^']+': (Error: )?/,
          '',
        ),
      )
    } finally {
      setLoading(false)
    }
  }, [hasKey, fallback])

  useEffect(() => {
    void reload()
  }, [reload])

  return { models, error, loading, reload, fromApi: hasKey && !error }
}
