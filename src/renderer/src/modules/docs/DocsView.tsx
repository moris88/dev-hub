import { DOC_AI_LABELS, type DocAiKind } from '@shared/doc-ai'
import { docTitle, parseTags, titleFromMarkdown } from '@shared/documents'
import { REDACTION_LABELS } from '@shared/email/redact'
import { newDoc } from '@shared/factories'
import type { Doc } from '@shared/types'
import { useAtom } from 'jotai'
import {
  Copy,
  FilePlus2,
  FileText,
  FileUp,
  ListChecks,
  Loader2,
  Pencil,
  Save,
  Trash2,
  Wand2,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Badge,
  btnPrimary,
  btnSecondary,
  chip,
  Empty,
  field,
  fieldFixed,
  listItem,
  Markdown,
  PageHeader,
  Tag,
  useToast,
} from '../../components/ui'
import { focusDocAtom } from '../../store/atoms'
import { useDocs } from '../../store/documents'

interface Draft {
  /** Documento esistente in modifica; null = nuovo documento non ancora salvato. */
  id: string | null
  title: string
  tags: string
  content: string
}

interface AiOutcome {
  kind: DocAiKind
  text: string
  redactions: Record<string, number>
  /** Parte del contenuto su cui si è lavorato (null = tutto il testo). */
  range: [number, number] | null
}

const cleanError = (e: unknown): string =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

const fmtDate = (iso: string): string =>
  new Date(iso).toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: 'numeric' })

/** Pulsanti AI: riscrivere meglio o riassumere (la selezione, se c'è, altrimenti tutto il testo). */
function AiBar({
  hasKey,
  busy,
  hint,
  onHint,
  onRun,
  editing,
}: {
  hasKey: boolean
  busy: DocAiKind | null
  hint: string
  onHint: (v: string) => void
  onRun: (kind: DocAiKind) => void
  editing: boolean
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-slate-800 border-b px-3 py-2">
      <button
        type="button"
        className={btnSecondary}
        disabled={!hasKey || busy !== null}
        onClick={() => onRun('rewrite')}
      >
        {busy === 'rewrite' ? <Loader2 size={14} className="animate-spin" /> : <Wand2 size={14} />}{' '}
        {DOC_AI_LABELS.rewrite}
      </button>
      <button
        type="button"
        className={btnSecondary}
        disabled={!hasKey || busy !== null}
        onClick={() => onRun('summarize')}
      >
        {busy === 'summarize' ? <Loader2 size={14} className="animate-spin" /> : <ListChecks size={14} />}{' '}
        {DOC_AI_LABELS.summarize}
      </button>
      <input
        aria-label="Indicazioni per l'AI"
        className={`${fieldFixed} min-w-0 flex-1`}
        placeholder="Indicazioni (facoltative): più formale, max 5 punti…"
        value={hint}
        maxLength={500}
        onChange={(e) => onHint(e.target.value)}
      />
      <span className="text-slate-500 text-xs">
        {hasKey
          ? editing
            ? 'Lavora sul testo selezionato, se c’è.'
            : 'Lavora su tutto il documento.'
          : 'Serve la chiave API (Impostazioni).'}
      </span>
    </div>
  )
}

/** Sezione Documenti: i tuoi documenti Markdown, con modifica, cestino e ricerca. */
export function DocsView() {
  const toast = useToast()
  const { docs, save, trash } = useDocs()
  const [focusDoc, setFocusDoc] = useAtom(focusDocAtom)
  const [selected, setSelected] = useState('')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [query, setQuery] = useState('')
  const [activeTag, setActiveTag] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [hasKey, setHasKey] = useState(true)
  const [aiHint, setAiHint] = useState('')
  const [aiBusy, setAiBusy] = useState<DocAiKind | null>(null)
  const [outcome, setOutcome] = useState<AiOutcome | null>(null)
  const area = useRef<HTMLTextAreaElement>(null)
  const aiRun = useRef(0)

  useEffect(() => {
    void window.desktop.ai.status().then((s) => setHasKey(s.hasKey))
  }, [])

  // Apertura richiesta dalla ricerca globale.
  useEffect(() => {
    if (focusDoc) {
      setSelected(focusDoc)
      setFocusDoc(null)
    }
  }, [focusDoc, setFocusDoc])

  const allTags = useMemo(
    () => [...new Set(docs.flatMap((d) => d.tags))].sort((a, b) => a.localeCompare(b, 'it')),
    [docs],
  )
  // Se il tag attivo non esiste più (documento eliminato o tag rinominato) il filtro si spegne da solo.
  const tagFilter = activeTag && allTags.includes(activeTag) ? activeTag : null
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return docs.filter(
      (d) =>
        (!tagFilter || d.tags.includes(tagFilter)) &&
        (!q ||
          docTitle(d).toLowerCase().includes(q) ||
          d.content.toLowerCase().includes(q) ||
          d.tags.some((t) => t.toLowerCase().includes(q))),
    )
  }, [docs, query, tagFilter])
  const current = docs.find((d) => d.id === selected) ?? (draft ? undefined : visible[0])
  const editing = draft !== null

  // Cambiando documento (o entrando/uscendo dalla modifica) il risultato AI non vale più.
  // biome-ignore lint/correctness/useExhaustiveDependencies: si azzera solo quando cambia il contesto
  useEffect(() => {
    aiRun.current++
    setOutcome(null)
    setAiBusy(null)
  }, [current?.id, editing])

  /** Testo su cui lavora l'AI: la selezione se c'è (solo in modifica), altrimenti tutto. */
  const aiTarget = (): { text: string; range: [number, number] | null } => {
    if (draft) {
      const el = area.current
      const start = el?.selectionStart ?? 0
      const end = el?.selectionEnd ?? 0
      if (el && end > start) return { text: draft.content.slice(start, end), range: [start, end] }
      return { text: draft.content, range: null }
    }
    return { text: current?.content ?? '', range: null }
  }

  const runAi = async (kind: DocAiKind) => {
    const { text, range } = aiTarget()
    if (!text.trim()) {
      toast('error', 'Non c’è nessun testo su cui lavorare.')
      return
    }
    const run = ++aiRun.current
    setAiBusy(kind)
    setOutcome(null)
    try {
      const r = await window.desktop.documents.ai({ kind, text, hint: aiHint })
      if (run === aiRun.current) setOutcome({ kind, text: r.text, redactions: r.redactions, range })
    } catch (e) {
      if (run === aiRun.current) toast('error', cleanError(e))
    } finally {
      if (run === aiRun.current) setAiBusy(null)
    }
  }

  const applyReplace = () => {
    if (!outcome || !draft) return
    const [a, b] = outcome.range ?? [0, draft.content.length]
    setDraft({ ...draft, content: draft.content.slice(0, a) + outcome.text + draft.content.slice(b) })
    setOutcome(null)
  }
  const applyAppend = () => {
    if (!outcome || !draft) return
    const base = draft.content.trimEnd()
    setDraft({ ...draft, content: `${base}${base ? '\n\n' : ''}${outcome.text}\n` })
    setOutcome(null)
  }
  const saveAsNew = async () => {
    if (!outcome || !current) return
    try {
      const prefix = outcome.kind === 'summarize' ? 'Riassunto' : 'Riscrittura'
      const saved = await save(
        newDoc({ title: `${prefix}: ${docTitle(current)}`, content: outcome.text, tags: current.tags }),
      )
      setSelected(saved.id)
      toast('success', 'Salvato come nuovo documento.')
    } catch {
      toast('error', 'Salvataggio non riuscito.')
    }
  }
  const copyOutcome = async () => {
    if (!outcome) return
    try {
      await navigator.clipboard.writeText(outcome.text)
      toast('success', 'Testo copiato.')
    } catch {
      toast('error', 'Copia non riuscita.')
    }
  }

  const startNew = () => {
    setDraft({ id: null, title: '', tags: '', content: '' })
  }
  const startEdit = (d: Doc) =>
    setDraft({ id: d.id, title: d.title, tags: d.tags.join(', '), content: d.content })

  const commit = async () => {
    if (!draft || busy) return
    if (!draft.title.trim() && !draft.content.trim()) {
      toast('error', 'Scrivi almeno un titolo o del contenuto.')
      return
    }
    setBusy(true)
    try {
      const base = draft.id ? docs.find((d) => d.id === draft.id) : undefined
      const saved = await save({
        ...(base ?? newDoc()),
        title: draft.title.trim(),
        content: draft.content,
        tags: parseTags(draft.tags),
      })
      setSelected(saved.id)
      setDraft(null)
    } catch {
      toast('error', 'Salvataggio non riuscito.')
    } finally {
      setBusy(false)
    }
  }

  const remove = async (d: Doc) => {
    try {
      await trash(d)
      setSelected('')
      toast('success', 'Documento spostato nel cestino.')
    } catch {
      toast('error', 'Impossibile eliminare il documento.')
    }
  }

  const importFiles = async () => {
    try {
      const files = await window.desktop.documents.pickFiles()
      let last: Doc | undefined
      for (const f of files)
        last = await save(newDoc({ title: titleFromMarkdown(f.name, f.content), content: f.content }))
      if (last) setSelected(last.id)
      if (files.length)
        toast('success', files.length === 1 ? 'Documento importato.' : `${files.length} documenti importati.`)
    } catch {
      toast('error', 'Importazione non riuscita.')
    }
  }

  const renderOutcome = (inEditor: boolean) => {
    if (!outcome) return null
    const redacted = Object.entries(outcome.redactions)
      .map(([type, n]) => `${n} ${REDACTION_LABELS[type] ?? type}`)
      .join(', ')
    return (
      <section
        aria-label="Risultato dell'AI"
        className="max-h-[45%] space-y-2 overflow-y-auto border-slate-800 border-b bg-slate-900/40 p-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-medium text-sm">
            {outcome.kind === 'summarize' ? 'Riassunto' : 'Testo riscritto'}
            {inEditor && outcome.range ? ' (della selezione)' : ''}
          </p>
          <div className="flex flex-wrap gap-2">
            {inEditor ? (
              <>
                <button type="button" className={btnPrimary} onClick={applyReplace}>
                  {outcome.range ? 'Sostituisci la selezione' : 'Sostituisci il testo'}
                </button>
                <button type="button" className={btnSecondary} onClick={applyAppend}>
                  Aggiungi in fondo
                </button>
              </>
            ) : (
              <button type="button" className={btnPrimary} onClick={() => void saveAsNew()}>
                <FilePlus2 size={14} /> Salva come nuovo documento
              </button>
            )}
            <button type="button" className={btnSecondary} onClick={() => void copyOutcome()}>
              <Copy size={14} /> Copia
            </button>
            <button type="button" className={btnSecondary} onClick={() => setOutcome(null)}>
              <X size={14} /> Scarta
            </button>
          </div>
        </div>
        <div className="border border-slate-800 bg-slate-950 p-3">
          <Markdown>{outcome.text}</Markdown>
        </div>
        {redacted && (
          <p role="status" className="text-slate-500 text-xs">
            Prima dell'invio ad Anthropic ho sostituito con segnaposto: {redacted}. Nel testo restituito i
            valori veri sono stati rimessi.
          </p>
        )}
        {inEditor && (
          <p className="text-slate-500 text-xs">La modifica resta nella bozza: vale solo dopo «Salva».</p>
        )}
      </section>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 px-6 py-5">
      <PageHeader
        title="Documenti"
        text="I tuoi documenti in Markdown. Il backup in una cartella si fa da Impostazioni."
      >
        <button type="button" className={btnSecondary} disabled={editing} onClick={() => void importFiles()}>
          <FileUp size={14} /> Importa .md
        </button>
        <button type="button" className={btnPrimary} disabled={editing} onClick={startNew}>
          <FilePlus2 size={14} /> Nuovo documento
        </button>
      </PageHeader>

      <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-[16rem_1fr]">
        <div className="flex min-h-0 flex-col gap-2">
          <input
            aria-label="Cerca nei documenti"
            placeholder="Cerca nei documenti…"
            className={field}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {allTags.length > 0 && (
            <div role="group" aria-label="Filtra per tag" className="flex flex-wrap gap-1">
              {allTags.map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={tagFilter === t}
                  onClick={() => setActiveTag(tagFilter === t ? null : t)}
                  className={chip(tagFilter === t, true)}
                >
                  {t}
                </button>
              ))}
            </div>
          )}
          {editing && <p className="text-slate-500 text-xs">Salva o annulla per cambiare documento.</p>}
          <nav aria-label="Elenco documenti" className="min-h-0 flex-1 space-y-1 overflow-y-auto">
            {visible.map((d) => (
              <button
                key={d.id}
                type="button"
                disabled={editing}
                onClick={() => setSelected(d.id)}
                className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm disabled:opacity-50 ${listItem(d.id === current?.id && !editing)}`}
              >
                <FileText size={14} className="shrink-0" />
                <span className="min-w-0">
                  <span className="block truncate">{docTitle(d)}</span>
                  <span className="block truncate text-slate-500 text-xs">
                    {fmtDate(d.updatedAt)}
                    {d.tags.length > 0 && ` · ${d.tags.join(', ')}`}
                  </span>
                </span>
              </button>
            ))}
            {docs.length > 0 && visible.length === 0 && (
              <p className="text-slate-500 text-sm">Nessun risultato.</p>
            )}
          </nav>
        </div>

        <article className="flex min-h-0 min-w-0 flex-col border border-slate-800">
          {draft ? (
            <>
              <div className="flex flex-wrap items-center gap-2 border-slate-800 border-b p-3">
                <input
                  aria-label="Titolo del documento"
                  className={`${field} min-w-0 flex-1`}
                  placeholder="Titolo"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                />
                <input
                  aria-label="Tag del documento"
                  className={`${fieldFixed} w-56`}
                  placeholder="Tag separati da virgola"
                  value={draft.tags}
                  onChange={(e) => setDraft({ ...draft, tags: e.target.value })}
                />
                <button type="button" className={btnSecondary} onClick={() => setDraft(null)}>
                  <X size={14} /> Annulla
                </button>
                <button type="button" className={btnPrimary} disabled={busy} onClick={() => void commit()}>
                  <Save size={14} /> Salva
                </button>
              </div>
              <AiBar
                hasKey={hasKey}
                busy={aiBusy}
                hint={aiHint}
                onHint={setAiHint}
                onRun={(k) => void runAi(k)}
                editing
              />
              {outcome && renderOutcome(true)}
              <div className="flex min-h-0 flex-1">
                <textarea
                  ref={area}
                  aria-label="Contenuto Markdown"
                  className="min-h-0 flex-1 resize-none border-0 bg-transparent p-4 font-mono text-sm outline-none"
                  placeholder="Scrivi in Markdown…"
                  value={draft.content}
                  onChange={(e) => setDraft({ ...draft, content: e.target.value })}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                      e.preventDefault()
                      void commit()
                    }
                  }}
                />
              </div>
            </>
          ) : current ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-slate-800 border-b p-3">
                <div className="min-w-0">
                  <h2 className="truncate font-semibold text-lg">{docTitle(current)}</h2>
                  <div className="flex flex-wrap items-center gap-2 text-slate-500 text-xs">
                    <span>Modificato il {fmtDate(current.updatedAt)}</span>
                    {current.tags.map((t) => (
                      <Tag key={t}>{t}</Tag>
                    ))}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button type="button" className={btnSecondary} onClick={() => startEdit(current)}>
                    <Pencil size={14} /> Modifica
                  </button>
                  <button type="button" className={btnSecondary} onClick={() => void remove(current)}>
                    <Trash2 size={14} /> Elimina
                  </button>
                </div>
              </div>
              <AiBar
                hasKey={hasKey}
                busy={aiBusy}
                hint={aiHint}
                onHint={setAiHint}
                onRun={(k) => void runAi(k)}
                editing={false}
              />
              {outcome && renderOutcome(false)}
              <div className="min-h-0 flex-1 overflow-y-auto p-5">
                {current.content.trim() ? (
                  <Markdown>{current.content}</Markdown>
                ) : (
                  <p className="text-slate-500 text-sm">Documento vuoto.</p>
                )}
              </div>
            </>
          ) : (
            <div className="p-5">
              <Empty>
                {docs.length === 0
                  ? 'Nessun documento: crea il primo con «Nuovo documento» oppure importa dei file .md.'
                  : 'Seleziona un documento dall’elenco.'}
              </Empty>
            </div>
          )}
        </article>
      </div>
    </div>
  )
}
