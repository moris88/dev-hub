// Modifica del blocco obbligatorio ricorrente: le settimane passate già registrate mantengono l'orario di prima.
// Puro: restituisce le settimane nuove, chi chiama le salva.

import type { WeekPlannerData } from '../types'
import { frameEvents } from './scheduleEngine'
import { type FixedBlock, getMonday, type Settings } from './scheduler'

const sameBlock = (a: FixedBlock, b: FixedBlock) =>
  a.day === b.day &&
  a.start === b.start &&
  a.end === b.end &&
  a.title === b.title &&
  a.meetLink === b.meetLink

/**
 * Dalle impostazioni vecchie a quelle nuove, congela nelle settimane passate le occorrenze dei blocchi
 * modificati o tolti: ogni occorrenza passata riceve la sua copia (come una modifica per occorrenza).
 * Le settimane correnti e future seguono il blocco nuovo; i blocchi aggiunti non toccano il passato.
 */
export function keepFixedHistory(
  oldSettings: Settings,
  newSettings: Settings,
  weeks: Record<string, WeekPlannerData>,
  now: Date,
): Record<string, WeekPlannerData> {
  const changed = oldSettings.fixedBlocks.filter((old) => {
    const next = newSettings.fixedBlocks.find((block) => block.id === old.id)
    return !next || !sameBlock(old, next)
  })
  if (changed.length === 0) return weeks
  const currentMonday = getMonday(now)
  const result = { ...weeks }
  for (const [key, data] of Object.entries(weeks)) {
    const monday = new Date(`${key}T00:00`)
    if (Number.isNaN(monday.getTime()) || monday >= currentMonday) continue
    const kept = { ...(data.fixedEdits ?? {}) }
    let added = false
    for (const event of frameEvents(monday, oldSettings, data.declinedFixed, data.fixedEdits)) {
      if (kept[event.id] || !changed.some((block) => event.id.startsWith(`fixed-${block.id}-`))) continue
      kept[event.id] = { title: event.title, start: event.start, end: event.end, meetLink: event.meetLink }
      added = true
    }
    if (added) result[key] = { ...data, fixedEdits: kept }
  }
  return result
}
