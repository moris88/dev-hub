/**
 * Ordine scelto dei brani di una cartella (per computer, in localStorage).
 * Si salva per nome del file: gli id dei brani cambiano a ogni elenco.
 */
const KEY_PREFIX = 'devhub.music.order:'

/** Nomi dei file nell'ordine salvato per la cartella; null se non c'è un ordine scelto. */
export function readSavedOrder(folder: string): string[] | null {
  const raw = localStorage.getItem(KEY_PREFIX + folder)
  if (raw === null) return null
  try {
    const value: unknown = JSON.parse(raw)
    return Array.isArray(value) && value.every((name) => typeof name === 'string') ? value : null
  } catch {
    return null
  }
}

export function writeSavedOrder(folder: string, names: string[]): void {
  localStorage.setItem(KEY_PREFIX + folder, JSON.stringify(names))
}

export function clearSavedOrder(folder: string): void {
  localStorage.removeItem(KEY_PREFIX + folder)
}
