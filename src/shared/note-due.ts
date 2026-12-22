/** Note adesive in scadenza in un dato giorno: funzione pura, testabile. */

/** Solo le campi che servono a contare: scadenza e cestino. */
export interface DuePart {
  /** 'YYYY-MM-DD' oppure null. */
  dueDate: string | null
  /** Nel cestino: non conta. */
  deletedAt: string | null
}

/** Quante note non cestinate scadono nel giorno indicato ('YYYY-MM-DD'). */
export function notesDueOn(notes: readonly DuePart[], day: string): number {
  return notes.filter((n) => !n.deletedAt && n.dueDate === day).length
}
