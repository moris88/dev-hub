/** Segnali di avanzamento di push e commit, sugli eventi di output di Git. */
export const SYNC_OUTPUT_ID = 'sync'
/** Arriva (anche con testo vuoto) se la repo ha un hook `pre-push` di Git, che parte insieme a `git push`. */
export const NATIVE_PRE_PUSH_ID = 'native-pre-push'
/** Output di `git commit`: arriva quando i controlli di Dev Hub sono finiti e parte il commit. */
export const COMMIT_OUTPUT_ID = 'commit'
/** Arriva (anche con testo vuoto) se la repo ha un hook `pre-commit` o `commit-msg` di Git (anche husky). */
export const NATIVE_COMMIT_ID = 'native-commit'

export type PushStepState = 'waiting' | 'running' | 'done'

/**
 * Stato di ogni controllo di Dev Hub (pre-push, pre-commit, commit-msg), eseguiti in sequenza: l'ultimo
 * avviato è in corso, i precedenti sono finiti; quando arriva l'output finale (`finalId`) sono finiti tutti.
 */
export function pushStepStates(
  ids: string[],
  live: Record<string, string>,
  finalId: string = SYNC_OUTPUT_ID,
): PushStepState[] {
  const sending = finalId in live
  const last = ids.reduce((found, id, i) => (id in live ? i : found), -1)
  return ids.map((_, i) => (sending || i < last ? 'done' : i === last ? 'running' : 'waiting'))
}
