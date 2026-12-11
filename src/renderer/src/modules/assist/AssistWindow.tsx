import type { AiEngine } from '@shared/ai-engine'
import { ASSIST_LANGUAGES, ASSIST_MAX_PROMPT, ASSIST_MAX_TEXT, type AssistKind } from '@shared/assist'
import { Copy, Languages, Loader2, Sparkles } from 'lucide-react'
import { type KeyboardEvent, useEffect, useState } from 'react'
import { btnPrimary, btnSecondary, chip, field, Markdown } from '../../components/ui'
import { readEngine } from '../../lib/aiEngineDefault'

const ENGINE_KEY = 'devhub.assist.engine'
const LANG_KEY = 'devhub.assist.language'

const stored = (key: string): string | null => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const store = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value)
  } catch {
    // senza localStorage la scelta vale solo per questa finestra
  }
}

const cleanError = (e: unknown): string =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

/** Finestra del tasto destro: traduce il testo selezionato o risponde a una domanda. Niente viene salvato. */
export function AssistWindow() {
  const [kind, setKind] = useState<AssistKind>('ask')
  const [text, setText] = useState('')
  const [ready, setReady] = useState(false)
  const [engine, setEngine] = useState<AiEngine>(() => readEngine(ENGINE_KEY))
  const [language, setLanguage] = useState(() => {
    const l = stored(LANG_KEY)
    return l && (ASSIST_LANGUAGES as readonly string[]).includes(l) ? l : 'Italiano'
  })
  const [answer, setAnswer] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    void window.desktop.assist.init().then((init) => {
      setKind(init.kind)
      // Per una domanda il testo selezionato diventa la prima parte del prompt.
      setText(init.kind === 'ask' && init.text ? `«${init.text}»\n\n` : init.text)
      setReady(true)
    })
  }, [])
  useEffect(() => {
    document.title = kind === 'translate' ? 'Traduci' : 'Chiedi all’AI'
  }, [kind])

  const translate = kind === 'translate'
  const max = translate ? ASSIST_MAX_TEXT : ASSIST_MAX_PROMPT

  const run = async () => {
    if (!text.trim() || busy) return
    setBusy(true)
    setError('')
    setCopied(false)
    try {
      setAnswer(await window.desktop.assist.run({ kind, engine, text, language }))
    } catch (e) {
      setError(cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault()
      void run()
    }
  }

  const copy = async () => {
    await navigator.clipboard.writeText(answer)
    setCopied(true)
  }

  if (!ready) return null
  return (
    <main className="flex h-screen flex-col gap-3 bg-canvas p-4 text-slate-200">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="flex flex-1 items-center gap-2 font-semibold">
          {translate ? <Languages size={16} /> : <Sparkles size={16} />}
          {translate ? 'Traduci' : 'Chiedi all’AI'}
        </h1>
        <div role="radiogroup" aria-label="Motore AI" className="flex gap-1">
          {(
            [
              ['api', 'API'],
              ['claude-code', 'Claude Code'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={engine === id}
              className={chip(engine === id, true)}
              onClick={() => {
                setEngine(id)
                store(ENGINE_KEY, id)
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <textarea
        aria-label={translate ? 'Testo da tradurre' : 'Domanda'}
        className={`${field} min-h-28 flex-1 resize-none font-mono text-sm`}
        value={text}
        maxLength={max}
        placeholder={translate ? 'Testo da tradurre' : 'Scrivi la domanda'}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKey}
        autoFocus
      />
      <div className="flex flex-wrap items-center gap-2">
        {translate && (
          <label className="flex items-center gap-2 text-sm">
            In
            <select
              className={`${field} w-auto py-1`}
              value={language}
              onChange={(e) => {
                setLanguage(e.target.value)
                store(LANG_KEY, e.target.value)
              }}
            >
              {ASSIST_LANGUAGES.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
        )}
        <span className="flex-1 text-slate-500 text-xs">Ctrl+Invio · non viene salvato nulla</span>
        <button
          type="button"
          className={btnPrimary}
          disabled={busy || !text.trim()}
          onClick={() => void run()}
        >
          {busy ? (
            <Loader2 size={14} className="animate-spin" />
          ) : translate ? (
            <Languages size={14} />
          ) : (
            <Sparkles size={14} />
          )}
          {translate ? 'Traduci' : 'Chiedi'}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-red-300 text-sm">
          {error}
        </p>
      )}
      {answer && (
        <section
          aria-label="Risposta"
          className="flex min-h-0 flex-1 flex-col border border-slate-800 bg-panel"
        >
          <div className="flex items-center justify-between border-slate-800 border-b px-3 py-1.5 text-slate-400 text-xs">
            {translate ? `Traduzione in ${language}` : 'Risposta'}
            <button type="button" className={btnSecondary} onClick={() => void copy()}>
              <Copy size={14} /> {copied ? 'Copiato' : 'Copia'}
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-3 text-sm" aria-live="polite">
            {translate ? <p className="whitespace-pre-wrap">{answer}</p> : <Markdown>{answer}</Markdown>}
          </div>
        </section>
      )}
    </main>
  )
}
