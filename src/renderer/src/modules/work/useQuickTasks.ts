import { newId, nowIso } from '@shared/factories'
import { cleanQuickInput, sortQuickTasks } from '@shared/quick-tasks'
import { useAtom } from 'jotai'
import { useCallback } from 'react'
import { quickTasksAtom } from '../../store/atoms'

/** Task al volo: solo in memoria (nessun file), elenco ordinato, aggiunta ed eliminazione. Fuori dal calendario e dal Planner. */
export function useQuickTasks() {
  const [items, setItems] = useAtom(quickTasksAtom)

  const add = useCallback(
    (title: string, description: string): boolean => {
      const clean = cleanQuickInput(title, description)
      if (!clean) return false
      const now = nowIso()
      setItems((all) => [{ id: newId(), ...clean, createdAt: now, updatedAt: now }, ...all])
      return true
    },
    [setItems],
  )

  const remove = useCallback((id: string) => setItems((all) => all.filter((q) => q.id !== id)), [setItems])

  const removeAll = useCallback(() => setItems([]), [setItems])

  return { items: sortQuickTasks(items), add, remove, removeAll }
}
