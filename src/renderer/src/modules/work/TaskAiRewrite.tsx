import { TASK_TEXT_LABELS, type TaskTextKind } from '@shared/task-text'
import { useAtomValue } from 'jotai'
import { Sparkles } from 'lucide-react'
import { useState } from 'react'
import { btnPrimary, btnSecondary, iconBtn, useToast } from '../../components/ui'
import { useAiEngine } from '../../lib/useAiEngine'
import { settingsAtom } from '../../store/atoms'

const errorText = (e: unknown) =>
  (e instanceof Error ? e.message : 'Riscrittura non riuscita.').replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

/**
 * Pulsante «Rielabora» per titolo, descrizione o un sottotask del form Task.
 * Mostra la proposta dell'AI con «Applica» / «Scarta»; non scrive nulla da sé.
 */
export function TaskAiRewrite({
  kind,
  current,
  title,
  description,
  onApply,
  compact = false,
}: {
  kind: TaskTextKind
  /** Testo da riscrivere (il valore attuale del campo). */
  current: string
  /** Contesto del task: titolo e descrizione com'è ora nel modulo. */
  title: string
  description: string
  onApply: (text: string) => void
  /** Solo icona, per le righe dei sottotask. */
  compact?: boolean
}) {
  const toast = useToast()
  const hasKey = useAtomValue(settingsAtom).ai.hasKey
  const engine = useAiEngine()
  const [busy, setBusy] = useState(false)
  const [proposal, setProposal] = useState<string | null>(null)

  const label = `Rielabora ${TASK_TEXT_LABELS[kind].toLowerCase()}`
  const blocked = !title.trim() || !current.trim() || (engine === 'api' && !hasKey)
  const hint = !title.trim()
    ? 'Scrivi prima il titolo del task'
    : !current.trim()
      ? 'Non c’è nessun testo da riscrivere'
      : engine === 'api' && !hasKey
        ? 'Manca la chiave API: impostala nelle Impostazioni o scegli Claude Code'
        : 'Riscrive il testo con l’AI e ti propone il risultato da applicare'

  const ask = async () => {
    setBusy(true)
    setProposal(null)
    try {
      setProposal(
        await window.desktop.ai.rewriteTaskText({
          kind,
          title: title.trim(),
          description,
          current,
        }),
      )
    } catch (error) {
      toast('error', errorText(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-w-0">
      {compact ? (
        <button
          type="button"
          className={iconBtn}
          aria-label={label}
          title={hint}
          disabled={busy || blocked}
          onClick={() => void ask()}
        >
          <Sparkles size={14} />
        </button>
      ) : (
        <button
          type="button"
          className={`${btnSecondary} whitespace-nowrap`}
          disabled={busy || blocked}
          onClick={() => void ask()}
          title={hint}
        >
          <Sparkles size={14} /> {busy ? 'Rielaboro…' : label}
        </button>
      )}
      {proposal && (
        <div className="mt-2 space-y-2 border border-slate-800 p-3 text-sm">
          <p className="whitespace-pre-wrap text-slate-200">{proposal}</p>
          <div className="flex gap-2">
            <button
              type="button"
              className={btnPrimary}
              onClick={() => {
                onApply(proposal)
                setProposal(null)
              }}
            >
              Applica
            </button>
            <button type="button" className={btnSecondary} onClick={() => setProposal(null)}>
              Scarta
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
