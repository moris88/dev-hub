// Task al volo: solo titolo e descrizione, da completare in un secondo momento. Logica pura.

import type { QuickTask, Task } from './types'

export const QUICK_TITLE_MAX = 200
export const QUICK_DESCRIPTION_MAX = 2000

/** Titolo obbligatorio (ripulito); la descrizione è facoltativa. `null` se il titolo è vuoto. */
export function cleanQuickInput(
  title: string,
  description: string,
): { title: string; description: string } | null {
  const cleanTitle = title.trim().slice(0, QUICK_TITLE_MAX)
  if (!cleanTitle) return null
  return { title: cleanTitle, description: description.trim().slice(0, QUICK_DESCRIPTION_MAX) }
}

/** Task completo da rifinire nel form: titolo e descrizione arrivano dal task al volo, il resto dal `base`. */
export function quickTaskToTask(quick: QuickTask, base: Task): Task {
  return { ...base, title: quick.title, description: quick.description }
}

/** Più recenti in alto. */
export function sortQuickTasks(list: QuickTask[]): QuickTask[] {
  return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}
