import type { AiEngine } from '@shared/ai-engine'
import type { GeneratedCode } from '@shared/text-to-code'
import { Loader2, RotateCcw, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useAiEngineChoice } from '../lib/useAiEngineChoice'
import { AiEngineSwitch } from './AiEngineSwitch'
import { btnSecondary, field, iconBtn, useToast } from './ui'

const cleanError = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

/**
 * Barra «descrivi cosa ti serve»: l'AI scrive il codice e lo mette nell'editor al posto di quello attuale
 * (che si può ripristinare). Il codice resta modificabile a mano.
 */
export function PromptToCode({
  engineKey,
  placeholder,
  current,
  onApply,
  generate,
}: {
  engineKey: string
  placeholder: string
  current: string
  onApply: (text: string) => void
  generate: (prompt: string, engine: AiEngine) => Promise<GeneratedCode>
}) {
  const toast = useToast()
  const [engine, setEngine] = useAiEngineChoice(engineKey)
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const [notes, setNotes] = useState<string[]>([])
  const [previous, setPrevious] = useState<string | null>(null)

  const run = async () => {
    const text = prompt.trim()
    if (!text || busy) return
    setBusy(true)
    try {
      const r = await generate(text, engine)
      setPrevious(current)
      onApply(r.text)
      setNotes(r.notes)
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-1 border-slate-800 border-b px-2 py-2">
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          void run()
        }}
      >
        <Sparkles size={15} className="shrink-0 text-slate-400" />
        <input
          className={field}
          aria-label="Descrivi cosa ti serve"
          placeholder={placeholder}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
        />
        <button
          type="submit"
          className={`${btnSecondary} shrink-0 whitespace-nowrap`}
          disabled={busy || !prompt.trim()}
        >
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />} Genera
        </button>
        <span className="flex shrink-0 items-center">
          <AiEngineSwitch engine={engine} onChange={setEngine} />
        </span>
        {previous !== null && (
          <button
            type="button"
            className={iconBtn}
            aria-label="Ripristina il codice di prima"
            title="Ripristina il codice di prima"
            onClick={() => {
              onApply(previous)
              setPrevious(null)
              setNotes([])
            }}
          >
            <RotateCcw size={14} />
          </button>
        )}
      </form>
      {notes.length > 0 && (
        <ul className="list-disc pl-9 text-slate-500 text-xs">
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
