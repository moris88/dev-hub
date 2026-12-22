import type { PlanningSession } from '@shared/planning/types'
import { ArrowRight, RefreshCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { btnPrimary, btnSecondary } from '../../components/ui'
import { MarkdownView } from './MarkdownView'
import { WaitGame } from './WaitGame'

/**
 * Passo Contesto: l'app legge il progetto e scrive CONTEXT.md da sola, appena il passo si apre.
 * Nessuna animazione: mostra solo lo stato del lavoro.
 */
export function ContextStep({
  session,
  busy,
  onWrite,
  onContinue,
}: {
  session: PlanningSession
  busy: boolean
  /** Scrive CONTEXT.md; false se non è riuscito (l'errore è già mostrato a parte). */
  onWrite: () => Promise<boolean>
  onContinue: () => void
}) {
  // la prima scrittura parte da sola; in caso di errore si riprova solo con il pulsante
  const asked = useRef(false)
  const [failed, setFailed] = useState(false)
  const retry = () => {
    setFailed(false)
    void onWrite().then((ok) => setFailed(!ok))
  }

  useEffect(() => {
    if (session.contextAt || asked.current || busy) return
    asked.current = true
    setFailed(false)
    void onWrite().then((ok) => setFailed(!ok))
  }, [session.contextAt, busy, onWrite])

  if (session.contextAt) {
    return (
      <div className="space-y-5">
        <section aria-label="Contesto del progetto" className="space-y-3">
          <p className="text-slate-200 text-sm">
            Il contesto del progetto è pronto: CONTEXT.md descrive architettura, comandi e regole. Le fasi
            successive dell’AI lo useranno.
          </p>
          <details className="border border-slate-800 bg-panel p-4">
            <summary className="cursor-pointer text-slate-300 text-sm">Mostra CONTEXT.md</summary>
            <div className="mt-3 max-h-[60vh] overflow-y-auto">
              <MarkdownView text={session.contextDoc} />
            </div>
          </details>
        </section>
        <div>
          <button type="button" className={btnPrimary} disabled={busy} onClick={onContinue}>
            Continua con i requisiti <ArrowRight size={14} />
          </button>
        </div>
      </div>
    )
  }

  if (failed) {
    return (
      <div className="space-y-3">
        <p role="alert" className="text-amber-300 text-sm">
          Non sono riuscito a preparare il contesto del progetto.
        </p>
        <button type="button" className={btnSecondary} disabled={busy} onClick={retry}>
          <RefreshCw size={14} /> Riprova
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <p role="status" className="text-slate-400 text-sm">
        Leggo il progetto e preparo CONTEXT.md. Può richiedere qualche istante.
      </p>
      <WaitGame />
    </div>
  )
}
