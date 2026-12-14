// Scadenze rapide del form task: date calcolate da oggi. Puro.

import { addDaysToKey, localDateKey, mondayKeyOf } from './dates'

export const DUE_PRESETS = [
  { id: 'today', label: 'Oggi' },
  { id: 'tomorrow', label: 'Domani' },
  { id: 'in3days', label: 'Fra 3 giorni' },
  { id: 'nextWeek', label: 'Prossima settimana' },
  { id: 'in2weeks', label: 'Fra 2 settimane' },
  { id: 'in1month', label: 'Fra un mese' },
] as const

export type DuePresetId = (typeof DUE_PRESETS)[number]['id']

/** Aggiunge mesi a una data 'YYYY-MM-DD', fermandosi all'ultimo giorno del mese se serve. */
export function addMonthsToKey(key: string, months: number): string {
  const [y = 0, m = 1, d = 1] = key.split('-').map(Number)
  const firstOfTarget = new Date(y, m - 1 + months, 1)
  const lastDay = new Date(firstOfTarget.getFullYear(), firstOfTarget.getMonth() + 1, 0).getDate()
  return localDateKey(new Date(firstOfTarget.getFullYear(), firstOfTarget.getMonth(), Math.min(d, lastDay)))
}

/** Data della scadenza rapida. «Prossima settimana» = lunedì della settimana successiva. */
export function dueDateOfPreset(id: DuePresetId, today: string = localDateKey()): string {
  switch (id) {
    case 'today':
      return today
    case 'tomorrow':
      return addDaysToKey(today, 1)
    case 'in3days':
      return addDaysToKey(today, 3)
    case 'nextWeek':
      return addDaysToKey(mondayKeyOf(today), 7)
    case 'in2weeks':
      return addDaysToKey(today, 14)
    case 'in1month':
      return addMonthsToKey(today, 1)
  }
}
