import type { IdeAiEngine } from '@shared/ide-ai'
import { type IdeReview, REVIEW_REQUEST } from '@shared/ide-review'
import { Loader2, Save, ShieldCheck, X } from 'lucide-react'
import { useState } from 'react'
import { btnPrimary, btnSecondary, useToast } from '../../components/ui'
import { saveReview } from '../../lib/ideReviews'
import { IdeReviewView } from './IdeReviewView'

const cleanError = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

/** Revisione del file con AI: scrittura, ottimizzazione, bug e sicurezza. Non modifica nulla. */
export function IdeAiReview({
  root,
  path,
  content,
  engine,
  available,
}: {
  root: string
  path: string
  content: string
  engine: IdeAiEngine
  available: boolean
}) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [review, setReview] = useState<IdeReview | null>(null)
  const [saved, setSaved] = useState(false)

  const run = async () => {
    setBusy(true)
    setError('')
    setReview(null)
    setSaved(false)
    try {
      setReview(
        await window.desktop.ide.review({
          root,
          path,
          content,
          request: REVIEW_REQUEST,
          engine,
        }),
      )
    } catch (e) {
      setError(cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const keep = () => {
    if (!review) return
    saveReview(root, path, review)
    setSaved(true)
    toast('success', 'Revisione salvata: la trovi in «Revisioni salvate».')
  }

  return (
    <div className="space-y-4">
      {!review && (
        <p className="text-slate-500 text-xs">
          Controlla scrittura del codice, ottimizzazione, possibili problemi e bug, vulnerabilità di
          sicurezza. All’AI va il contenuto attuale dell’editor. Nulla viene modificato.
        </p>
      )}
      {busy && (
        <p role="status" className="flex items-center gap-2 text-slate-300 text-sm">
          <Loader2 size={14} className="animate-spin" /> L’AI sta revisionando il file…
        </p>
      )}
      {error && (
        <p role="alert" className="text-red-300 text-sm">
          {error}
        </p>
      )}
      {review && <IdeReviewView review={review} />}
      <div className="flex justify-end gap-2">
        {busy ? (
          <button type="button" className={btnSecondary} onClick={() => void window.desktop.ide.aiCancel()}>
            <X size={14} /> Interrompi
          </button>
        ) : review ? (
          <>
            <button type="button" className={btnSecondary} onClick={() => setReview(null)}>
              <X size={14} /> Chiudi revisione
            </button>
            <button type="button" className={btnPrimary} disabled={saved} onClick={keep}>
              <Save size={14} /> {saved ? 'Revisione salvata' : 'Salva revisione'}
            </button>
          </>
        ) : (
          <button type="button" className={btnPrimary} disabled={!available} onClick={() => void run()}>
            <ShieldCheck size={14} /> Avvia revisione
          </button>
        )}
      </div>
    </div>
  )
}
