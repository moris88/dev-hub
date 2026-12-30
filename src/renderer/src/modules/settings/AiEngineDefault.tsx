import type { AiEngine } from '@shared/ai-engine'
import type { ClaudeCodeState } from '@shared/claude-code'
import { useSetAtom } from 'jotai'
import { ExternalLink, Loader2, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { btnSecondary, chip, iconBtn, SectionTitle } from '../../components/ui'
import { viewAtom } from '../../store/atoms'
import { LlamaPanel } from './LlamaPanel'
import { LmStudioPanel } from './LmStudioPanel'
import { LocalTimeoutField } from './LocalTimeoutField'

const ENGINE_OPTIONS: { id: AiEngine; label: string }[] = [
  { id: 'api', label: 'API Anthropic' },
  { id: 'claude-code', label: 'Claude Code' },
  { id: 'lmstudio', label: 'LM Studio' },
  { id: 'llama', label: 'Modello integrato' },
]

const DOWNLOAD_URL = 'https://docs.anthropic.com/en/docs/claude-code/setup'

/**
 * Motore AI unico per tutte le funzioni AI dell'app: API o Claude Code. Con Claude Code mostra la
 * versione installata o il link per installarlo.
 */
export function AiEngineDefault({ engine, onChange }: { engine: AiEngine; onChange: (e: AiEngine) => void }) {
  const [state, setState] = useState<ClaudeCodeState | null>(null)
  const [checking, setChecking] = useState(false)
  const setView = useSetAtom(viewAtom)

  const openClaude = () => setView('claude')

  const check = () => {
    setChecking(true)
    window.desktop.claudeCode
      .state()
      .then(setState)
      .catch(() => setState({ installed: false, version: '' }))
      .finally(() => setChecking(false))
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: check va lanciato solo quando si passa a Claude Code
  useEffect(() => {
    if (engine === 'claude-code' && state === null) check()
  }, [engine, state])

  return (
    <section className="space-y-3" aria-label="Motore AI">
      <SectionTitle>Motore AI</SectionTitle>
      <p className="text-slate-400 text-sm">
        Vale per tutte le funzioni AI dell'app, anche per l'esecuzione dei task del Planning e per /compact
        dell'Assistente AI. Vale per questo computer.
      </p>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Motore AI">
        {ENGINE_OPTIONS.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={engine === o.id}
            className={chip(engine === o.id)}
            onClick={() => onChange(o.id)}
          >
            {o.label}
          </button>
        ))}
      </div>
      {engine === 'lmstudio' && <LmStudioPanel />}
      {engine === 'llama' && <LlamaPanel />}
      {(engine === 'lmstudio' || engine === 'llama') && <LocalTimeoutField />}
      {engine === 'claude-code' && (
        <div className="space-y-2 border border-slate-800 bg-panel p-3 text-sm">
          <div className="flex items-center gap-2">
            <span className="text-slate-400">Claude Code:</span>
            {checking || state === null ? (
              <Loader2 size={15} className="animate-spin text-slate-500" />
            ) : state.installed ? (
              <span className="text-emerald-400">
                installato{state.version && ` (versione ${state.version})`}
              </span>
            ) : (
              <span className="text-amber-400">
                non trovato.{' '}
                <a
                  href={DOWNLOAD_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="text-emerald-400 underline"
                >
                  Scaricalo e installalo
                </a>
              </span>
            )}
            <button type="button" className={iconBtn} aria-label="Controlla di nuovo" onClick={check}>
              <RefreshCw size={14} />
            </button>
          </div>
          {state?.installed && state.home && (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={btnSecondary} onClick={openClaude}>
                <ExternalLink size={14} /> Apri Claude Code
              </button>
              <span className="text-slate-500 text-xs">
                Apre la sezione Claude: l'accesso si fa lì, con il comando /login. Dev Hub non vede né salva
                le credenziali.
              </span>
            </div>
          )}
          <p className="text-amber-400 text-xs">
            Attenzione: Claude Code richiede un abbonamento Claude (Pro o Max) o un account con accesso a
            Claude Code, e va fatto l'accesso una volta da terminale con il comando claude.
          </p>
        </div>
      )}
    </section>
  )
}
