import { TOOLS_AI_PROMPT_MAX, type ToolsAiKind, type ToolsAiResult } from '@shared/tools-ai'
import { useAtomValue } from 'jotai'
import { Sparkles } from 'lucide-react'
import { useState } from 'react'
import { AiEngineSwitch } from '../../components/AiEngineSwitch'
import { btnSecondary, field } from '../../components/ui'
import { useAiEngineChoice } from '../../lib/useAiEngineChoice'
import { settingsAtom } from '../../store/atoms'

/** Guida a scomparsa: simbolo → significato. */
export function GuideBox({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <details className="border border-slate-800 text-sm">
      <summary className="cursor-pointer px-3 py-2 text-slate-300">{title}</summary>
      <table className="w-full">
        <tbody>
          {rows.map(([sym, text]) => (
            <tr key={sym} className="border-slate-800 border-t">
              <td className="whitespace-nowrap px-3 py-1.5 align-top font-mono text-emerald-300 text-xs">
                {sym}
              </td>
              <td className="px-3 py-1.5 text-slate-400">{text}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  )
}

/** Descrizione breve → espressione generata dall'AI, applicata con `onResult`. */
export function AiAssist({
  kind,
  placeholder,
  onResult,
}: {
  kind: ToolsAiKind
  placeholder: string
  onResult: (r: ToolsAiResult) => void
}) {
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [explanation, setExplanation] = useState('')
  const [engine, setEngine] = useAiEngineChoice('devhub.tools.aiEngine')
  const hasKey = useAtomValue(settingsAtom).ai.hasKey || engine === 'claude-code'

  const run = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = await window.desktop.ai.tools(kind, prompt, engine)
      setExplanation(r.explanation)
      onResult(r)
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
          : String(e),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2 border border-slate-800 p-3">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (prompt.trim() && !busy) void run()
        }}
      >
        <input
          className={field}
          aria-label="Descrivi cosa ti serve"
          placeholder={placeholder}
          maxLength={TOOLS_AI_PROMPT_MAX}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          disabled={!hasKey}
        />
        <button
          type="submit"
          className={`${btnSecondary} shrink-0 whitespace-nowrap`}
          disabled={!hasKey || busy || !prompt.trim()}
        >
          <Sparkles size={14} /> {busy ? 'Genero…' : 'Crea con AI'}
        </button>
        <span className="flex shrink-0 items-center">
          <AiEngineSwitch engine={engine} onChange={setEngine} />
        </span>
      </form>
      {!hasKey && (
        <p className="text-slate-500 text-xs">
          Serve la chiave API in Impostazioni → Intelligenza artificiale.
        </p>
      )}
      {error && <p className="text-red-300 text-sm">{error}</p>}
      {explanation && <p className="whitespace-pre-wrap text-slate-400 text-sm">{explanation}</p>}
      <p className="text-slate-500 text-xs">
        Parte solo la descrizione che scrivi qui. Controlla sempre il risultato.
      </p>
    </div>
  )
}
