import { addUsage, normalizeUsage, pruneUsage, tokensFromUsage, type UsageData } from '@shared/ai-usage'

interface UsageStore {
  readUsage(): Promise<UsageData>
  writeUsage(data: UsageData): Promise<void>
}

// Il main collega qui la cartella dati all'avvio. Il modulo non importa `app-config` (e quindi Electron): i test
// dei servizi con l'AI simulata lo caricano senza doverlo simulare, e senza collegamento non registrano nulla.
let provider: (() => UsageStore) | null = null
export const setUsageStore = (fn: () => UsageStore): void => {
  provider = fn
}
const storage = async (): Promise<UsageStore> => {
  if (!provider) throw new Error('Cartella dati non collegata.')
  return provider()
}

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
