import type { OutdatedPackage, PackagesOutdated } from '@shared/git-outdated'
import type { UpdateAssessment } from '@shared/git-update-ai'
import { ArrowUpCircle, RefreshCw, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Badge, btnSecondary, useToast } from '../../components/ui'
import { cleanError } from './HistoryTab'
import { UpdateAnalysis } from './UpdateAnalysis'

type CheckState =
  | { status: 'idle' }
  | { status: 'busy' }
  | { status: 'error'; message: string }
  | { status: 'done'; result: PackagesOutdated }

function summary(rows: OutdatedPackage[]): string {
  if (rows.length === 0) return 'Tutti i pacchetti sono all’ultima versione.'
  return rows.length === 1
    ? '1 pacchetto ha una versione più recente.'
    : `${rows.length} pacchetti hanno una versione più recente.`
}

interface Props {
  repoId: string
  /** Operazioni sui pacchetti bloccate (un’altra in corso o package.json con modifiche). */
  disabled: boolean
  /** Aggiorna un pacchetto; vero se è andata a buon fine. */
  onUpdate: (p: OutdatedPackage) => Promise<boolean>
}

/** Controllo degli aggiornamenti: chiede al gestore della repo quali pacchetti hanno una versione più recente. */
export function PackageUpdates({ repoId, disabled, onUpdate }: Props) {
  const toast = useToast()
  const [state, setState] = useState<CheckState>({ status: 'idle' })
  const [updating, setUpdating] = useState<string | null>(null)
  const [analyzing, setAnalyzing] = useState<string | null>(null)
  const [analysis, setAnalysis] = useState<{ name: string; result: UpdateAssessment } | null>(null)

  const check = async () => {
    setState({ status: 'busy' })
    setAnalysis(null)
    try {
      const result = await window.desktop.git.packages.outdated(repoId)
      setState({ status: 'done', result })
    } catch (e) {
      setState({ status: 'error', message: cleanError(e) })
    }
  }

  const update = async (p: OutdatedPackage) => {
    setUpdating(p.name)
    try {
      if (await onUpdate(p)) await check()
    } finally {
      setUpdating(null)
    }
  }

  const analyze = async (p: OutdatedPackage) => {
    setAnalyzing(p.name)
    setAnalysis(null)
    try {
      const result = await window.desktop.git.packages.updateAssessment(repoId, p)
      setAnalysis({ name: p.name, result })
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setAnalyzing(null)
    }
  }

  const busy = state.status === 'busy'
  return (
    <section aria-label="Aggiornamenti dei pacchetti" className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <button type="button" className={btnSecondary} disabled={busy} onClick={() => void check()}>
          <RefreshCw size={14} className={busy ? 'animate-spin' : undefined} />
          {busy ? 'Controllo in corso…' : 'Controlla aggiornamenti'}
        </button>
        {state.status === 'done' && (
          <span role="status" className="text-slate-400">
            {summary(state.result.packages)}
          </span>
        )}
      </div>
      {state.status === 'error' && (
        <p role="alert" className="text-amber-300 text-sm">
          {state.message}
        </p>
      )}
      {state.status === 'done' && state.result.packages.length > 0 && (
        <table
          aria-label="Pacchetti con aggiornamenti"
          className="w-full table-fixed border border-slate-800 text-sm"
        >
          <thead>
            <tr className="text-left text-slate-500 text-xs">
              <th className="px-3 py-1 font-normal">Pacchetto</th>
              <th className="w-28 px-3 py-1 font-normal">Installata</th>
              <th
                className="w-28 px-3 py-1 font-normal"
                title="La versione più alta che il range in package.json permette"
              >
                Compatibile
              </th>
              <th className="w-28 px-3 py-1 font-normal">Ultima</th>
              <th className="w-72 px-3 py-1" />
            </tr>
          </thead>
          <tbody>
            {state.result.packages.map((p) => (
              <tr key={p.name} className="border-slate-800 border-t">
                <td className="truncate px-3 py-1 font-mono text-slate-200">
                  {p.name} {p.deprecated && <Badge>deprecato</Badge>}
                </td>
                <td className="truncate px-3 py-1 font-mono text-slate-400">{p.current ?? '—'}</td>
                <td className="truncate px-3 py-1 font-mono text-slate-400">{p.wanted ?? '—'}</td>
                <td className="truncate px-3 py-1 font-mono text-emerald-300">{p.latest}</td>
                <td className="py-1 pr-2 text-right">
                  <span className="flex justify-end gap-2">
                    <button
                      type="button"
                      className={btnSecondary}
                      aria-label={`Analizza l’aggiornamento di ${p.name} con l’AI`}
                      disabled={analyzing !== null}
                      onClick={() => void analyze(p)}
                    >
                      <Sparkles size={14} /> {analyzing === p.name ? 'Analizzo…' : 'Analizza con AI'}
                    </button>
                    <button
                      type="button"
                      className={btnSecondary}
                      aria-label={`Aggiorna ${p.name} a ${p.latest}`}
                      title={p.type ? `Aggiorna a ${p.latest}` : 'Non è tra le dipendenze del package.json'}
                      disabled={disabled || updating !== null || !p.type}
                      onClick={() => void update(p)}
                    >
                      <ArrowUpCircle size={14} /> Aggiorna
                    </button>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {analysis && (
        <UpdateAnalysis name={analysis.name} result={analysis.result} onClose={() => setAnalysis(null)} />
      )}
    </section>
  )
}
