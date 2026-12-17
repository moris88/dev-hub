import type { IdeEdit } from '@shared/ide-ai'
import { IDE_AI_MAX_REQUEST } from '@shared/ide-ai'
import { unifiedDiff } from '@shared/planning/diff'
import { matchesShortcut } from '@shared/shortcuts'
import { Check, Loader2, Sparkles, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { btnPrimary, btnSecondary, diffTone, field } from '../../components/ui'
import { useShortcuts } from '../../lib/useShortcuts'

const cleanError = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

/** Modifica del file con AI: la proposta entra nell'editor solo con «Applica». */
export function IdeAiEdit({
  root,
  path,
  content,
  available,
  onApply,
}: {
  root: string
  path: string
  content: string
  available: boolean
  onApply: (content: string) => void
}) {
  const shortcuts = useShortcuts()
  const [request, setRequest] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<IdeEdit | null>(null)

  const run = async () => {
    setBusy(true)
    setError('')
    setResult(null)
    try {
      setResult(await window.desktop.ide.ai({ root, path, content, request }))
    } catch (e) {
      setError(cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const diff = useMemo(() => (result ? unifiedDiff(content, result.content) : ''), [result, content])

  if (result) {
    return (
      <div className="space-y-3">
        {result.summary && <p className="whitespace-pre-wrap text-slate-300 text-sm">{result.summary}</p>}
        {diff ? (
          <pre className="max-h-[50vh] overflow-auto whitespace-pre-wrap wrap-break-word border border-slate-800 font-mono text-xs leading-5">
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
        <div className="flex justify-end gap-2">
          <button type="button" className={btnSecondary} onClick={() => setResult(null)}>
            <X size={14} /> Scarta
          </button>
          <button
            type="button"
            className={btnPrimary}
            disabled={!diff}
            onClick={() => onApply(result.content)}
          >
            <Check size={14} /> Applica nell’editor
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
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
            if (matchesShortcut(e, shortcuts.run) && request.trim() && available && !busy) void run()
          }}
        />
      </label>
      <p className="text-slate-500 text-xs">
        All’AI va il contenuto attuale dell’editor, anche se non salvato. Nulla viene scritto su disco: vedrai
        prima le differenze.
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
      <div className="flex justify-end gap-2">
        {busy ? (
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
        )}
      </div>
    </div>
  )
}
