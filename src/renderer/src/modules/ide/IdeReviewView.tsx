import {
  type IdeReview,
  REVIEW_CATEGORIES,
  type ReviewCategory,
  type ReviewSeverity,
} from '@shared/ide-review'
import { listBox } from '../../components/ui'

/** Tono del badge di gravità: testo colorato, senza sfondi pieni. */
const SEVERITY_TONE: Record<ReviewSeverity, string> = {
  alta: 'text-red-300',
  media: 'text-amber-300',
  bassa: 'text-sky-300',
}

/** Risultato di una revisione, raggruppato per categoria; in sola lettura. */
export function IdeReviewView({ review }: { review: IdeReview }) {
  if (!review.findings.length) {
    return (
      <div className="space-y-2">
        {review.summary && <p className="whitespace-pre-wrap text-slate-300 text-sm">{review.summary}</p>}
        <p className="text-slate-400 text-sm">Nessun problema trovato.</p>
      </div>
    )
  }
  const categories = Object.keys(REVIEW_CATEGORIES) as ReviewCategory[]
  return (
    <div className="space-y-4">
      {review.summary && <p className="whitespace-pre-wrap text-slate-300 text-sm">{review.summary}</p>}
      {categories.map((cat) => {
        const items = review.findings.filter((f) => f.category === cat)
        if (!items.length) return null
        return (
          <section key={cat} aria-label={REVIEW_CATEGORIES[cat]} className="space-y-2">
            <h3 className="font-medium text-slate-200 text-sm">
              {REVIEW_CATEGORIES[cat]} <span className="text-slate-500">({items.length})</span>
            </h3>
            <ul className={listBox}>
              {items.map((f, i) => (
                <li key={i} className="space-y-1 border-slate-800 border-b px-3 py-2 text-sm last:border-b-0">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className={`font-medium text-xs uppercase ${SEVERITY_TONE[f.severity]}`}>
                      {f.severity}
                    </span>
                    {f.line !== undefined && (
                      <span className="font-mono text-slate-500 text-xs">riga {f.line}</span>
                    )}
                    <span className="font-medium text-slate-100">{f.title}</span>
                  </p>
                  {f.description && <p className="text-slate-300">{f.description}</p>}
                  {f.suggestion && (
                    <p className="text-slate-400">
                      <span className="text-slate-500">Suggerimento: </span>
                      {f.suggestion}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
