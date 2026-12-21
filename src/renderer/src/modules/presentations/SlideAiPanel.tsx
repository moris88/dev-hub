import { unifiedDiff } from '@shared/planning/diff'
import { SLIDE_AI_MAX_CHARS, type SlideAiResult } from '@shared/slide-ai'
import { ClipboardCheck, Pencil } from 'lucide-react'
import { useState } from 'react'
import {
  btnPrimary,
  diffTone,
  Empty,
  field,
  Label,
  ListRow,
  listBox,
  Tabs,
  useToast,
} from '../../components/ui'
import { cleanError } from '../git/HistoryTab'

type AiTab = 'review' | 'edit'

const LEVEL_LABEL = { info: 'Suggerimento', warning: 'Da controllare', error: 'Errore' } as const

interface Props {
  markdown: string
  /** Sostituisce il testo dell'editor con la proposta (senza salvare: lo fa l'utente). */
  onApply: (markdown: string) => void
  onOpenSlide: (index: number) => void
}

/** Pannello AI: revisione o modifica della presentazione aperta. Nulla viene scritto senza conferma. */
export function SlideAiPanel({ markdown, onApply, onOpenSlide }: Props) {
  const toast = useToast()
  const [kind, setKind] = useState<AiTab>('review')
  const [hint, setHint] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<SlideAiResult | null>(null)

  const tooLong = markdown.length > SLIDE_AI_MAX_CHARS

  const run = async () => {
    setBusy(true)
    setResult(null)
    try {
      setResult(
        await window.desktop.slides.ai({
          kind,
          markdown,
          hint: hint.trim() || undefined,
        }),
      )
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Assistente AI" className="space-y-3">
      <Tabs<AiTab>
        inline
        label="Operazione AI"
        value={kind}
        onChange={(next) => {
          setKind(next)
          setResult(null)
        }}
        tabs={[
          { id: 'review', icon: ClipboardCheck, label: 'Revisiona' },
          { id: 'edit', icon: Pencil, label: 'Modifica con AI' },
        ]}
      />

      <Label text="Indicazioni (facoltative)">
        <input
          className={field}
          value={hint}
          onChange={(e) => setHint(e.target.value)}
          placeholder={kind === 'review' ? 'Es. pubblico non tecnico' : 'Es. più sintetica, tono informale'}
        />
      </Label>

      {tooLong && (
        <p role="alert" className="text-amber-300 text-sm">
          Presentazione troppo lunga per l’AI (massimo {SLIDE_AI_MAX_CHARS.toLocaleString('it-IT')}{' '}
          caratteri).
        </p>
      )}
      <button
        type="button"
        className={btnPrimary}
        disabled={busy || tooLong || !markdown.trim()}
        onClick={() => void run()}
      >
        {busy ? 'Lavoro…' : kind === 'review' ? 'Revisiona con AI' : 'Proponi modifiche'}
      </button>

      {result && <Result result={result} onApply={onApply} onOpenSlide={onOpenSlide} current={markdown} />}
      {!result && !busy && kind === 'review' && <Empty>Nessuna revisione in corso.</Empty>}
    </section>
  )
}

function Result({
  result,
  current,
  onApply,
  onOpenSlide,
}: {
  result: SlideAiResult
  current: string
  onApply: (markdown: string) => void
  onOpenSlide: (index: number) => void
}) {
  const redacted = Object.values(result.redactions).reduce((sum, n) => sum + n, 0)
  return (
    <div className="space-y-3 border-slate-800 border-t pt-3">
      {result.summary && <p className="text-slate-200 text-sm">{result.summary}</p>}
      {redacted > 0 && (
        <p className="text-slate-500 text-xs">Dati personali oscurati prima dell’invio: {redacted}.</p>
      )}

      {result.kind === 'review' &&
        (result.findings.length === 0 ? (
          <Empty>Nessuna osservazione.</Empty>
        ) : (
          <ul className={listBox}>
            {result.findings.map((f) => (
              <ListRow
                key={`${f.slide}:${f.text}`}
                title={f.text}
                subtitle={`${LEVEL_LABEL[f.level]} · ${f.slide >= 0 ? `slide ${f.slide + 1}` : 'intero file'}`}
                onSelect={f.slide >= 0 ? () => onOpenSlide(f.slide) : undefined}
                wrap
              />
            ))}
          </ul>
        ))}

      {result.kind === 'edit' && (
        <>
          <DiffView before={current} after={result.markdown} />
          <div className="flex gap-2">
            <button type="button" className={btnPrimary} onClick={() => onApply(result.markdown)}>
              Applica nell’editor
            </button>
            <span className="self-center text-slate-500 text-xs">Non salvato finché non premi «Salva».</span>
          </div>
        </>
      )}
    </div>
  )
}

function DiffView({ before, after }: { before: string; after: string }) {
  const diff = unifiedDiff(before, after)
  if (!diff) return <Empty>Nessuna differenza.</Empty>
  return (
    <pre className="max-h-80 overflow-auto border border-slate-800 bg-canvas font-mono text-xs">
      {diff.split('\n').map((line, i) => (
        <span
          key={i}
          className={`block whitespace-pre px-3 ${line.startsWith('+') ? diffTone.add : line.startsWith('-') ? diffTone.del : 'text-slate-400'}`}
        >
          {line || ' '}
        </span>
      ))}
    </pre>
  )
}
