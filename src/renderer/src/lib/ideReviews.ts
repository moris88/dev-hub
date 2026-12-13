import type { IdeReview } from '@shared/ide-review'

/** Revisione salvata di un file: resta su questo computer per riaprirla in ogni momento. */
export type SavedReview = {
  id: string
  root: string
  path: string
  savedAt: string
  review: IdeReview
}

const KEY = 'devhub.ide.reviews'
/** Oltre questo numero si eliminano le revisioni più vecchie. */
export const MAX_SAVED_REVIEWS = 30

const isSaved = (v: unknown): v is SavedReview => {
  if (!v || typeof v !== 'object') return false
  const r = v as Record<string, unknown>
  const review = r.review
  return (
    typeof r.id === 'string' &&
    typeof r.root === 'string' &&
    typeof r.path === 'string' &&
    typeof r.savedAt === 'string' &&
    !!review &&
    typeof review === 'object' &&
    Array.isArray((review as Record<string, unknown>).findings)
  )
}

export function readSavedReviews(): SavedReview[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(raw) ? raw.filter(isSaved) : []
  } catch {
    return []
  }
}

const writeAll = (list: SavedReview[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    // senza spazio nel browser la revisione non si salva: lo dice chi la salva
  }
}

/** Salva in testa la revisione; restituisce l'elenco aggiornato. */
export function saveReview(root: string, path: string, review: IdeReview): SavedReview[] {
  const item: SavedReview = {
    id: crypto.randomUUID(),
    root,
    path,
    savedAt: new Date().toISOString(),
    review,
  }
  const next = [item, ...readSavedReviews()].slice(0, MAX_SAVED_REVIEWS)
  writeAll(next)
  return next
}

export function deleteSavedReview(id: string): SavedReview[] {
  const next = readSavedReviews().filter((r) => r.id !== id)
  writeAll(next)
  return next
}
