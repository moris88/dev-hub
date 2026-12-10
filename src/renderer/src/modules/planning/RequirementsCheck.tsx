import type { RequirementsCheck as Check, CheckSeverity } from '@shared/planning/requirements-check'
import { ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { Badge, btnSecondary, useToast } from '../../components/ui'
import { cleanError } from '../git/HistoryTab'

const TONE: Record<CheckSeverity, string> = {
  alta: 'bg-red-400',
  media: 'bg-amber-400',
  bassa: 'bg-slate-400',
}

/** Nel passo dei requisiti: l'AI legge solo i requisiti e dice se sono chiari o cosa manca. Solo da leggere. */
export function RequirementsCheck({
  folder,
  id,
  disabled,
  before,
}: {
  folder: string
  id: string
  disabled: boolean
  /** Salva i requisiti scritti, così l'AI legge l'ultima versione. */
  before: () => Promise<unknown>
}) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Check | null>(null)

  const run = async () => {
    setBusy(true)
    try {
      await before()
      setResult(await window.desktop.planning.checkRequirements(folder, id))
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Controllo dei requisiti" className="space-y-2">
      <button type="button" className={btnSecondary} disabled={disabled || busy} onClick={() => void run()}>
        <ShieldCheck size={14} /> {busy ? 'Controllo i requisiti…' : 'Controlla con AI'}
      </button>
      {result && (
        <div className="space-y-2 border border-slate-800 p-3 text-sm">
          <p className={result.clear ? 'text-emerald-300' : 'text-amber-300'}>
            {result.clear
              ? 'I requisiti sono chiari.'
              : 'Nei requisiti manca qualcosa o qualcosa non è chiaro.'}{' '}
            <span className="text-slate-300">{result.summary}</span>
          </p>
          {result.issues.length > 0 && (
            <ul className="space-y-2">
              {result.issues.map((i) => (
                <li key={`${i.severity}-${i.problem}`} className="space-y-0.5">
                  <p className="flex items-start gap-2 text-slate-200">
                    <Badge>
                      <span aria-hidden="true" className={`size-1.5 rounded-full ${TONE[i.severity]}`} />
                      {i.severity}
                    </Badge>
                    {i.problem}
                  </p>
                  {i.suggestion && <p className="pl-2 text-slate-400 text-xs">→ {i.suggestion}</p>}
                </li>
              ))}
            </ul>
          )}
          <p className="text-slate-500 text-xs">
            Solo da leggere: se serve, correggi i requisiti qui sopra e ricontrolla.
          </p>
        </div>
      )}
    </section>
  )
}
