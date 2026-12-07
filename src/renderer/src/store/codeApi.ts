import type { ApiRequest, Prompt, Snippet } from '@shared/types'
import { type PrimitiveAtom, useAtom } from 'jotai'
import { useCallback } from 'react'
import { promptsAtom, requestsAtom, snippetsAtom } from './atoms'

interface Api<T> {
  save(item: T): Promise<T>
  remove(id: string): Promise<void>
}

/** Elementi salvati subito su disco (un file ciascuno), con cestino: come note, documenti ed email. */
function useStoredItems<T extends { id: string; deletedAt: string | null }>(
  atom: PrimitiveAtom<T[]>,
  api: () => Api<T>,
) {
  const [items, setItems] = useAtom(atom)

  const save = useCallback(
    async (item: T): Promise<T> => {
      const saved = await api().save(item)
      setItems((all) =>
        all.some((x) => x.id === saved.id)
          ? all.map((x) => (x.id === saved.id ? saved : x))
          : [saved, ...all],
      )
      return saved
    },
    [setItems, api],
  )
  const trash = useCallback((item: T) => save({ ...item, deletedAt: new Date().toISOString() }), [save])
  const restore = useCallback((item: T) => save({ ...item, deletedAt: null }), [save])
  /** Eliminazione definitiva: da usare solo dal cestino. */
  const remove = useCallback(
    async (id: string) => {
      await api().remove(id)
      setItems((all) => all.filter((x) => x.id !== id))
    },
    [setItems, api],
  )
  return {
    items: items.filter((x) => !x.deletedAt),
    trashed: items.filter((x) => x.deletedAt),
    save,
    trash,
    restore,
    remove,
  }
}

const snippetsApi = () => window.desktop.snippets
const promptsApi = () => window.desktop.prompts
const requestsApi = () => window.desktop.requests

export function usePrompts() {
  const { items, ...rest } = useStoredItems<Prompt>(promptsAtom, promptsApi)
  return { prompts: items, ...rest }
}

export function useSnippets() {
  const { items, ...rest } = useStoredItems<Snippet>(snippetsAtom, snippetsApi)
  return { snippets: items, ...rest }
}

export function useRequests() {
  const { items, ...rest } = useStoredItems<ApiRequest>(requestsAtom, requestsApi)
  return { requests: items, ...rest }
}
