/**
 * Log dei passaggi AI nel terminale del processo principale (si vede con `pnpm dev`).
 * Scrive solo metadati: stato, conteggi, token, tempi ed errori. Mai testo di prompt, diff, chiavi o risposte.
 */
export function aiLog(scope: string, message: string): void {
  console.info(`[ai ${scope}] ${message}`)
}
