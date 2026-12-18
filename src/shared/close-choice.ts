/** Scelte alla X della finestra principale (puro: lo usano renderer e main). */

/** «confirm» = metti in background, «alt» = chiudi l'app, «cancel» = annulla. */
export type CloseAnswer = 'confirm' | 'alt' | 'cancel'

/** Quanto aspetta il processo principale la risposta del renderer, poi ricorre alla finestra nativa. */
export const CLOSE_ANSWER_MS = 4000

/** Valida la risposta arrivata dal renderer: tutto il resto viene scartato. */
export function parseCloseAnswer(raw: unknown): CloseAnswer | null {
  return raw === 'confirm' || raw === 'alt' || raw === 'cancel' ? raw : null
}
