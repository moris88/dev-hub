import { unifiedDiff } from '@shared/planning/diff'
import { SLIDE_AI_MAX_CHARS, type SlideAiKind, type SlideAiResult } from '@shared/slide-ai'
import { slideFileName } from '@shared/slides'
import { ClipboardCheck, FilePlus2, Pencil } from 'lucide-react'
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

const LEVEL_LABEL = { info: 'Suggerimento', warning: 'Da controllare', error: 'Errore' } as const

interface Props {
  folder: string
  markdown: string
  /** Sostituisce il testo dell'editor con la proposta (senza salvare: lo fa l'utente). */
  onApply: (markdown: string) => void
  onOpenSlide: (index: number) => void
  /** Il nuovo file è stato creato nella cartella di lavoro: `rel` è il suo percorso. */
  onCreated: (rel: string) => void
}

/** Pannello AI: revisione, modifica o creazione di una presentazione. Nulla viene scritto senza conferma. */
export function SlideAiPanel({ folder, markdown, onApply, onOpenSlide, onCreated }: Props) {
  const toast = useToast()
  const [kind, setKind] = useState<SlideAiKind>('review')
  const [hint, setHint] = useState('')
  const [topic, setTopic] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<SlideAiResult | null>(null)

  const tooLong = kind !== 'create' && markdown.length > SLIDE_AI_MAX_CHARS

  const run = async () => {
    setBusy(true)
    setResult(null)
    try {
      setResult(
        await window.desktop.slides.ai({
          kind,
          markdown: kind === 'create' ? undefined : markdown,
          topic: kind === 'create' ? topic.trim() : undefined,
          hint: hint.trim() || undefined,
        }),
      )
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const createFile = async (next: Extract<SlideAiResult, { kind: 'create' | 'edit' }>) => {
    try {
      const rel = await window.desktop.ide.create(folder, '', slideFileName(topic), 'file')
      await window.desktop.ide.save(folder, rel, next.markdown, '')
      setResult(null)
      onCreated(rel)
      toast('success', 'Presentazione creata.')
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  return (
    <section aria-label="Assistente AI" className="space-y-3">
      <Tabs<SlideAiKind>
        inline
        label="Operazione AI"
        value={kind}
        onChange={(next) => {
          setKind(next)
          setResult(null)
        }}
        tabs={[
          { id: 'review', icon: ClipboardCheck, label: 'Revisiona' },
          { id: 'edit', icon: Pencil, label: 'Modifica' },
          { id: 'create', icon: FilePlus2, label: 'Crea nuova' },
        ]}
      />

      {kind === 'create' && (
        <Label text="Argomento della presentazione">
          <input
            className={field}
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Es. Migrazione del backend a Lambda: cosa cambia per il team"
          />
        </Label>
      )}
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
        disabled={busy || tooLong || (kind === 'create' ? !topic.trim() : !markdown.trim())}
        onClick={() => void run()}
      >
        {busy
          ? 'Lavoro…'
          : kind === 'review'
            ? 'Revisiona con AI'
            : kind === 'edit'
              ? 'Proponi modifiche'
              : 'Crea con AI'}
      </button>

      {result && (
        <Result
          result={result}
          onApply={onApply}
          onOpenSlide={onOpenSlide}
          onCreate={createFile}
          current={markdown}
        />
      )}
      {!result && !busy && kind === 'review' && <Empty>Nessuna revisione in corso.</Empty>}
    </section>
  )
}

function Result({
  result,
  current,
  onApply,
  onOpenSlide,
  onCreate,
}: {
  result: SlideAiResult
  current: string
  onApply: (markdown: string) => void
  onOpenSlide: (index: number) => void
  onCreate: (result: Extract<SlideAiResult, { kind: 'create' | 'edit' }>) => Promise<void>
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

      {result.kind === 'create' && (
        <>
          <pre className="max-h-72 overflow-auto border border-slate-800 bg-canvas p-3 font-mono text-slate-200 text-xs">
            {result.markdown}
          </pre>
          <div className="flex gap-2">
            <button type="button" className={btnPrimary} onClick={() => void onCreate(result)}>
              Salva come nuovo file
            </button>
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
