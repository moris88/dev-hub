import { addDaysToKey, localDateKey, mondayKeyOf } from '@shared/dates'
import { estimateToMarkdown, planFromEstimate } from '@shared/estimate'
import { MANUAL_MODEL } from '@shared/estimate-manual'
import { newId, newProject, nowIso } from '@shared/factories'
import type {
  Attachment,
  Estimate,
  EstimateFile,
  EstimateFileField,
  EstimateInput,
  ExperienceLevel,
  Scope,
} from '@shared/types'
import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import {
  ArrowRight,
  Calculator,
  ClipboardList,
  Download,
  FileText,
  ListChecks,
  Loader2,
  Paperclip,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Undo2,
  Wand2,
} from 'lucide-react'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { AiEngineSwitch } from '../../components/AiEngineSwitch'
import {
  askConfirm,
  Badge,
  btnDanger,
  btnPrimary,
  btnSecondary,
  Confirm,
  Empty,
  field,
  Label,
  ListRow,
  listBox,
  Markdown,
  Modal,
  PageHeader,
  Tabs,
  useToast,
} from '../../components/ui'
import { formatHours } from '../../lib/labels'
import { useAiEngineChoice } from '../../lib/useAiEngineChoice'
import { focusEstimateAtom, settingsAtom, viewAtom } from '../../store/atoms'
import { useWork } from '../../store/work'
import { AnalysesPanel } from './AnalysesPanel'
import { DEFAULT_INPUT } from './defaults'
import { ManualEstimate } from './ManualEstimate'
import { TechStackSelector } from './TechStackSelector'

const FILE_EXTENSIONS = /\.(md|markdown|txt|pdf)$/i
const MAX_ESTIMATE_FILE_BYTES = 10 * 1024 * 1024

/** Allegati (.md, .txt, .pdf) di un campo: il contenuto viene letto dall'AI al momento della stima. */
function ContextFiles({
  ownerId,
  field,
  files,
  onAdd,
  onRemove,
  label = 'Allega .md o .pdf',
}: {
  ownerId: string
  field: EstimateFileField
  files: EstimateFile[]
  onAdd: (added: EstimateFile[]) => void
  onRemove: (file: EstimateFile) => void
  label?: string
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const mine = files.filter((f) => f.field === field)
  const upload = async (list: FileList | null) => {
    setError('')
    const added: EstimateFile[] = []
    for (const file of [...(list ?? [])]) {
      if (!FILE_EXTENSIONS.test(file.name)) {
        setError(`«${file.name}»: sono ammessi solo file .md, .txt e .pdf.`)
        continue
      }
      if (file.size > MAX_ESTIMATE_FILE_BYTES) {
        setError(`«${file.name}» supera il limite di 10 MB.`)
        continue
      }
      try {
        const saved: Attachment = await window.desktop.attachments.addData(
          ownerId,
          file.name,
          new Uint8Array(await file.arrayBuffer()),
        )
        added.push({ ...saved, field })
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Allegato non aggiunto.')
      }
    }
    if (added.length) onAdd(added)
    if (inputRef.current) inputRef.current.value = ''
  }
  return (
    <div className="mt-1.5">
      <input
        ref={inputRef}
        type="file"
        multiple
        hidden
        accept=".md,.markdown,.txt,.pdf"
        aria-label={`${label} (${field})`}
        onChange={(e) => void upload(e.target.files)}
      />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btnSecondary} onClick={() => inputRef.current?.click()}>
          <Paperclip size={14} /> {label}
        </button>
        {mine.map((f) => (
          <span
            key={f.id}
            className="inline-flex items-center gap-1 border border-slate-700 px-2 py-1 text-slate-300 text-xs"
          >
            {f.name}
            <button type="button" aria-label={`Rimuovi ${f.name}`} onClick={() => onRemove(f)}>
              <Trash2 size={12} />
            </button>
          </span>
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-1 text-red-300 text-xs">
          {error}
        </p>
      )}
    </div>
  )
}

export function EstimatorView() {
  const work = useWork()
  const [selectedId, setSelectedId] = useState<string | 'new' | 'manual' | null>(null)
  const [tab, setTab] = useState<'estimates' | 'analyses'>('analyses')
  const [prefill, setPrefill] = useState<{
    name: string
    initial: Partial<EstimateInput>
    key: number
  } | null>(null)
  const [query, setQuery] = useState('')
  const [focusEstimate, setFocusEstimate] = useAtom(focusEstimateAtom)
  useEffect(() => {
    if (!focusEstimate) return
    setSelectedId(focusEstimate)
    setTab('estimates')
    setFocusEstimate(null)
  }, [focusEstimate, setFocusEstimate])
  const estimates = work.estimates
    .filter((e) => !e.deletedAt)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const current = estimates.find((e) => e.id === selectedId)
  const mode: 'new' | 'manual' | 'detail' =
    selectedId === 'manual' ? 'manual' : selectedId === 'new' || !current ? 'new' : 'detail'
  const q = query.trim().toLowerCase()
  const newButtons = (
    <>
      <button
        type="button"
        className={btnPrimary}
        onClick={() => {
          setPrefill(null)
          setSelectedId('new')
        }}
      >
        <Plus size={14} /> Nuova stima
      </button>
      <button type="button" className={btnSecondary} onClick={() => setSelectedId('manual')}>
        <Pencil size={14} /> Stima manuale
      </button>
    </>
  )
  const visible = q ? estimates.filter((e) => e.name.toLowerCase().includes(q)) : estimates

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 px-6 py-5">
      <PageHeader
        title="Stime e Analisi"
        text={
          tab === 'estimates'
            ? "L'AI scompone i requisiti in task con ore e li organizza in sprint settimanali. Puoi anche scrivere la stima a mano."
            : 'Questionario a clic da compilare con il cliente per capire che sviluppo serve. Si salva da solo e diventa un documento o una stima.'
        }
      />
      <Tabs
        label="Stime e Analisi"
        tabs={[
          { id: 'analyses', label: 'Analisi', icon: ClipboardList },
          { id: 'estimates', label: 'Stime', icon: Calculator },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'analyses' ? (
        <article className="min-h-0 flex-1 overflow-y-auto border border-slate-800 p-5">
          <AnalysesPanel
            onEstimate={(name, initial) => {
              setPrefill({ name, initial, key: Date.now() })
              setSelectedId('new')
              setTab('estimates')
            }}
          />
        </article>
      ) : (
        <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-[16rem_1fr]">
          <div className="flex min-h-0 flex-col gap-2">
            <input
              aria-label="Cerca nelle stime"
              placeholder="Cerca nelle stime…"
              className={field}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <ul aria-label="Elenco stime" className={`min-h-0 flex-1 overflow-y-auto ${listBox}`}>
              {estimates.length === 0 && (
                <li className="px-3 py-2 text-slate-500 text-sm">Nessuna stima salvata.</li>
              )}
              {estimates.length > 0 && visible.length === 0 && (
                <li className="px-3 py-2 text-slate-500 text-sm">Nessun risultato.</li>
              )}
              {visible.map((e) => (
                <ListRow
                  key={e.id}
                  active={mode === 'detail' && current?.id === e.id}
                  title={e.name}
                  subtitle={`${e.result.totalHours} h · ${new Date(e.createdAt).toLocaleDateString('it-IT')}${e.appliedSprintIds.length > 0 ? ' · applicata' : ''}`}
                  onSelect={() => setSelectedId(e.id)}
                  deleteLabel="Elimina"
                  onDelete={() => {
                    void askConfirm({
                      title: `Eliminare la stima «${e.name}»?`,
                      text: 'La stima viene eliminata e non si può annullare.',
                      confirmLabel: 'Elimina',
                      danger: true,
                    }).then((ok) => {
                      if (ok) work.removeEstimate(e.id)
                    })
                  }}
                />
              ))}
            </ul>
          </div>
          <article className="relative min-h-0 min-w-0 overflow-y-auto border border-slate-800 p-5">
            {mode === 'detail' && current ? (
              <EstimateDetail
                key={current.id}
                estimate={current}
                actions={newButtons}
                onDeleted={() => setSelectedId(null)}
              />
            ) : (
              <>
                <div className="absolute top-5 right-5 flex gap-2">{newButtons}</div>
                {mode === 'manual' ? (
                  <ManualEstimate onSaved={(id) => setSelectedId(id)} onCancel={() => setSelectedId(null)} />
                ) : (
                  <NewEstimate
                    key={prefill?.key ?? 0}
                    initialName={prefill?.name}
                    initial={prefill?.initial}
                    onCreated={(id) => setSelectedId(id)}
                  />
                )}
              </>
            )}
          </article>
        </div>
      )}
    </div>
  )
}

/* ───────────────────────── Nuova stima ───────────────────────── */

function NewEstimate({
  onCreated,
  initialName = '',
  initial,
}: {
  onCreated: (id: string) => void
  initialName?: string
  initial?: Partial<EstimateInput>
}) {
  const work = useWork()
  const [engine, setEngine] = useAiEngineChoice('devhub.estimate.aiEngine')
  const hasKey = useAtomValue(settingsAtom).ai.hasKey || engine === 'claude-code'
  const setView = useSetAtom(viewAtom)
  const toast = useToast()
  const [name, setName] = useState(initialName)
  const [input, setInput] = useState<EstimateInput>({ ...DEFAULT_INPUT, ...initial })
  const [references, setReferences] = useState<string[]>([])
  // Id della futura stima: gli allegati stanno già in attachments/<id>/ prima della generazione.
  const [draftId] = useState(newId)
  const files = input.files ?? []
  const generated = useRef(false)
  const filesRef = useRef<EstimateFile[]>([])
  filesRef.current = files
  useEffect(
    () => () => {
      // Se si esce senza generare la stima, i file caricati vengono eliminati.
      if (!generated.current && filesRef.current.length)
        void window.desktop.attachments.removeTask(draftId).catch(() => undefined)
    },
    [draftId],
  )
  const addFiles = (added: EstimateFile[]) =>
    setInput((i) => ({ ...i, files: [...(i.files ?? []), ...added] }))
  const removeFile = (file: EstimateFile) => {
    setInput((i) => ({ ...i, files: (i.files ?? []).filter((f) => f.id !== file.id) }))
    void window.desktop.attachments.remove(draftId, file.id).catch(() => undefined)
  }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = <K extends keyof EstimateInput>(k: K, v: EstimateInput[K]) =>
    setInput((i) => ({ ...i, [k]: v }))
  const previous = work.estimates.filter((e) => !e.deletedAt)

  const valid =
    input.techStack.trim() &&
    input.requirements.trim() &&
    (input.projectType === 'new' || input.existingContext.trim())

  const generate = async () => {
    setBusy(true)
    setError('')
    try {
      const refText = previous
        .filter((e) => references.includes(e.id))
        .map((e) => `### ${e.name}\n${estimateToMarkdown(e.name, e.result)}`)
        .join('\n\n')
      const payload = { ...input, previousEstimates: refText, sourceId: draftId }
      const { result, model } = await window.desktop.ai.estimate(payload, engine)
      const at = nowIso()
      generated.current = true
      const estimate: Estimate = {
        id: draftId,
        name:
          name.trim() ||
          `${input.techStack.split(',')[0]?.trim() || 'Stima'} · ${new Date().toLocaleDateString('it-IT')}`,
        projectId: null,
        input: payload,
        result,
        model,
        createdAt: at,
        updatedAt: at,
        appliedSprintIds: [],
        deletedAt: null,
      }
      work.saveEstimate(estimate)
      toast('success', `Stima generata: ${result.totalHours} h in ${result.sprints.length} sprint.`)
      onCreated(estimate.id)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Errore durante la generazione.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <h2 className="font-semibold text-lg">Nuova stima</h2>
      {!hasKey && (
        <div className="border-amber-400 border-l-2 bg-amber-950/30 px-4 py-3 text-amber-100 text-sm">
          Manca la chiave API Anthropic.{' '}
          <button type="button" className="underline" onClick={() => setView('settings')}>
            Inseriscila nelle Impostazioni
          </button>
          .
        </div>
      )}
      <Label text="Nome della stima (facoltativo)">
        <input
          className={field}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="es. Widget ordini Zoho Desk"
        />
      </Label>
      <div className="grid gap-4 sm:grid-cols-3">
        <Label text="Ambito">
          <select
            className={field}
            value={input.scope}
            onChange={(e) => set('scope', e.target.value as Scope)}
          >
            <option>Frontend</option>
            <option>Backend</option>
            <option>Full-stack</option>
          </select>
        </Label>
        <Label text="Tipo di progetto">
          <select
            className={field}
            value={input.projectType}
            onChange={(e) => set('projectType', e.target.value as EstimateInput['projectType'])}
          >
            <option value="new">Nuovo (greenfield)</option>
            <option value="existing">Evolutivo su codice esistente</option>
          </select>
        </Label>
        <Label text="Esperienza del team">
          <select
            className={field}
            value={input.experienceLevel}
            onChange={(e) => set('experienceLevel', e.target.value as ExperienceLevel)}
          >
            <option value="beginner">Junior (+20%)</option>
            <option value="intermediate">Intermedio</option>
            <option value="experienced">Senior (−20%)</option>
          </select>
        </Label>
      </div>
      <TechStackSelector scope={input.scope} value={input.techStack} onChange={(v) => set('techStack', v)} />
      {input.projectType === 'existing' && (
        <Label text="Contesto del progetto esistente (architettura, stack, vincoli)">
          <textarea
            className={`${field} resize-y`}
            rows={3}
            value={input.existingContext}
            onChange={(e) => set('existingContext', e.target.value)}
            placeholder="es. Widget React 18 + Vite embeddato in Zoho Desk; API REST interne; autenticazione OAuth già presente…"
          />
          <ContextFiles
            ownerId={draftId}
            field="existingContext"
            files={files}
            onAdd={addFiles}
            onRemove={removeFile}
          />
        </Label>
      )}
      <Label text="Requisiti funzionali e tecnici">
        <textarea
          className={`${field} resize-y`}
          rows={9}
          value={input.requirements}
          onChange={(e) => set('requirements', e.target.value)}
          placeholder="Descrivi cosa va realizzato, le integrazioni, i vincoli…"
        />
        <ContextFiles
          ownerId={draftId}
          field="requirements"
          files={files}
          onAdd={addFiles}
          onRemove={removeFile}
        />
      </Label>
      <Label text="Note aggiuntive">
        <textarea
          className={`${field} resize-y`}
          rows={2}
          value={input.notes}
          onChange={(e) => set('notes', e.target.value)}
          placeholder="es. Consegna entro fine mese, design già approvato, nessun backend da sviluppare…"
        />
        <ContextFiles ownerId={draftId} field="notes" files={files} onAdd={addFiles} onRemove={removeFile} />
      </Label>
      <div className="grid gap-4 sm:grid-cols-3">
        {(
          [
            ['testingEnabled', 'testingPercentage', 'Testing (max % ore)', 'es. 15'],
            ['bufferEnabled', 'bufferPercentage', 'Buffer imprevisti %', 'es. 20'],
            ['changeRequestEnabled', 'changeRequestPercentage', 'Richieste di modifica %', 'es. 10'],
          ] as const
        ).map(([flag, key, label, placeholder]) => {
          const on = input[flag] !== false
          return (
            <div key={key} className="space-y-2 border border-slate-800 p-3">
              <label className="flex items-center gap-2 font-medium text-slate-300 text-sm">
                <input type="checkbox" checked={on} onChange={(e) => set(flag, e.target.checked)} />
                Includi {label.split(' (')[0]?.split(' %')[0]?.toLowerCase()}
              </label>
              <Label text={label}>
                <input
                  type="number"
                  min={0}
                  max={100}
                  className={field}
                  disabled={!on}
                  placeholder={placeholder}
                  value={input[key]}
                  onChange={(e) => set(key, Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
                />
              </Label>
            </div>
          )
        })}
      </div>
      <Label text="Percentuale di AI nel progetto (riduce le ore di sviluppo)">
        <input
          type="number"
          min={0}
          max={100}
          className={`${field} max-w-48`}
          placeholder="es. 20"
          value={input.aiPercentage ?? 20}
          onChange={(e) => set('aiPercentage', Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
        />
      </Label>
      <fieldset className="border border-slate-800 p-3">
        <legend className="px-1 font-medium text-slate-400 text-xs">
          Stima precedente molto simile (PDF o Markdown)
        </legend>
        <p className="text-slate-500 text-xs">
          L'AI parte da quella stima, riprende gli stessi task e le stesse ore e le unisce alle differenze dei
          requisiti attuali.
        </p>
        <ContextFiles
          ownerId={draftId}
          field="similarEstimate"
          files={files}
          onAdd={addFiles}
          onRemove={removeFile}
          label="Allega la stima precedente"
        />
      </fieldset>
      {previous.length > 0 && (
        <fieldset className="border border-slate-800 p-3">
          <legend className="px-1 font-medium text-slate-400 text-xs">
            Stime precedenti da usare come riferimento
          </legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {previous.map((e) => (
              <label key={e.id} className="flex items-center gap-2 text-slate-300 text-sm">
                <input
                  type="checkbox"
                  checked={references.includes(e.id)}
                  onChange={() =>
                    setReferences((r) => (r.includes(e.id) ? r.filter((x) => x !== e.id) : [...r, e.id]))
                  }
                />
                {e.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {error && (
        <p role="alert" className="border-red-500 border-l-2 bg-red-950/30 px-4 py-3 text-red-200 text-sm">
          {error}
        </p>
      )}
      <button
        type="button"
        className={btnPrimary}
        disabled={!valid || busy || !hasKey}
        onClick={() => void generate()}
      >
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
        {busy ? 'Sto stimando… (può richiedere un minuto)' : 'Genera stima'}
      </button>
      <AiEngineSwitch engine={engine} onChange={setEngine} />
    </div>
  )
}

/* ───────────────────────── Dettaglio stima ───────────────────────── */

function EstimateDetail({
  estimate,
  actions,
  onDeleted,
}: {
  estimate: Estimate
  actions: ReactNode
  onDeleted: () => void
}) {
  const work = useWork()
  const toast = useToast()
  const setView = useSetAtom(viewAtom)
  const [tab, setTab] = useState<'doc' | 'tasks'>('doc')
  const [applying, setApplying] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [editing, setEditing] = useState(false)
  const printRef = useRef<HTMLDivElement>(null)
  const [pdfBusy, setPdfBusy] = useState(false)
  const markdown = useMemo(() => estimateToMarkdown(estimate.name, estimate.result), [estimate])
  const r = estimate.result
  const byId = new Map(r.tasks.map((t) => [t.id, t]))

  const exportPdf = async () => {
    if (!printRef.current) return
    setPdfBusy(true)
    try {
      const { default: html2pdf } = await import('html2pdf.js')
      await html2pdf()
        .set({
          filename: `${estimate.name.replace(/[^\w\- ]+/g, '').trim() || 'stima'}.pdf`,
          margin: [8, 8, 8, 8],
          image: { type: 'jpeg', quality: 0.98 },
          html2canvas: { backgroundColor: '#ffffff', scale: 2, windowWidth: 794 },
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        })
        .from(printRef.current)
        .save()
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Esportazione PDF non riuscita.')
    } finally {
      setPdfBusy(false)
    }
  }

  if (editing)
    return (
      <ManualEstimate
        estimate={estimate}
        onSaved={() => setEditing(false)}
        onCancel={() => setEditing(false)}
      />
    )

  return (
    <div className="space-y-4">
      <PageHeader
        title={estimate.name}
        text={`${new Date(estimate.createdAt).toLocaleString('it-IT')} · ${estimate.model === MANUAL_MODEL ? 'stima manuale' : `modello ${estimate.model}`}`}
      >
        {actions}
        <button type="button" className={btnPrimary} onClick={() => setApplying(true)}>
          <ListChecks size={16} />{' '}
          {estimate.appliedSprintIds.length ? 'Applica di nuovo' : 'Crea sprint e task'}
        </button>
        <button type="button" className={btnSecondary} onClick={() => setEditing(true)}>
          <Pencil size={15} /> Modifica
        </button>
        <button
          type="button"
          className={btnSecondary}
          onClick={() =>
            void window.desktop.files
              .saveText(`${estimate.name}.md`, markdown, 'Markdown', 'md')
              .then((ok) => ok && toast('success', 'Markdown esportato.'))
          }
        >
          <FileText size={15} /> Markdown
        </button>
        <button type="button" className={btnSecondary} disabled={pdfBusy} onClick={() => void exportPdf()}>
          {pdfBusy ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} PDF
        </button>
        <button
          type="button"
          className={btnDanger}
          onClick={() => setDeleting(true)}
          aria-label="Elimina stima"
        >
          <Trash2 size={15} />
        </button>
      </PageHeader>
      <div className="grid grid-cols-2 gap-px bg-slate-800 sm:grid-cols-4">
        {[
          ['Totale', `${r.totalHours} h`],
          ['Giornate', `${r.totalDays} gg`],
          ['Task', String(r.tasks.length)],
          ['Sprint', String(r.sprints.length)],
        ].map(([label, value]) => (
          <div key={label} className="bg-panel px-4 py-3">
            <p className="font-semibold text-[11px] text-slate-500 uppercase">{label}</p>
            <p className="mt-1 font-bold text-lg tabular-nums">{value}</p>
          </div>
        ))}
      </div>
      {estimate.appliedSprintIds.length > 0 && (
        <p className="flex items-center gap-2 text-emerald-300 text-sm">
          <ArrowRight size={14} /> Applicata: {estimate.appliedSprintIds.length} sprint creati.
          <button type="button" className="underline" onClick={() => setView('work')}>
            Vai a progetti e task
          </button>
        </p>
      )}
      <RefinePanel estimate={estimate} />
      <Tabs
        inline
        label="Sezioni della stima"
        tabs={[
          { id: 'doc', icon: FileText, label: 'Documento' },
          { id: 'tasks', icon: ListChecks, label: 'Task e sprint' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'doc' ? (
        <Markdown>{markdown}</Markdown>
      ) : (
        <div className="space-y-5">
          {r.sprints.map((s, i) => (
            <section key={`${s.name}-${i}`} className="border border-slate-800">
              <header className="border-slate-800 border-b bg-panel px-4 py-3">
                <h3 className="font-semibold text-sm">
                  Sprint {i + 1}: {s.name}
                </h3>
                <p className="mt-0.5 text-slate-400 text-xs">
                  Settimana {s.weekNumber}
                  {s.durationWeeks > 1 ? `–${s.weekNumber + s.durationWeeks - 1}` : ''} · {s.goal}
                </p>
              </header>
              <ul className="divide-y divide-slate-800">
                {s.taskIds.map((id) => {
                  const t = byId.get(id)
                  if (!t) return null
                  return (
                    <li key={id} className="flex items-center gap-3 px-4 py-2 text-sm">
                      <span className="min-w-0 flex-1 truncate">{t.title}</span>
                      {t.area && <Badge>{t.area}</Badge>}
                      <span className="w-14 text-right text-slate-400 tabular-nums">{t.hours} h</span>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
          {r.sprints.length === 0 && <Empty>Questa stima non ha sprint.</Empty>}
        </div>
      )}
      {/* Contenuto fuori schermo usato solo per generare il PDF (sfondo bianco). */}
      <div style={{ position: 'fixed', left: -10000, top: 0, width: 794 }} aria-hidden>
        <div ref={printRef}>
          <Markdown className="md-print">{markdown}</Markdown>
        </div>
      </div>
      {applying && <ApplyEstimate estimate={estimate} onClose={() => setApplying(false)} />}
      {deleting && (
        <Confirm
          danger
          title="Elimina stima"
          confirmLabel="Sposta nel cestino"
          text={`«${estimate.name}» finirà nel cestino. Gli sprint e i task già creati non vengono toccati.`}
          onConfirm={() => {
            work.removeEstimate(estimate.id)
            onDeleted()
          }}
          onClose={() => setDeleting(false)}
        />
      )}
    </div>
  )
}

/** Modifica della stima con un prompt: l'AI restituisce la stima aggiornata, annullabile. */
function RefinePanel({ estimate }: { estimate: Estimate }) {
  const work = useWork()
  const toast = useToast()
  const [engine, setEngine] = useAiEngineChoice('devhub.estimate.aiEngine')
  const hasKey = useAtomValue(settingsAtom).ai.hasKey || engine === 'claude-code'
  const [instruction, setInstruction] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const examples = [
    'Aggiungi un task per i test end-to-end',
    'Riduci del 20% le ore del frontend',
    'Dividi il lavoro in 3 sprint più bilanciati',
    'Aggiungi i rischi legati alle API di terze parti',
  ]

  const apply = async () => {
    setBusy(true)
    setError('')
    try {
      const { result, model } = await window.desktop.ai.refineEstimate(
        {
          result: estimate.result,
          instruction,
          requirements: estimate.input.requirements,
          techStack: estimate.input.techStack,
        },
        engine,
      )
      work.saveEstimate({
        ...estimate,
        result,
        model,
        previousResult: estimate.result,
        revisions: [
          ...(estimate.revisions ?? []),
          { at: new Date().toISOString(), instruction: instruction.trim() },
        ],
      })
      setInstruction('')
      toast('success', "Stima aggiornata. Puoi annullare l'ultima modifica.")
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Modifica non riuscita.')
    } finally {
      setBusy(false)
    }
  }

  const undo = () => {
    if (!estimate.previousResult) return
    work.saveEstimate({
      ...estimate,
      result: estimate.previousResult,
      previousResult: null,
      revisions: (estimate.revisions ?? []).slice(0, -1),
    })
    toast('info', 'Ultima modifica annullata.')
  }

  return (
    <section aria-label="Modifica con AI" className="space-y-2 border border-slate-800 bg-panel p-4">
      <h3 className="flex items-center gap-2 font-semibold text-sm">
        <Wand2 size={15} /> Modifica con AI
      </h3>
      <textarea
        className={`${field} min-h-20 resize-y`}
        value={instruction}
        disabled={busy}
        placeholder="Descrivi cosa cambiare: es. «aggiungi un task per le notifiche e porta il backend a 3 giorni»"
        onChange={(e) => setInstruction(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && instruction.trim() && hasKey && !busy)
            void apply()
        }}
      />
      <div className="flex flex-wrap gap-1.5">
        {examples.map((example) => (
          <button
            key={example}
            type="button"
            disabled={busy}
            onClick={() => setInstruction(example)}
            className="border border-slate-700 px-2 py-0.5 text-slate-400 text-xs hover:border-slate-500 hover:text-white disabled:opacity-40"
          >
            {example}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="border-red-500 border-l-2 bg-red-950/30 px-3 py-2 text-red-200 text-sm">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={btnPrimary}
          disabled={busy || !instruction.trim() || !hasKey}
          title={hasKey ? 'Ctrl+Invio' : 'Inserisci la chiave API Anthropic nelle Impostazioni'}
          onClick={() => void apply()}
        >
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
          {busy ? 'Aggiorno la stima…' : 'Applica la modifica'}
        </button>
        <AiEngineSwitch engine={engine} onChange={setEngine} />
        {estimate.previousResult && (
          <button type="button" className={btnSecondary} disabled={busy} onClick={undo}>
            <Undo2 size={15} /> Annulla l'ultima modifica
          </button>
        )}
        <span className="text-slate-500 text-xs">
          L'AI riscrive tutta la stima; le modifiche precedenti restano.
        </span>
      </div>
      {estimate.appliedSprintIds.length > 0 && (
        <p className="text-amber-300 text-xs">
          Sprint e task già creati non cambiano: dopo la modifica usa «Applica di nuovo».
        </p>
      )}
      {(estimate.revisions?.length ?? 0) > 0 && (
        <details className="text-slate-400 text-xs">
          <summary className="cursor-pointer select-none hover:text-slate-200">
            Modifiche fatte ({estimate.revisions?.length})
          </summary>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5">
            {estimate.revisions?.map((rev) => (
              <li key={rev.at}>
                {rev.instruction}{' '}
                <span className="text-slate-600">· {new Date(rev.at).toLocaleString('it-IT')}</span>
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  )
}

/* ─────────────────── Stima → progetto, sprint e task ─────────────────── */

function ApplyEstimate({ estimate, onClose }: { estimate: Estimate; onClose: () => void }) {
  const work = useWork()
  const toast = useToast()
  const setView = useSetAtom(viewAtom)
  const projects = work.projects.filter((p) => !p.deletedAt && p.status !== 'archived')
  const [projectId, setProjectId] = useState<string>(estimate.projectId ?? 'new')
  const [projectName, setProjectName] = useState(estimate.name)
  // il progetto nuovo nasce da questa stima; per uno esistente si sceglie
  const [fromEstimate, setFromEstimate] = useState(true)
  const nextMonday = addDaysToKey(mondayKeyOf(localDateKey()), 7)
  const [startDate, setStartDate] = useState(nextMonday)
  const asMonday = mondayKeyOf(startDate)
  const preview = useMemo(
    () => planFromEstimate(estimate, { projectId: 'preview', startDate: asMonday }),
    [estimate, asMonday],
  )
  const hours = preview.tasks.reduce((sum, t) => sum + (t.estimateMinutes ?? 0), 0)

  const apply = () => {
    let targetId = projectId
    if (projectId === 'new') {
      const project = newProject({
        name: projectName.trim() || estimate.name,
        description: estimate.result.objective,
        estimateId: fromEstimate ? estimate.id : null,
      })
      work.saveProject(project)
      targetId = project.id
    } else {
      const existing = projects.find((p) => p.id === projectId)
      if (existing) work.saveProject({ ...existing, estimateId: fromEstimate ? estimate.id : null })
    }
    const { sprints, tasks } = planFromEstimate(estimate, { projectId: targetId, startDate: asMonday })
    work.addSprints(sprints)
    work.addTasks(tasks)
    work.saveEstimate({
      ...estimate,
      projectId: targetId,
      appliedSprintIds: [...estimate.appliedSprintIds, ...sprints.map((s) => s.id)],
    })
    toast('success', `Creati ${sprints.length} sprint e ${tasks.length} task.`)
    onClose()
    setView('work')
  }

  return (
    <Modal
      title="Crea sprint e task dalla stima"
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btnSecondary} onClick={onClose}>
            Annulla
          </button>
          <button
            type="button"
            className={btnPrimary}
            disabled={projectId === 'new' && !projectName.trim()}
            onClick={apply}
          >
            Crea
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Label text="Progetto">
          <select className={field} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="new">Nuovo progetto…</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Label>
        {projectId === 'new' && (
          <Label text="Nome del nuovo progetto">
            <input
              className={field}
              value={projectName}
              placeholder="es. Widget ordini Zoho Desk"
              onChange={(e) => setProjectName(e.target.value)}
            />
          </Label>
        )}
        <label className="flex items-center gap-2 text-slate-300 text-sm">
          <input type="checkbox" checked={fromEstimate} onChange={(e) => setFromEstimate(e.target.checked)} />
          Il progetto arriva da questa stima
        </label>
        <Label text="Inizio della prima settimana">
          <input
            type="date"
            className={field}
            value={startDate}
            onChange={(e) => e.target.value && setStartDate(e.target.value)}
          />
          {asMonday !== startDate && (
            <p className="mt-1 text-slate-500 text-xs">
              Gli sprint partono dal lunedì: {new Date(`${asMonday}T00:00`).toLocaleDateString('it-IT')}.
            </p>
          )}
        </Label>
        <div className="border border-slate-800 bg-slate-950/50 p-3 text-sm">
          <p>
            Verranno creati <b>{preview.sprints.length} sprint</b> e <b>{preview.tasks.length} task</b> (
            {formatHours(hours)}).
          </p>
          <ul className="mt-2 space-y-1 text-slate-400 text-xs">
            {preview.sprints.map((s) => (
              <li key={s.id}>
                {s.name}: {new Date(`${s.startDate}T00:00`).toLocaleDateString('it-IT')} →{' '}
                {new Date(`${s.dueDate}T00:00`).toLocaleDateString('it-IT')} ·{' '}
                {preview.tasks.filter((t) => t.sprintId === s.id).length} task
              </li>
            ))}
          </ul>
          <p className="mt-2 text-slate-500 text-xs">
            Il primo sprint nasce attivo (i suoi task entrano nel piano settimanale); gli altri in planning.
          </p>
        </div>
      </div>
    </Modal>
  )
}
