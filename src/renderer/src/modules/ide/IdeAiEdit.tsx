import type { IdeAiEngine, IdeEdit } from '@shared/ide-ai'
import { IDE_AI_MAX_REQUEST } from '@shared/ide-ai'
import { unifiedDiff } from '@shared/planning/diff'
import { useAtomValue } from 'jotai'
import { Check, Loader2, Sparkles, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { btnPrimary, btnSecondary, chip, diffTone, field, Modal } from '../../components/ui'
import { readDefaultEngine } from '../../lib/aiEngineDefault'
import { settingsAtom } from '../../store/atoms'

const ENGINE_KEY = 'devhub.ide.aiEngine'
const readEngine = (): IdeAiEngine => {
  try {
    const own = localStorage.getItem(ENGINE_KEY)
    return (own ?? readDefaultEngine()) === 'claude-code' ? 'claude-code' : 'api'
  } catch {
    return 'api'
  }
}

const cleanError = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

/** Chiede all'AI di modificare il file aperto; la proposta entra nell'editor solo con «Applica». */
export function IdeAiEdit({
  root,
  path,
  content,
  onApply,
  onClose,
}: {
  root: string
  path: string
  content: string
  onApply: (content: string) => void
  onClose: () => void
}) {
  const hasKey = useAtomValue(settingsAtom).ai.hasKey
  const [claude, setClaude] = useState<boolean | null>(null)
  const [engine, setEngine] = useState<IdeAiEngine>(readEngine)
  const [request, setRequest] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<IdeEdit | null>(null)

  useEffect(() => {
    window.desktop.ide
      .claudeState()
      .then((s) => setClaude(s.installed))
      .catch(() => setClaude(false))
  }, [])

  const pick = (e: IdeAiEngine) => {
    setEngine(e)
    try {
      localStorage.setItem(ENGINE_KEY, e)
    } catch {
      // preferenza non salvata: si riparte dall'API
    }
  }

  const available = engine === 'api' ? hasKey : claude === true
  const run = async () => {
    setBusy(true)
    setError('')
    setResult(null)
    try {
      setResult(await window.desktop.ide.ai({ root, path, content, request, engine }))
    } catch (e) {
      setError(cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const diff = useMemo(() => (result ? unifiedDiff(content, result.content) : ''), [result, content])

  return (
    <Modal
      title={`Modifica con AI · ${path}`}
      wide
      onClose={() => {
        if (busy) void window.desktop.ide.aiCancel()
        onClose()
      }}
      footer={
        result ? (
          <>
            <button type="button" className={btnSecondary} onClick={() => setResult(null)}>
              <X size={14} /> Scarta
            </button>
            <button
              type="button"
              className={btnPrimary}
              disabled={!diff}
              onClick={() => {
                onApply(result.content)
                onClose()
              }}
            >
              <Check size={14} /> Applica nell’editor
            </button>
          </>
        ) : busy ? (
          <button type="button" className={btnSecondary} onClick={() => void window.desktop.ide.aiCancel()}>
            <X size={14} /> Interrompi
          </button>
        ) : (
          <button
            type="button"
            className={btnPrimary}
            disabled={!request.trim() || !available}
            onClick={() => void run()}
          >
            <Sparkles size={14} /> Proponi la modifica
          </button>
        )
      }
    >
      {!result ? (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <p className="font-medium text-sm">Chi modifica</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={engine === 'api'}
                className={chip(engine === 'api')}
                onClick={() => pick('api')}
              >
                API Anthropic
              </button>
              <button
                type="button"
                aria-pressed={engine === 'claude-code'}
                className={chip(engine === 'claude-code')}
                onClick={() => pick('claude-code')}
              >
                Claude Code
              </button>
            </div>
            <p className="text-slate-500 text-xs">
              {engine === 'api'
                ? hasKey
                  ? 'Usa la chiave API e il modello di Impostazioni → Intelligenza artificiale.'
                  : 'Manca la chiave API: aggiungila in Impostazioni → Intelligenza artificiale.'
                : claude === false
                  ? 'Claude Code non risulta installato come eseguibile nativo.'
                  : 'Usa Claude Code installato sul computer, in background e senza accesso ai file: riceve solo questo file.'}
            </p>
          </div>
          <label className="block space-y-1.5">
            <span className="font-medium text-sm">Cosa cambiare</span>
            <textarea
              rows={5}
              maxLength={IDE_AI_MAX_REQUEST}
              className={field}
              placeholder="es. aggiungi la gestione degli errori nella funzione save"
              value={request}
              disabled={busy}
              onChange={(e) => setRequest(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && request.trim() && available && !busy)
                  void run()
              }}
            />
          </label>
          <p className="text-slate-500 text-xs">
            All’AI va il contenuto attuale dell’editor, anche se non salvato. Nulla viene scritto su disco:
            vedrai prima le differenze.
          </p>
          {busy && (
            <p role="status" className="flex items-center gap-2 text-slate-300 text-sm">
              <Loader2 size={14} className="animate-spin" /> L’AI sta riscrivendo il file…
            </p>
          )}
          {error && (
            <p role="alert" className="text-red-300 text-sm">
              {error}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {result.summary && <p className="whitespace-pre-wrap text-slate-300 text-sm">{result.summary}</p>}
          {diff ? (
            <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap break-words border border-slate-800 font-mono text-xs leading-5">
              {diff.split('\n').map((line, i) => (
                <div
                  key={i}
                  className={`px-3 ${
                    line.startsWith('@@')
                      ? 'bg-slate-900 text-slate-500'
                      : line.startsWith('+')
                        ? diffTone.add
                        : line.startsWith('-')
                          ? diffTone.del
                          : 'text-slate-400'
                  }`}
                >
                  {line || ' '}
                </div>
              ))}
            </pre>
          ) : (
            <p className="text-slate-400 text-sm">L’AI non ha cambiato nulla.</p>
          )}
        </div>
      )}
    </Modal>
  )
}
