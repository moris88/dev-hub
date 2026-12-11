import type { AiEngine } from '@shared/ai-engine'
import type { ClaudeCodeState } from '@shared/claude-code'
import { useSetAtom } from 'jotai'
import { Loader2, LogIn, LogOut, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { AiEngineSwitch } from '../../components/AiEngineSwitch'
import { btnSecondary, iconBtn, SectionTitle, useToast } from '../../components/ui'
import { DEFAULT_ENGINE_KEY, readDefaultEngine, storeEngine } from '../../lib/aiEngineDefault'
import { pendingClaudeDirAtom, viewAtom } from '../../store/atoms'

const DOWNLOAD_URL = 'https://docs.anthropic.com/en/docs/claude-code/setup'

/** Motore predefinito per le funzioni AI; con Claude Code mostra la versione installata o il link per installarlo. */
export function AiEngineDefault({ engine, onChange }: { engine: AiEngine; onChange: (e: AiEngine) => void }) {
  const [state, setState] = useState<ClaudeCodeState | null>(null)
  const [checking, setChecking] = useState(false)
  const setPendingDir = useSetAtom(pendingClaudeDirAtom)
  const setView = useSetAtom(viewAtom)
  const toast = useToast()

  const openClaude = (command: string) => {
    if (!state?.home) return
    setPendingDir(state.home)
    setView('claude')
    toast('info', `Nel terminale di Claude Code scrivi ${command} e segui le istruzioni.`)
  }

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
    <section className="space-y-3" aria-label="Motore predefinito">
      <SectionTitle>Motore predefinito</SectionTitle>
      <p className="text-slate-400 text-sm">
        Vale per tutte le funzioni AI dell'app che hanno l'interruttore API / Claude Code, finché in una
        sezione non scegli diversamente (quella scelta resta per la sezione). Vale per questo computer.
      </p>
      <AiEngineSwitch engine={engine} onChange={onChange} />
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
              <button type="button" className={btnSecondary} onClick={() => openClaude('/login')}>
                <LogIn size={14} /> Accedi
              </button>
              <button type="button" className={btnSecondary} onClick={() => openClaude('/logout')}>
                <LogOut size={14} /> Esci
              </button>
              <span className="text-slate-500 text-xs">
                Apre Claude Code nel terminale della sezione Claude: lì scrivi il comando. Dev Hub non vede né
                salva le credenziali.
              </span>
            </div>
          )}
          <p className="text-amber-400 text-xs">
            Attenzione: Claude Code richiede un abbonamento Claude (Pro o Max) o un account con accesso a
            Claude Code, e va fatto l'accesso una volta da terminale con il comando claude. Fanno eccezione
            /compact dell'Assistente AI, che usa sempre l'API, e l'esecuzione dei task del Planning, che si
            sceglie nel suo passo.
          </p>
        </div>
      )}
    </section>
  )
}

export function useDefaultEngine(): [AiEngine, (e: AiEngine) => void] {
  const [engine, setEngine] = useState<AiEngine>(readDefaultEngine)
  return [
    engine,
    (e) => {
      setEngine(e)
      storeEngine(DEFAULT_ENGINE_KEY, e)
    },
  ]
}
