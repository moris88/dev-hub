import {
  LLAMA_CONTEXT_TOKENS,
  LLAMA_MAX_CONTEXT,
  LLAMA_MIN_CONTEXT,
  type LlamaProgress,
  type LlamaStatus,
  normalizeLlamaContext,
} from '@shared/llama-server'
import { useAtom } from 'jotai'
import { Loader2, Play, Square } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { askConfirm, btnPrimary, btnSecondary, field, Label, useToast } from '../../components/ui'
import { settingsAtom } from '../../store/atoms'
import { LlamaModels } from './LlamaModels'

/** Motore integrato: installa llama-server, sceglie il modello e avvia o ferma il processo. */
export function LlamaPanel() {
  const toast = useToast()
  const [status, setStatus] = useState<LlamaStatus | null>(null)
  const [models, setModels] = useState<string[]>([])
  const [progress, setProgress] = useState<LlamaProgress | null>(null)
  const [busy, setBusy] = useState('')
  const [settings, setSettings] = useAtom(settingsAtom)
  const [context, setContext] = useState(String(settings.ai.llamaContextTokens))

  const refresh = useCallback(async () => {
    const [s, m] = await Promise.all([window.desktop.llama.status(), window.desktop.llama.listModels()])
    setStatus(s)
    setModels(m)
  }, [])

  useEffect(() => {
    void refresh()
    return window.desktop.llama.onProgress(setProgress)
  }, [refresh])

  /** Esegue un’operazione con lo stato «occupato», poi rilegge lo stato. */
  const run = async (name: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(name)
    try {
      await fn()
      toast('success', done)
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Operazione non riuscita.')
    } finally {
      setBusy('')
      setProgress(null)
      await refresh().catch(() => undefined)
    }
  }

  const install = async () => {
    const ok = await askConfirm({
      title: 'Scarica il motore integrato',
      text: 'Verrà scaricato llama.cpp (circa 25–28 MB) dalla release ufficiale su GitHub. Il file viene verificato con la sua impronta prima dell’installazione.',
      confirmLabel: 'Scarica',
    })
    if (ok) await run('binary', () => window.desktop.llama.installBinary(), 'Motore installato.')
  }

  const toggleServer = () =>
    run(
      'server',
      () => (status?.running ? window.desktop.llama.stop() : window.desktop.llama.start()),
      status?.running ? 'Server fermato.' : 'Server avviato.',
    )

  const saveContext = () =>
    run(
      'context',
      async () =>
        setSettings(
          await window.desktop.data.saveSettings({
            aiLlamaContextTokens: normalizeLlamaContext(context),
          }),
        ),
      'Contesto salvato.',
    )

  if (!status) return <Loader2 size={15} className="animate-spin text-slate-500" />

  const pct =
    progress?.totalBytes && progress.totalBytes > 0
      ? Math.min(100, Math.round((progress.receivedBytes / progress.totalBytes) * 100))
      : null

  return (
    <div className="space-y-3 border border-slate-800 bg-panel p-3 text-sm">
      <p className="text-slate-400">
        Il motore gira sul tuo computer: llama-server viene avviato da Dev Hub solo quando serve e fermato
        alla chiusura. Nessun dato lascia il computer.
      </p>

      {!status.supported && (
        <p className="text-amber-400">Il motore integrato non è disponibile per questo sistema.</p>
      )}

      {status.supported && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-slate-400">Motore:</span>
          {status.binaryReady ? (
            <span className="text-emerald-400">installato</span>
          ) : (
            <>
              <span className="text-amber-400">non installato</span>
              <button
                type="button"
                className={btnPrimary}
                disabled={busy !== ''}
                onClick={() => void install()}
              >
                {busy === 'binary' && <Loader2 size={15} className="animate-spin" />} Scarica il motore
              </button>
            </>
          )}
        </div>
      )}

      {pct !== null && (
        <div
          className="h-1.5 w-full bg-slate-800"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
        </div>
      )}

      {status.binaryReady && (
        <LlamaModels modelFile={status.modelFile} models={models} busy={busy} onRun={run} />
      )}

      {status.binaryReady && (
        <div className="space-y-2">
          <Label text="Finestra di contesto (token)">
            <input
              className={`${field} max-w-[10rem]`}
              type="number"
              min={LLAMA_MIN_CONTEXT}
              max={LLAMA_MAX_CONTEXT}
              step={1024}
              value={context}
              onChange={(e) => setContext(e.target.value)}
            />
          </Label>
          <p className="text-slate-500 text-xs">
            Valore predefinito: {LLAMA_CONTEXT_TOKENS.toLocaleString('it-IT')} token. Un contesto più grande
            regge testi più lunghi ma usa più RAM. Si applica quando il server parte: se è in funzione,
            fermalo e riavvialo.
          </p>
          <button
            type="button"
            className={btnSecondary}
            disabled={busy !== ''}
            onClick={() => void saveContext()}
          >
            {busy === 'context' && <Loader2 size={15} className="animate-spin" />} Salva contesto
          </button>
        </div>
      )}

      {status.binaryReady && status.modelReady && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-slate-400">Server:</span>
          <span className={status.running ? 'text-emerald-400' : 'text-slate-500'}>
            {status.running ? `in funzione (porta ${status.port})` : 'fermo'}
          </span>
          <button
            type="button"
            className={btnSecondary}
            disabled={busy !== ''}
            onClick={() => void toggleServer()}
          >
            {status.running ? <Square size={14} /> : <Play size={14} />}
            {status.running ? ' Ferma' : ' Avvia'}
          </button>
        </div>
      )}

      {status.error && <p className="text-amber-400 text-xs">Ultimo errore: {status.error}</p>}
    </div>
  )
}
