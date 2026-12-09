import { randomUUID } from 'node:crypto'
import { addVisit, type HistoryEntry, setVisitTitle } from '@shared/browser-history'
import { getStorage } from './app-config'

/**
 * Cronologia del browser interno (`browser-history.json` nella cartella dati).
 * Le scritture passano da una coda: visite e titoli arrivano a raffica e non devono sovrapporsi.
 */
let queue: Promise<unknown> = Promise.resolve()

function update(change: (items: HistoryEntry[]) => HistoryEntry[]): Promise<HistoryEntry[]> {
  const next = queue.then(async () => {
    const storage = getStorage()
    const items = change(await storage.readBrowserHistory())
    await storage.writeBrowserHistory(items)
    return items
  })
  // Un errore di disco non deve bloccare le visite successive (né l'app).
  queue = next.catch(() => undefined)
  return next
}

export const recordVisit = (url: string, title: string): void =>
  void update((items) => addVisit(items, { url, title }, randomUUID())).catch(() => undefined)

export const recordTitle = (url: string, title: string): void =>
  void update((items) => setVisitTitle(items, url, title)).catch(() => undefined)

export const listHistory = (): Promise<HistoryEntry[]> => queue.then(() => getStorage().readBrowserHistory())

export const removeHistory = (id: string): Promise<HistoryEntry[]> =>
  update((items) => items.filter((e) => e.id !== id))

export const clearHistory = (): Promise<HistoryEntry[]> => update(() => [])
