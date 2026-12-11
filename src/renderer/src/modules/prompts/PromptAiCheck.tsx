import { type AiEngine, parseAiEngine } from '@shared/ai-engine'
import type { PromptCheckResult } from '@shared/prompt-ai'
import type { Prompt } from '@shared/types'
import { RefreshCw, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Switch } from '../../components/Switch'
import { Badge, btnSecondary, useToast } from '../../components/ui'

const ENGINE_KEY = 'devhub.prompts.aiEngine'

const errorText = (e: unknown, fallback: string) =>
  (e instanceof Error ? e.message : fallback).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')

/** API o Claude Code per le funzioni AI della sezione Prompt (non per «Esegui»), ricordato su questo computer. */
export function usePromptAiEngine(): [AiEngine, (engine: AiEngine) => void] {
  const [engine, setEngine] = useState<AiEngine>(() => {
    try {
      return parseAiEngine(localStorage.getItem(ENGINE_KEY))
    } catch {
      return 'api'
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(ENGINE_KEY, engine)
    } catch {
      // senza localStorage la scelta vale solo per questa sessione
    }
  }, [engine])
  return [engine, setEngine]
}

/** Controllo del prompt con consigli, oppure riscrittura da capo (proposta gestita dal pannello). */
export function PromptAiCheck({
  prompt,
  engine,
  onEngine,
  onProposal,
}: {
  prompt: Prompt
  engine: AiEngine
  onEngine: (engine: AiEngine) => void
  onProposal: (proposal: { text: string; variables: string[] }) => void
}) {
  const toast = useToast()
  const [check, setCheck] = useState<PromptCheckResult | null>(null)
  const [busy, setBusy] = useState<'check' | 'regenerate' | null>(null)
  const empty = !prompt.text.trim()

  const runCheck = async () => {
    setBusy('check')
    try {
      setCheck(
        await window.desktop.prompts.check({
          kind: prompt.kind,
          text: prompt.text,
          engine,
        }),
      )
    } catch (error) {
      toast('error', errorText(error, 'Controllo non riuscito.'))
    } finally {
      setBusy(null)
    }
  }

  const regenerate = async () => {
    setBusy('regenerate')
    try {
      const advice = check?.items.map((i) => i.suggestion) ?? []
      onProposal(
        await window.desktop.prompts.regenerate({
          kind: prompt.kind,
          text: prompt.text,
          advice,
          engine,
        }),
      )
    } catch (error) {
      toast('error', errorText(error, 'Rigenerazione non riuscita.'))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-medium text-slate-200 text-sm">Controllo AI</h2>
        <span className="flex items-center gap-2 text-slate-400 text-xs">
          Claude Code
          <Switch
            on={engine === 'claude-code'}
            label="Usa Claude Code invece dell'API"
            onChange={(on) => onEngine(on ? 'claude-code' : 'api')}
          />
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={btnSecondary}
          onClick={() => void runCheck()}
          disabled={busy !== null || empty}
        >
          <Sparkles size={14} /> {busy === 'check' ? 'Controllo…' : 'Controlla'}
        </button>
        <button
          type="button"
          className={btnSecondary}
          onClick={() => void regenerate()}
          disabled={busy !== null || empty}
          title={
            check ? 'Riscrive il prompt applicando i consigli del controllo' : 'Riscrive il prompt da capo'
          }
        >
          <RefreshCw size={14} className={busy === 'regenerate' ? 'animate-spin' : ''} />{' '}
          {busy === 'regenerate' ? 'Rigenero…' : check ? 'Rigenera con i consigli' : 'Rigenera'}
        </button>
      </div>
      {check && (
        <div className="space-y-2 border border-slate-800 p-3 text-sm">
          <p className="text-slate-200">
            <span className="font-semibold">Voto {check.score}/10</span> · {check.summary}
          </p>
          {check.items.length > 0 && (
            <ul className="space-y-2">
              {check.items.map((item) => (
                <li key={`${item.problem}-${item.suggestion}`} className="space-y-0.5">
                  <p className="text-slate-300">
                    <Badge>{item.level}</Badge> {item.problem}
                  </p>
                  <p className="text-slate-400 text-xs">→ {item.suggestion}</p>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            className="text-slate-500 text-xs hover:text-slate-200"
            onClick={() => setCheck(null)}
          >
            Chiudi
          </button>
        </div>
      )}
    </div>
  )
}
