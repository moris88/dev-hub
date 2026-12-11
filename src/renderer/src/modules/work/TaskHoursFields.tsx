import { type AiEngine, parseAiEngine } from '@shared/ai-engine'
import type { TaskEstimateInput, TaskEstimateResult } from '@shared/task-estimate'
import { formatMinutes, minutesToHours } from '@shared/time'
import { useAtomValue } from 'jotai'
import { Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Switch } from '../../components/Switch'
import { btnPrimary, btnSecondary, field, useToast } from '../../components/ui'
import { settingsAtom } from '../../store/atoms'

const ENGINE_KEY = 'devhub.tasks.aiEngine'

const readEngine = (): AiEngine => {
  try {
    return parseAiEngine(localStorage.getItem(ENGINE_KEY))
  } catch {
    return 'api'
  }
}

const errorText = (e: unknown) =>
  (e instanceof Error ? e.message : 'Stima non riuscita.').replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

/** Ore stimate in ore decimali, con la proposta dell'AI da applicare. */
export function TaskHoursFields({
  hours,
  onHours,
  aiInput,
}: {
  hours: string
  onHours: (value: string) => void
  /** Il task com'è ora nel modulo, per la stima. */
  aiInput: () => TaskEstimateInput
}) {
  const toast = useToast()
  const hasKey = useAtomValue(settingsAtom).ai.hasKey
  const [engine, setEngine] = useState<AiEngine>(readEngine)
  const [busy, setBusy] = useState(false)
  const [proposal, setProposal] = useState<TaskEstimateResult | null>(null)

  useEffect(() => {
    try {
      localStorage.setItem(ENGINE_KEY, engine)
    } catch {
      // senza localStorage la scelta vale solo per questa sessione
    }
  }, [engine])

  const input = aiInput()
  const blocked = !input.title || (engine === 'api' && !hasKey)

  const ask = async () => {
    setBusy(true)
    setProposal(null)
    try {
      setProposal(await window.desktop.ai.estimateTask(input, engine))
    } catch (error) {
      toast('error', errorText(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="block font-medium text-slate-400 text-xs">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="task-estimate-hours">Ore stimate</label>
          <span className="-my-1 flex shrink-0 items-center gap-1.5 font-normal text-slate-500">
            {engine === 'claude-code' ? 'Claude Code' : 'API'}
            <Switch
              on={engine === 'claude-code'}
              label="Usa Claude Code invece dell'API"
              onChange={(on) => setEngine(on ? 'claude-code' : 'api')}
            />
          </span>
        </div>
        <div className="mt-1.5 flex gap-2 font-normal">
          <input
            id="task-estimate-hours"
            className={`${field} min-w-0 flex-1`}
            inputMode="decimal"
            placeholder="es. 3,5"
            value={hours}
            onChange={(e) => onHours(e.target.value)}
          />
          <button
            type="button"
            className={`${btnSecondary} shrink-0 whitespace-nowrap`}
            disabled={busy || blocked}
            onClick={() => void ask()}
            title={
              !input.title
                ? 'Scrivi prima il titolo del task'
                : engine === 'api' && !hasKey
                  ? 'Manca la chiave API: impostala o usa Claude Code'
                  : 'Legge task, progetto ed eventuale stima collegata e propone le ore'
            }
          >
            <Sparkles size={14} /> {busy ? 'Stimo…' : 'Stima AI'}
          </button>
        </div>
      </div>
      {proposal && (
        <div className="col-span-full space-y-2 border border-slate-800 p-3 text-sm">
          <p className="text-slate-200">
            Proposta: <b>{formatMinutes(proposal.minutes)}</b> ({minutesToHours(proposal.minutes)} h)
            <span className="text-slate-500">
              {' '}
              · già ridotta del 50% per lo sviluppo con AI (tradizionale {formatMinutes(proposal.rawMinutes)})
            </span>
          </p>
          {proposal.reasoning && <p className="text-slate-400">{proposal.reasoning}</p>}
          {proposal.assumptions.length > 0 && (
            <ul className="space-y-0.5 text-slate-500 text-xs">
              {proposal.assumptions.map((a) => (
                <li key={a}>• {a}</li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              className={btnPrimary}
              onClick={() => {
                onHours(minutesToHours(proposal.minutes))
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
    </>
  )
}
