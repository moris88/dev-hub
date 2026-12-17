import { DOC_AI_LABELS, type DocAiKind } from '@shared/doc-ai'
import { type DocFolderFilter, docMatchesFolder } from '@shared/doc-folders'
import { docTitle, parseTags, titleFromMarkdown } from '@shared/documents'
import { REDACTION_LABELS } from '@shared/email/redact'
import { newDoc, newId } from '@shared/factories'
import { matchesShortcut } from '@shared/shortcuts'
import { hasTag, matchesSearch } from '@shared/tags'
import type { Doc } from '@shared/types'
import { useAtom } from 'jotai'
import {
  Copy,
  FileDown,
  FilePlus2,
  FileUp,
  ImagePlus,
  ListChecks,
  Loader2,
  Pencil,
  Save,
  Trash2,
  Wand2,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { TagFilter, useTagFilter } from '../../components/tags'
import {
  btnPrimary,
  btnSecondary,
  confirmTrash,
  Empty,
  field,
  fieldFixed,
  ListRow,
  listBox,
  Markdown,
  PageHeader,
  Tag,
  useToast,
} from '../../components/ui'
import { useAiEngine } from '../../lib/useAiEngine'
import { useShortcuts } from '../../lib/useShortcuts'
import { focusDocAtom } from '../../store/atoms'
import { useDocFolders } from '../../store/documentFolders'
import { useDocs } from '../../store/documents'
import { DocFolders } from './DocFolders'
import { docToHtml } from './docPdf'
import { type DocImagesDraft, useDocImages } from './useDocImages'

interface Draft extends DocImagesDraft {
  /** Documento esistente in modifica; null = nuovo documento non ancora salvato. */
  id: string | null
  title: string
  tags: string
  content: string
  /** Cartella del documento (null = senza cartella). */
  folderId: string | null
}

interface AiOutcome {
  kind: DocAiKind
  text: string
  redactions: Record<string, number>
  /** Parte del contenuto su cui si è lavorato (null = tutto il testo). */
  range: [number, number] | null
  /** Il documento nuovo che si crea solo se lo chiedi: titolo, contenuto (con la selezione sostituita) e tag. */
  proposal: { title: string; content: string; tags: string[] }
}

const cleanError = (e: unknown): string =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

const fmtDate = (iso: string): string =>
  new Date(iso).toLocaleDateString('it-IT', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })

/** Pulsanti AI: riscrivere meglio o riassumere (la selezione, se c'è, altrimenti tutto il testo). */
function AiBar({
  hasKey,
  busy,
  onRun,
}: {
  hasKey: boolean
  busy: DocAiKind | null
  onRun: (kind: DocAiKind) => void
}) {
  const engine = useAiEngine()
  const canAi = hasKey || engine === 'claude-code'
  return (
    <div className="flex flex-wrap items-center gap-2 border-slate-800 border-b px-3 py-2">
      <button
        type="button"
        className={btnSecondary}
        disabled={!canAi || busy !== null}
        onClick={() => onRun('rewrite')}
      >
        {busy === 'rewrite' ? <Loader2 size={14} className="animate-spin" /> : <Wand2 size={14} />}{' '}
        {DOC_AI_LABELS.rewrite}
      </button>
      <button
        type="button"
        className={btnSecondary}
        disabled={!canAi || busy !== null}
        onClick={() => onRun('summarize')}
      >
        {busy === 'summarize' ? <Loader2 size={14} className="animate-spin" /> : <ListChecks size={14} />}{' '}
        {DOC_AI_LABELS.summarize}
      </button>
      <span className="text-slate-500 text-xs">
        {canAi ? 'Lavora sul testo selezionato, se c’è.' : 'Serve la chiave API (Impostazioni).'}
      </span>
      <span className="ml-auto"></span>
    </div>
  )
}

/** Sezione Documenti: i tuoi documenti Markdown, con modifica, cestino e ricerca. */
export function DocsView() {
  const shortcuts = useShortcuts()
  const toast = useToast()
  const { docs, save, trash } = useDocs()
  const { folders } = useDocFolders()
  const [focusDoc, setFocusDoc] = useAtom(focusDocAtom)
  const [selected, setSelected] = useState('')
  const [folderFilter, setFolderFilter] = useState<DocFolderFilter>('all')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [hasKey, setHasKey] = useState(true)
  const [aiBusy, setAiBusy] = useState<DocAiKind | null>(null)
  const [outcome, setOutcome] = useState<AiOutcome | null>(null)
  const area = useRef<HTMLTextAreaElement>(null)
  const aiRun = useRef(0)
  const pickImages = useRef<HTMLInputElement>(null)
  const images = useDocImages(draft, setDraft, area)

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

  const tagFilter = useTagFilter(docs)
  // Con una ricerca il filtro per cartella non vale: la ricerca copre tutti i documenti.
  const visible = useMemo(
    () =>
      docs.filter(
        (d) =>
          (query.trim() !== '' || docMatchesFolder(d, folderFilter)) &&
          (!tagFilter.active || hasTag(d.tags, tagFilter.active)) &&
          matchesSearch(query, [docTitle(d), d.content], d.tags),
      ),
    [docs, query, tagFilter.active, folderFilter],
  )
  const current = docs.find((d) => d.id === selected) ?? (draft ? undefined : visible[0])
  const editing = draft !== null

  // Cambiando documento (o entrando/uscendo dalla modifica) una richiesta AI ancora in corso non vale più.
  // biome-ignore lint/correctness/useExhaustiveDependencies: si azzera solo quando cambia il contesto
  useEffect(() => {
    aiRun.current++
    setOutcome(null)
    setAiBusy(null)
  }, [current?.id, editing])

  /** Testo su cui lavora l'AI (solo in modifica): la selezione se c'è, altrimenti tutto. */
  const aiTarget = (d: Draft): { text: string; range: [number, number] | null } => {
    const el = area.current
    const start = el?.selectionStart ?? 0
    const end = el?.selectionEnd ?? 0
    if (el && end > start) return { text: d.content.slice(start, end), range: [start, end] }
    return { text: d.content, range: null }
  }

  const runAi = async (kind: DocAiKind) => {
    if (!draft) return
    const { text, range } = aiTarget(draft)
    if (!text.trim()) {
      toast('error', 'Non c’è nessun testo su cui lavorare.')
      return
    }
    const source = {
      title: draft.title,
      tags: parseTags(draft.tags),
      content: draft.content,
    }
    const run = ++aiRun.current
    setAiBusy(kind)
    try {
      const r = await window.desktop.documents.ai({ kind, text, hint: '' })
      if (run !== aiRun.current) return
      const content = range
        ? source.content.slice(0, range[0]) + r.text + source.content.slice(range[1])
        : r.text
      const title = `${kind === 'summarize' ? 'Riassunto' : 'Riscrittura'}: ${source.title.trim() || 'Senza titolo'}`
      setOutcome({
        kind,
        text: r.text,
        redactions: r.redactions,
        range,
        proposal: { title, content, tags: source.tags },
      })
    } catch (e) {
      if (run === aiRun.current) toast('error', cleanError(e))
    } finally {
      if (run === aiRun.current) setAiBusy(null)
    }
  }

  /** Salva il risultato come documento nuovo: quello corrente (e la bozza) non cambiano. */
  const createFromOutcome = async () => {
    if (!outcome) return
    try {
      await save(newDoc(outcome.proposal))
      toast(
        'success',
        `Creato «${outcome.proposal.title}» (lo trovi nell’elenco): il documento corrente non è cambiato.`,
      )
      setOutcome(null)
    } catch {
      toast('error', 'Salvataggio non riuscito.')
    }
  }
  const applyReplace = () => {
    if (!outcome || !draft) return
    const [a, b] = outcome.range ?? [0, draft.content.length]
    setDraft({
      ...draft,
      content: draft.content.slice(0, a) + outcome.text + draft.content.slice(b),
    })
    setOutcome(null)
  }
  const applyAppend = () => {
    if (!outcome || !draft) return
    const base = draft.content.trimEnd()
    setDraft({
      ...draft,
      content: `${base}${base ? '\n\n' : ''}${outcome.text}\n`,
    })
    setOutcome(null)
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
    // Un nuovo documento nasce nella cartella aperta nell'elenco, se ce n'è una.
    const folderId = folderFilter === 'all' ? null : folderFilter
    setDraft({
      id: null,
      fileId: newId(),
      title: '',
      tags: '',
      content: '',
      added: [],
      folderId,
    })
  }
  const startEdit = (d: Doc) =>
    setDraft({
      id: d.id,
      fileId: d.id,
      title: d.title,
      tags: d.tags.join(', '),
      content: d.content,
      added: [],
      folderId: d.folderId,
    })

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
        ...(base ?? newDoc({ id: draft.fileId })),
        title: draft.title.trim(),
        content: draft.content,
        attachments: [...(base?.attachments ?? []), ...draft.added],
        tags: parseTags(draft.tags),
        folderId: draft.folderId,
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
        last = await save(
          newDoc({
            title: titleFromMarkdown(f.name, f.content),
            content: f.content,
          }),
        )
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
            ) : null}
            <button type="button" className={btnSecondary} onClick={() => void createFromOutcome()}>
              <FilePlus2 size={14} /> Crea nuovo documento
            </button>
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

  const exportPdf = async () => {
    if (!current) return
    try {
      const title = current.title.trim() || 'Senza titolo'
      const path = await window.desktop.documents.exportPdf(docToHtml(title, current.content), title)
      if (path) toast('success', `PDF salvato in ${path}`)
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Esportazione non riuscita.')
    }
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
        <button
          type="button"
          className={btnSecondary}
          disabled={editing || !current}
          title={current ? `Esporta «${current.title || 'Senza titolo'}» in PDF` : 'Scegli un documento'}
          onClick={() => void exportPdf()}
        >
          <FileDown size={14} /> Esporta PDF
        </button>
        <button type="button" className={btnPrimary} disabled={editing} onClick={startNew}>
          <FilePlus2 size={14} /> Nuovo documento
        </button>
      </PageHeader>

      <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-[16rem_1fr]">
        <div className="flex min-h-0 flex-col gap-2">
          <input
            aria-label="Cerca nei documenti"
            placeholder="Cerca per testo o #tag…"
            className={field}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <DocFolders docs={docs} filter={folderFilter} onFilter={setFolderFilter} />
          <TagFilter filter={tagFilter} />
          {editing && <p className="text-slate-500 text-xs">Salva o annulla per cambiare documento.</p>}
          <ul aria-label="Elenco documenti" className={`min-h-0 flex-1 overflow-y-auto ${listBox}`}>
            {visible.map((d) => (
              <ListRow
                key={d.id}
                active={d.id === current?.id && !editing}
                title={docTitle(d)}
                subtitle={`${fmtDate(d.updatedAt)}${d.tags?.length ? ` · ${d.tags.join(', ')}` : ''}`}
                onSelect={editing ? undefined : () => setSelected(d.id)}
                onDelete={
                  editing ? undefined : () => confirmTrash('il documento', docTitle(d), () => void remove(d))
                }
              />
            ))}
            {docs.length > 0 && visible.length === 0 && (
              <li className="px-3 py-2 text-slate-500 text-sm">Nessun risultato.</li>
            )}
          </ul>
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
                <select
                  aria-label="Cartella del documento"
                  className={fieldFixed}
                  value={draft.folderId ?? ''}
                  onChange={(e) => setDraft({ ...draft, folderId: e.target.value || null })}
                >
                  <option value="">Senza cartella</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
                <input
                  aria-label="Tag del documento"
                  className={`${fieldFixed} w-56`}
                  placeholder="Tag separati da virgola"
                  value={draft.tags}
                  onChange={(e) => setDraft({ ...draft, tags: e.target.value })}
                />
                <input
                  ref={pickImages}
                  type="file"
                  accept="image/*"
                  multiple
                  hidden
                  aria-label="Scegli immagini"
                  onChange={(e) => {
                    void images.addImages(images.imagesOf(e.target.files))
                    e.target.value = ''
                  }}
                />
                <button
                  type="button"
                  className={btnSecondary}
                  title="Aggiungi immagini (anche incollandole o trascinandole nel testo)"
                  onClick={() => pickImages.current?.click()}
                >
                  <ImagePlus size={14} /> Immagine
                </button>
                <button
                  type="button"
                  className={btnSecondary}
                  onClick={() => {
                    images.discard(draft)
                    setDraft(null)
                  }}
                >
                  <X size={14} /> Annulla
                </button>
                <button type="button" className={btnPrimary} disabled={busy} onClick={() => void commit()}>
                  <Save size={14} /> Salva
                </button>
              </div>
              <AiBar hasKey={hasKey} busy={aiBusy} onRun={(k) => void runAi(k)} />
              {outcome && renderOutcome(true)}
              <div className="flex min-h-0 flex-1">
                <textarea
                  ref={area}
                  aria-label="Contenuto Markdown"
                  className="min-h-0 flex-1 resize-none border-0 bg-transparent p-4 font-mono text-sm outline-none"
                  placeholder="Scrivi in Markdown…"
                  value={draft.content}
                  onChange={(e) => setDraft({ ...draft, content: e.target.value })}
                  onPaste={images.onPaste}
                  onDrop={images.onDrop}
                  onKeyDown={(e) => {
                    if (matchesShortcut(e, shortcuts.save)) {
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
