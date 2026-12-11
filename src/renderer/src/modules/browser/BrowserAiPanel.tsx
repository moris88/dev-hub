import type { BrowserTabState } from '@shared/browser'
import type { BrowserAiTurn, BrowserPagePreview } from '@shared/browser-ai'
import { FileText, Loader2, Save, Send, X } from 'lucide-react'
import { type FormEvent, useEffect, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { AiEngineSwitch } from '../../components/AiEngineSwitch'
import { btnPrimary, btnSecondary, field, iconBtn, useToast } from '../../components/ui'
import { useAiEngineChoice } from '../../lib/useAiEngineChoice'

const errorText = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

/** La risposta nasce da una pagina non fidata: niente immagini né collegamenti cliccabili. */
function SafeMarkdown({ children }: { children: string }) {
  return (
    <div className="md text-sm">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          img: ({ alt }) => <span>{alt}</span>,
          a: ({ children: text, href }) => (
            <span>
              {text} ({href})
            </span>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  )
}

function PreviewInfo({ preview }: { preview: BrowserPagePreview }) {
  const hidden = Object.values(preview.redactions).reduce((a, b) => a + b, 0)
  return (
    <p className="text-slate-500 text-xs">
      Parte il testo della pagina «{preview.title || preview.url}»: {preview.chars.toLocaleString('it-IT')}{' '}
      caratteri
      {preview.truncated ? ' (troncato)' : ''}
      {hidden > 0 ? `, ${hidden} dati personali oscurati` : ''}. Le risposte non salvate si perdono cambiando
      pagina.
    </p>
  )
}

/** Pannello AI del browser: domande sulla pagina aperta e riassunto da salvare in Documenti. */
export function BrowserAiPanel({ tab, onClose }: { tab: BrowserTabState; onClose: () => void }) {
  const toast = useToast()
  const [preview, setPreview] = useState<BrowserPagePreview | null>(null)
  const [previewError, setPreviewError] = useState('')
  const [turns, setTurns] = useState<BrowserAiTurn[]>([])
  const [summary, setSummary] = useState('')
  const [question, setQuestion] = useState('')
  const [busy, setBusy] = useState(false)
  const [engine, setEngine] = useAiEngineChoice('devhub.browser.aiEngine')
  const ready = !tab.loading

  // Nuova pagina: si riparte da zero e si rilegge ciò che partirebbe.
  // biome-ignore lint/correctness/useExhaustiveDependencies: tab.url serve a ripartire quando la pagina cambia
  useEffect(() => {
    setTurns([])
    setSummary('')
    setPreview(null)
    setPreviewError('')
    if (!ready) return
    let cancelled = false
    window.desktop.browser
      .aiPreview(tab.id)
      .then((p) => !cancelled && setPreview(p))
      .catch((e) => !cancelled && setPreviewError(errorText(e)))
    return () => {
      cancelled = true
    }
  }, [tab.id, tab.url, ready])

  const ask = async (e: FormEvent) => {
    e.preventDefault()
    const text = question.trim()
    if (!text || busy) return
    setBusy(true)
    try {
      const r = await window.desktop.browser.ai({
        tabId: tab.id,
        kind: 'ask',
        question: text,
        history: turns,
        engine,
      })
      setTurns((all) => [...all, { role: 'user', text }, { role: 'assistant', text: r.text }])
      setQuestion('')
    } catch (err) {
      toast('error', errorText(err))
    } finally {
      setBusy(false)
    }
  }

  const summarize = async () => {
    setBusy(true)
    try {
      const r = await window.desktop.browser.ai({
        tabId: tab.id,
        kind: 'summarize',
        question: '',
        history: [],
        engine,
      })
      setSummary(r.text)
    } catch (err) {
      toast('error', errorText(err))
    } finally {
      setBusy(false)
    }
  }

  const save = async () => {
    try {
      const title = await window.desktop.browser.aiSave(tab.title, tab.url, summary)
      toast('success', `Riassunto salvato in Documenti come «${title}».`)
    } catch (err) {
      toast('error', errorText(err))
    }
  }

  const canSend = Boolean(preview) && !busy
  return (
    <aside
      aria-label="AI sulla pagina"
      className="flex w-96 shrink-0 flex-col border-slate-800 border-l bg-panel"
    >
      <div className="flex items-center gap-2 border-slate-800 border-b px-3 py-2">
        <h2 className="flex-1 font-semibold text-slate-200 text-sm">AI sulla pagina</h2>
        <button type="button" className={iconBtn} aria-label="Chiudi il pannello AI" onClick={onClose}>
          <X size={14} />
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
        {!ready && <p className="text-slate-400 text-sm">Attendo che la pagina finisca di caricare…</p>}
        {previewError && <p className="text-red-300 text-sm">{previewError}</p>}
        {preview && <PreviewInfo preview={preview} />}
        <AiEngineSwitch engine={engine} onChange={setEngine} />
        <button
          type="button"
          className={`${btnSecondary} w-full`}
          disabled={!canSend}
          onClick={() => void summarize()}
        >
          <FileText size={14} /> Riassumi la pagina
        </button>
        {summary && (
          <section className="space-y-2 border border-slate-800 p-2">
            <SafeMarkdown>{summary}</SafeMarkdown>
            <button type="button" className={btnPrimary} onClick={() => void save()}>
              <Save size={14} /> Salva in Documenti
            </button>
          </section>
        )}
        {turns.map((t, i) =>
          t.role === 'user' ? (
            <p key={i} className="bg-slate-900 px-2 py-1.5 text-slate-200 text-sm">
              {t.text}
            </p>
          ) : (
            <SafeMarkdown key={i}>{t.text}</SafeMarkdown>
          ),
        )}
        {busy && (
          <p className="flex items-center gap-2 text-slate-400 text-sm">
            <Loader2 size={14} className="animate-spin" /> L’AI sta leggendo la pagina…
          </p>
        )}
      </div>
      <form onSubmit={ask} className="flex gap-1 border-slate-800 border-t p-2">
        <input
          className={field}
          aria-label="Domanda sulla pagina"
          placeholder="Chiedi qualcosa su questa pagina…"
          value={question}
          maxLength={2000}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <button
          type="submit"
          className={iconBtn}
          aria-label="Invia la domanda"
          disabled={!canSend || !question.trim()}
        >
          <Send size={16} />
        </button>
      </form>
    </aside>
  )
}
