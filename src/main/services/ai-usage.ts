import { addUsage, normalizeUsage, pruneUsage, tokensFromUsage, type UsageData } from '@shared/ai-usage'

// app-config (e quindi electron) si carica solo quando serve: chi importa questo modulo senza registrare nulla,
// come i test dei servizi con l'AI simulata, non deve richiedere Electron.
const storage = async () => (await import('./app-config')).getStorage()

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Le registrazioni arrivano anche in parallelo: una alla volta, così nessuna sovrascrive l'altra.
let queue: Promise<unknown> = Promise.resolve()

/**
 * Registra i token di una risposta dell'API (`message.usage`). Mai bloccante: un errore qui non deve far fallire
 * la richiesta AI già riuscita, e se la risposta non riporta i token non si scrive nulla.
 */
export function recordUsage(feature: string, model: string, usage: unknown): void {
  const tokens = tokensFromUsage(usage)
  if (!tokens) return
  queue = queue
    .then(async () => {
      const store = await storage()
      const data = await store.readUsage()
      const day = today()
      await store.writeUsage(pruneUsage(addUsage(data, { day, model, feature, tokens }), day))
    })
    .catch(() => undefined)
}

export async function readUsage(): Promise<UsageData> {
  await queue
  return normalizeUsage(await (await storage()).readUsage())
}

export async function resetUsage(): Promise<void> {
  await queue
  await (await storage()).writeUsage(normalizeUsage(null))
}
