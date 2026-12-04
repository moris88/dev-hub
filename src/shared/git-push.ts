/** Segnali di avanzamento del push, sugli eventi di output di Git. */
export const SYNC_OUTPUT_ID = 'sync'
/** Arriva (anche con testo vuoto) se la repo ha un hook `pre-push` di Git, che parte insieme a `git push`. */
export const NATIVE_PRE_PUSH_ID = 'native-pre-push'

export type PushStepState = 'waiting' | 'running' | 'done'

/**
 * Stato di ogni controllo pre-push di Dev Hub, eseguiti in sequenza: l'ultimo avviato è in corso,
 * i precedenti sono finiti; quando parte l'invio sono finiti tutti.
 */
export function pushStepStates(ids: string[], live: Record<string, string>): PushStepState[] {
  const sending = SYNC_OUTPUT_ID in live
  const last = ids.reduce((found, id, i) => (id in live ? i : found), -1)
  return ids.map((_, i) => (sending || i < last ? 'done' : i === last ? 'running' : 'waiting'))
}
