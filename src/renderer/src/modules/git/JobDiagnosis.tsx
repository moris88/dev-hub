import type { Diagnosis, ExplainInput, ExplainPreview } from '@shared/git-actions-ai'
import { Loader2, Send, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { btnPrimary, btnSecondary, iconBtn } from '../../components/ui'
import { cleanError } from './HistoryTab'

/** Perché un job è fallito: prima si vede cosa parte, poi la spiegazione dell'AI. */
export function JobDiagnosis({
  repoId,
  jobName,
  input,
  onClose,
}: {
  repoId: string
  jobName: string
  input: ExplainInput
  onClose: () => void
}) {
  const [preview, setPreview] = useState<ExplainPreview | null>(null)
  const [result, setResult] = useState<Diagnosis | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  /** Data della diagnosi salvata mostrata ora; vuota se è appena arrivata dall'AI. */
  const [savedAt, setSavedAt] = useState('')
  const { runId, jobId, workflowFile } = input

  // la diagnosi già salvata si mostra subito, senza chiamare l'AI
  useEffect(() => {
    let live = true
    window.desktop.git.github.actions
      .diagnosis(repoId, jobId)
      .then((d) => {
        if (live && d) {
          setResult(d)
          setSavedAt(d.updatedAt)
        }
      })
      .catch((e) => live && setError(cleanError(e)))
    return () => {
      live = false
    }
  }, [repoId, jobId])

  useEffect(() => {
    let live = true
    window.desktop.git.github.actions
      .explainPreview(repoId, { runId, jobId, workflowFile })
      .then((p) => live && setPreview(p))
      .catch((e) => live && setError(cleanError(e)))
    return () => {
      live = false
    }
  }, [repoId, runId, jobId, workflowFile])

  const send = async () => {
    setBusy(true)
    setError('')
    try {
      setResult(await window.desktop.git.github.actions.explain(repoId, { runId, jobId, workflowFile }))
      setSavedAt('')
    } catch (e) {
      setError(cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section
      aria-label={`Diagnosi di ${jobName}`}
      className="space-y-2 border border-emerald-700 p-3 text-sm"
    >
      <div className="flex items-center gap-2">
        <span className="font-medium text-slate-100">Perché è fallito «{jobName}»</span>
        <button
          type="button"
          className={`${iconBtn} ml-auto`}
          aria-label="Chiudi la diagnosi"
          onClick={onClose}
        >
          <X size={14} />
        </button>
      </div>
      {error && (
        <p role="alert" className="text-red-300">
          {error}
        </p>
      )}
      {!preview ? (
        !error && <p className="text-slate-500">Preparo l’estratto del log…</p>
      ) : !result ? (
        <>
          <p className="text-slate-300">
            All’AI vanno {preview.logLines} righe del log, i nomi dei passi
            {preview.workflowIncluded ? ' e il file del workflow' : ''}.
            {preview.omitted > 0 && ` Righe omesse perché contengono possibili segreti: ${preview.omitted}.`}
          </p>
          <details>
            <summary className="cursor-pointer text-slate-400">Vedi il testo che parte</summary>
            <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap border border-slate-800 bg-slate-950 p-2 font-mono text-slate-300 text-xs">
              {preview.payload}
            </pre>
          </details>
          <button type="button" className={btnPrimary} disabled={busy} onClick={() => void send()}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Invia all’AI
          </button>
        </>
      ) : (
        <div className="md space-y-3 text-slate-200">
          {(
            [
              ['Cosa è successo', result.summary],
              ['Causa', result.cause],
              ['Come risolvere', result.fix],
            ] as const
          )
            .filter(([, body]) => body)
            .map(([title, body]) => (
              <div key={title} className="space-y-1">
                <h3 className="font-semibold text-slate-100">{title}</h3>
                {/* la risposta nasce da un log non fidato: niente immagini né collegamenti */}
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    img: ({ alt }) => <span>{alt}</span>,
                    a: ({ children, href }) => (
                      <span>
                        {children} ({href})
                      </span>
                    ),
                  }}
                >
                  {body}
                </ReactMarkdown>
              </div>
            ))}
          {savedAt && (
            <p className="text-slate-500 text-xs">
              Diagnosi salvata il {new Date(savedAt).toLocaleString('it-IT')}.
            </p>
          )}
          <button
            type="button"
            className={btnSecondary}
            disabled={busy}
            onClick={() => {
              setResult(null)
              setSavedAt('')
            }}
          >
            Chiedi di nuovo all’AI
          </button>
        </div>
      )}
    </section>
  )
}
