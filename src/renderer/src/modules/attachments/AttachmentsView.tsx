import { formatBytes } from '@shared/api'
import {
  CAPTURES_OWNER,
  classifyFiles,
  type FileSource,
  type ListedFile,
  SOURCE_LABEL,
  type StoredFile,
  totalBytes,
  usageBySource,
} from '@shared/stored-files'
import { isImageAttachment } from '@shared/types'
import { useAtomValue, useSetAtom } from 'jotai'
import { ExternalLink, File as FileIcon, FolderOpen, Paperclip, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Lightbox, useImageUrl } from '../../components/Attachments'
import { CaptureMenu } from '../../components/CaptureMenu'
import {
  askConfirm,
  Badge,
  btnDanger,
  btnSecondary,
  chip,
  Empty,
  field,
  fieldFixed,
  iconBtn,
  iconBtnDanger,
  listBox,
  PageHeader,
  useToast,
} from '../../components/ui'
import {
  docsAtom,
  estimatesAtom,
  focusAttachmentAtom,
  focusDocAtom,
  focusNoteAtom,
  focusTaskAtom,
  mailMessagesAtom,
  notesAtom,
  tasksAtom,
  viewAtom,
} from '../../store/atoms'
import { useDocs } from '../../store/documents'
import { useNotes } from '../../store/notes'
import { useWork } from '../../store/work'
import { cleanError } from '../git/HistoryTab'

const PAGE = 60
type Order = 'recent' | 'size' | 'name'

function Preview({ file, onOpen }: { file: ListedFile; onOpen: () => void }) {
  const image = isImageAttachment(file)
  const url = useImageUrl(file.ownerId, image ? file : undefined)
  if (!image)
    return (
      <span className="grid h-12 w-16 shrink-0 place-items-center border border-slate-800 text-slate-500">
        <FileIcon size={18} />
      </span>
    )
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Anteprima di ${file.name}`}
      className="h-12 w-16 shrink-0 overflow-hidden border border-slate-700 bg-slate-950 hover:border-emerald-400"
    >
      {url && <img src={url} alt="" className="h-full w-full object-cover" />}
    </button>
  )
}

/** Tutti i file della cartella dati: catture, allegati di task, note e stime, con lo spazio occupato. */
export function AttachmentsView() {
  const tasks = useAtomValue(tasksAtom)
  const notes = useAtomValue(notesAtom)
  const estimates = useAtomValue(estimatesAtom)
  const mails = useAtomValue(mailMessagesAtom)
  const allDocs = useAtomValue(docsAtom)
  const { save: saveDoc } = useDocs()
  const setFocusDoc = useSetAtom(focusDocAtom)
  const work = useWork()
  const { save: saveNote } = useNotes()
  const toast = useToast()
  const setView = useSetAtom(viewAtom)
  const setFocusTask = useSetAtom(focusTaskAtom)
  const setFocusNote = useSetAtom(focusNoteAtom)
  const focus = useAtomValue(focusAttachmentAtom)

  const [stored, setStored] = useState<StoredFile[] | null>(null)
  const [source, setSource] = useState<FileSource | ''>('')
  const [search, setSearch] = useState('')
  const [order, setOrder] = useState<Order>('recent')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [shown, setShown] = useState(PAGE)
  const [viewing, setViewing] = useState<ListedFile | null>(null)
  const [busy, setBusy] = useState(false)

  const reload = useCallback(async () => {
    try {
      setStored(await window.desktop.attachments.listAll())
    } catch (e) {
      setStored([])
      toast('error', cleanError(e))
    }
  }, [toast])

  // Si rilegge entrando e a ogni nuova cattura arrivata dal «+» mentre la sezione è aperta.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `focus` segnala una nuova cattura
  useEffect(() => {
    void reload()
  }, [reload, focus])

  const files = useMemo(
    () => classifyFiles(stored ?? [], { tasks, notes, estimates, mails, docs: allDocs }),
    [stored, tasks, notes, estimates, mails, allDocs],
  )
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return files
      .filter((f) => (!source || f.source === source) && `${f.name} ${f.owner}`.toLowerCase().includes(q))
      .sort((a, b) =>
        order === 'size'
          ? b.size - a.size
          : order === 'name'
            ? a.name.localeCompare(b.name, 'it')
            : b.addedAt.localeCompare(a.addedAt),
      )
  }, [files, source, search, order])
  const key = (f: ListedFile) => `${f.ownerId}/${f.id}`
  // la selezione vale solo per ciò che si vede con i filtri attuali
  const chosen = rows.filter((f) => selected.has(key(f)))

  const remove = async (list: ListedFile[]) => {
    const first = list[0]
    if (!first) return
    const linked = list.filter(
      (f) => f.source !== 'capture' && f.source !== 'download' && f.source !== 'orphan',
    ).length
    const what = list.length === 1 ? `«${first.name}»` : `${list.length} file`
    const ok = await askConfirm({
      title: list.length === 1 ? 'Eliminare il file?' : 'Eliminare i file?',
      text: `${what} (${formatBytes(totalBytes(list))}) sarà eliminato definitivamente dalla cartella dati: non passa dal Cestino.${
        linked
          ? ` ${linked === 1 ? 'Un file sparirà' : `${linked} file spariranno`} anche da task, note o stime a cui è collegato.`
          : ''
      }`,
      confirmLabel: 'Elimina',
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      // prima si tolgono i riferimenti, una volta per elemento; poi i file
      for (const ownerId of new Set(list.map((f) => f.ownerId))) {
        const gone = new Set(list.filter((f) => f.ownerId === ownerId).map((f) => f.id))
        const kind = list.find((f) => f.ownerId === ownerId)?.source
        if (kind === 'task') {
          const task = tasks.find((t) => t.id === ownerId)
          if (task) work.saveTask({ ...task, attachments: task.attachments.filter((a) => !gone.has(a.id)) })
        } else if (kind === 'note') {
          const note = notes.find((n) => n.id === ownerId)
          if (note) await saveNote({ ...note, attachments: note.attachments.filter((a) => !gone.has(a.id)) })
        } else if (kind === 'doc') {
          const doc = allDocs.find((d) => d.id === ownerId)
          if (doc) await saveDoc({ ...doc, attachments: doc.attachments.filter((a) => !gone.has(a.id)) })
        } else if (kind === 'estimate') {
          const estimate = estimates.find((e) => (e.input.sourceId ?? e.id) === ownerId)
          if (estimate)
            work.saveEstimate({
              ...estimate,
              input: { ...estimate.input, files: estimate.input.files?.filter((a) => !gone.has(a.id)) },
            })
        }
        for (const id of gone) await window.desktop.attachments.remove(ownerId, id)
      }
      toast('success', list.length === 1 ? 'File eliminato.' : `${list.length} file eliminati.`)
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setSelected(new Set())
      setBusy(false)
      await reload()
    }
  }

  const act = (run: Promise<unknown>) => void run.catch((e) => toast('error', cleanError(e)))
  const openOwner = (f: ListedFile) => {
    if (f.source === 'task') {
      setFocusTask(f.ownerId)
      setView('work')
    } else if (f.source === 'doc') {
      setFocusDoc(f.ownerId)
      setView('docs')
    } else {
      setFocusNote(f.ownerId)
      setView('notes')
    }
  }

  return (
    <div className="h-full space-y-4 overflow-y-auto px-6 py-5">
      <PageHeader
        title="Allegati"
        text={`${files.length} file · ${formatBytes(totalBytes(files))} nella cartella dati`}
      >
        <CaptureMenu
          ownerId={CAPTURES_OWNER}
          buttonClass={btnSecondary}
          onAdd={() => reload()}
          onError={(m) => m && toast('error', m)}
        />
        <button
          type="button"
          className={btnSecondary}
          onClick={() => act(window.desktop.attachments.pick(CAPTURES_OWNER).then(reload))}
        >
          <Paperclip size={14} /> Aggiungi file
        </button>
      </PageHeader>

      <div role="group" aria-label="Spazio occupato per origine" className="flex flex-wrap gap-2">
        <button type="button" className={chip(!source)} aria-pressed={!source} onClick={() => setSource('')}>
          Tutti · {formatBytes(totalBytes(files))}
        </button>
        {usageBySource(files)
          .filter((u) => u.count > 0 || u.source === source)
          .map((u) => (
            <button
              key={u.source}
              type="button"
              className={chip(source === u.source)}
              aria-pressed={source === u.source}
              onClick={() => setSource(source === u.source ? '' : u.source)}
            >
              {SOURCE_LABEL[u.source]} ({u.count}) · {formatBytes(u.bytes)}
            </button>
          ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          className={`${field} max-w-xs`}
          aria-label="Cerca tra gli allegati"
          placeholder="Cerca per nome o elemento…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className={fieldFixed}
          aria-label="Ordina"
          value={order}
          onChange={(e) => setOrder(e.target.value as Order)}
        >
          <option value="recent">Più recenti</option>
          <option value="size">Più pesanti</option>
          <option value="name">Nome</option>
        </select>
        <label className="flex items-center gap-2 text-slate-300 text-sm">
          <input
            type="checkbox"
            checked={rows.length > 0 && chosen.length === rows.length}
            onChange={(e) => setSelected(new Set(e.target.checked ? rows.map(key) : []))}
          />
          Seleziona tutti
        </label>
        {chosen.length > 0 && (
          <button type="button" className={btnDanger} disabled={busy} onClick={() => void remove(chosen)}>
            <Trash2 size={15} /> Elimina selezionati ({chosen.length} · {formatBytes(totalBytes(chosen))})
          </button>
        )}
      </div>

      {stored === null ? (
        <p className="text-slate-500 text-sm">Carico…</p>
      ) : rows.length === 0 ? (
        <Empty>
          {files.length === 0
            ? 'Nessun allegato. Cattura lo schermo o aggiungi un file.'
            : 'Nessun file con questi filtri.'}
        </Empty>
      ) : (
        <ul aria-label="Elenco allegati" className={listBox}>
          {rows.slice(0, shown).map((f) => (
            <li
              key={key(f)}
              className={`flex items-center gap-3 border-slate-800 border-b px-3 py-2 last:border-b-0 ${f.id === focus ? 'bg-emerald-400/10' : 'hover:bg-slate-900'}`}
            >
              <input
                type="checkbox"
                aria-label={`Seleziona ${f.name}`}
                checked={selected.has(key(f))}
                onChange={() =>
                  setSelected((s) => {
                    const next = new Set(s)
                    if (!next.delete(key(f))) next.add(key(f))
                    return next
                  })
                }
              />
              <Preview file={f} onOpen={() => setViewing(f)} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-slate-200 text-sm" title={f.name}>
                  {f.name}
                </p>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-slate-500 text-xs">
                  <Badge>{SOURCE_LABEL[f.source]}</Badge>
                  {f.source === 'task' || f.source === 'note' || f.source === 'doc' ? (
                    f.trashed ? (
                      <span className="truncate">{f.owner} (nel cestino)</span>
                    ) : (
                      <button
                        type="button"
                        className="truncate text-emerald-300 hover:underline"
                        onClick={() => openOwner(f)}
                      >
                        {f.owner}
                      </button>
                    )
                  ) : (
                    f.owner && <span className="truncate">{f.owner}</span>
                  )}
                  <span>{new Date(f.addedAt).toLocaleString('it-IT')}</span>
                </div>
              </div>
              <span className="text-slate-400 text-xs tabular-nums">{formatBytes(f.size)}</span>
              <button
                type="button"
                className={iconBtn}
                aria-label={`Apri ${f.name}`}
                title="Apri con l'app predefinita"
                onClick={() => act(window.desktop.attachments.open(f.ownerId, f.id))}
              >
                <ExternalLink size={15} />
              </button>
              <button
                type="button"
                className={iconBtn}
                aria-label={`Mostra ${f.name} nella cartella`}
                title="Mostra nella cartella"
                onClick={() => act(window.desktop.attachments.reveal(f.ownerId, f.id))}
              >
                <FolderOpen size={15} />
              </button>
              <button
                type="button"
                className={iconBtnDanger}
                aria-label={`Elimina ${f.name}`}
                title="Elimina"
                disabled={busy}
                onClick={() => void remove([f])}
              >
                <Trash2 size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {rows.length > shown && (
        <button type="button" className={btnSecondary} onClick={() => setShown((n) => n + PAGE)}>
          Mostra altri ({rows.length - shown})
        </button>
      )}
      {viewing && (
        <Lightbox taskId={viewing.ownerId} images={[viewing]} start={0} onClose={() => setViewing(null)} />
      )}
    </div>
  )
}
