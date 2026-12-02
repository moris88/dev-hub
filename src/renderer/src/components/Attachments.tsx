import { type Attachment, isImageAttachment, MAX_ATTACHMENT_BYTES } from '@shared/types'
import { ChevronLeft, ChevronRight, ExternalLink, File as FileIcon, Paperclip, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { btnSecondary } from './ui'

const formatSize = (bytes: number): string =>
  bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 * 1024
      ? `${Math.round(bytes / 1024)} KB`
      : `${(bytes / 1024 / 1024).toFixed(1)} MB`

/** Carica l'immagine dal disco (tramite il main) e ne fa un URL temporaneo, liberato alla chiusura. */
function useImageUrl(taskId: string, attachment: Attachment | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null)
  const id = attachment?.id
  const mime = attachment?.mime
  useEffect(() => {
    if (!id) return
    let objectUrl: string | null = null
    let cancelled = false
    setUrl(null)
    void window.desktop.attachments
      .read(taskId, id)
      .then((bytes) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(
          new Blob([bytes as BlobPart], { type: mime?.startsWith('image/') ? mime : 'image/png' }),
        )
        setUrl(objectUrl)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [taskId, id, mime])
  return url
}

function Thumb({
  taskId,
  attachment,
  onOpen,
  onRemove,
  readOnly,
}: {
  taskId: string
  attachment: Attachment
  onOpen: () => void
  onRemove: () => void
  readOnly: boolean
}) {
  const url = useImageUrl(taskId, attachment)
  return (
    <div className="group relative h-28 w-40 shrink-0 snap-start overflow-hidden border border-slate-700 bg-slate-950">
      <button
        type="button"
        onClick={onOpen}
        className="block h-full w-full"
        aria-label={`Apri a schermo intero ${attachment.name}`}
        title={attachment.name}
      >
        {url ? (
          <img src={url} alt={attachment.name} className="h-full w-full object-cover" />
        ) : (
          <span className="grid h-full place-items-center text-slate-600 text-xs">Carico…</span>
        )}
      </button>
      <span className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-black/60 px-1.5 py-0.5 text-[11px] text-slate-200">
        {attachment.name}
      </span>
      {!readOnly && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Rimuovi ${attachment.name}`}
          className="absolute top-1 right-1 hidden bg-black/70 p-1 text-slate-200 hover:text-red-300 group-hover:block group-focus-within:block"
        >
          <Trash2 size={13} />
        </button>
      )}
    </div>
  )
}

/** Visualizzazione a tutto schermo con frecce, tastiera e contatore. */
function Lightbox({
  taskId,
  images,
  start,
  onClose,
}: {
  taskId: string
  images: Attachment[]
  start: number
  onClose: () => void
}) {
  const [index, setIndex] = useState(start)
  const current = images[index]
  const url = useImageUrl(taskId, current)
  const go = useCallback(
    (delta: number) => setIndex((i) => (i + delta + images.length) % images.length),
    [images.length],
  )

  useEffect(() => {
    // In fase di cattura: Esc chiude solo il visualizzatore, non la finestra di modifica sotto.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
      else return
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [go, onClose])

  if (!current) return null
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Immagine ${current.name}`}
      className="fixed inset-0 z-[90] flex flex-col bg-black/95"
    >
      <header className="flex items-center gap-3 px-4 py-3 text-slate-200 text-sm">
        <span className="min-w-0 flex-1 truncate">{current.name}</span>
        <span className="text-slate-400 tabular-nums">
          {index + 1} / {images.length}
        </span>
        <button
          type="button"
          className="p-1.5 hover:text-white"
          aria-label="Apri con l'app predefinita"
          title="Apri con l'app predefinita"
          onClick={() => void window.desktop.attachments.open(taskId, current.id)}
        >
          <ExternalLink size={18} />
        </button>
        <button type="button" className="p-1.5 hover:text-white" aria-label="Chiudi" onClick={onClose}>
          <X size={22} />
        </button>
      </header>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-14 pb-6">
        <button
          type="button"
          tabIndex={-1}
          aria-label="Chiudi"
          className="absolute inset-0 cursor-default"
          onClick={onClose}
        />
        {url ? (
          <img src={url} alt={current.name} className="relative max-h-full max-w-full object-contain" />
        ) : (
          <span className="text-slate-500">Carico…</span>
        )}
        {images.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Immagine precedente"
              onClick={() => go(-1)}
              className="absolute top-1/2 left-3 -translate-y-1/2 bg-black/50 p-2 text-white hover:bg-black/80"
            >
              <ChevronLeft size={28} />
            </button>
            <button
              type="button"
              aria-label="Immagine successiva"
              onClick={() => go(1)}
              className="absolute top-1/2 right-3 -translate-y-1/2 bg-black/50 p-2 text-white hover:bg-black/80"
            >
              <ChevronRight size={28} />
            </button>
          </>
        )}
      </div>
    </div>
  )
}

/**
 * Allegati di un task: aggiunta da finestra di scelta, trascinamento o incolla (anche screenshot),
 * carosello di anteprime per le immagini (clic = schermo intero) ed elenco degli altri file.
 */
export function AttachmentsField({
  taskId,
  value,
  onAdd,
  onRemove,
  readOnly = false,
}: {
  taskId: string
  value: Attachment[]
  onAdd: (added: Attachment[]) => void
  onRemove: (attachment: Attachment) => void
  readOnly?: boolean
}) {
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  const [viewer, setViewer] = useState<number | null>(null)
  const strip = useRef<HTMLDivElement>(null)
  const images = value.filter(isImageAttachment)
  const others = value.filter((a) => !isImageAttachment(a))

  const addFiles = useCallback(
    async (files: File[]) => {
      setError('')
      const added: Attachment[] = []
      for (const file of files) {
        if (file.size > MAX_ATTACHMENT_BYTES) {
          setError(`«${file.name}» supera il limite di ${MAX_ATTACHMENT_BYTES / 1024 / 1024} MB.`)
          continue
        }
        try {
          const name = file.name || `incollato-${Date.now()}.${file.type.split('/')[1] ?? 'png'}`
          added.push(
            await window.desktop.attachments.addData(taskId, name, new Uint8Array(await file.arrayBuffer())),
          )
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Allegato non aggiunto.')
        }
      }
      if (added.length) onAdd(added)
    },
    [taskId, onAdd],
  )

  const pick = async () => {
    setError('')
    try {
      const added = await window.desktop.attachments.pick(taskId)
      if (added.length) onAdd(added)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Allegato non aggiunto.')
    }
  }

  // Incolla (Ctrl+V) di file o screenshot mentre la finestra di modifica è aperta.
  useEffect(() => {
    if (readOnly) return
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])]
      if (!files.length) return
      e.preventDefault()
      void addFiles(files)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [addFiles, readOnly])

  const scroll = (dir: number) => strip.current?.scrollBy({ left: dir * 340, behavior: 'smooth' })

  return (
    <section
      aria-label="Allegati"
      className={`space-y-3 border p-3 ${dragging ? 'border-emerald-400 bg-emerald-950/20' : 'border-slate-800'}`}
      onDragOver={(e) => {
        if (readOnly || !e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        setDragging(false)
        if (readOnly || !e.dataTransfer.files.length) return
        e.preventDefault()
        void addFiles([...e.dataTransfer.files])
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-medium text-slate-300 text-sm">
          <Paperclip size={15} /> Allegati{' '}
          {value.length > 0 && <span className="text-slate-500">({value.length})</span>}
        </h3>
        {!readOnly && (
          <button type="button" className={btnSecondary} onClick={() => void pick()}>
            <Paperclip size={14} /> Aggiungi file
          </button>
        )}
      </div>
      {value.length === 0 && (
        <p className="text-slate-500 text-xs">
          Trascina qui i file, incolla uno screenshot (Ctrl+V) o usa «Aggiungi file». Massimo 50 MB per file.
        </p>
      )}
      {error && (
        <p role="alert" className="text-red-300 text-xs">
          {error}
        </p>
      )}

      {images.length > 0 && (
        <div className="relative">
          <div ref={strip} className="flex snap-x gap-2 overflow-x-auto pb-1">
            {images.map((image, i) => (
              <Thumb
                key={image.id}
                taskId={taskId}
                attachment={image}
                readOnly={readOnly}
                onOpen={() => setViewer(i)}
                onRemove={() => onRemove(image)}
              />
            ))}
          </div>
          {images.length > 2 && (
            <>
              <button
                type="button"
                aria-label="Scorri a sinistra"
                onClick={() => scroll(-1)}
                className="absolute top-1/2 left-0 -translate-y-1/2 bg-black/70 p-1 text-white hover:bg-black"
              >
                <ChevronLeft size={20} />
              </button>
              <button
                type="button"
                aria-label="Scorri a destra"
                onClick={() => scroll(1)}
                className="absolute top-1/2 right-0 -translate-y-1/2 bg-black/70 p-1 text-white hover:bg-black"
              >
                <ChevronRight size={20} />
              </button>
            </>
          )}
        </div>
      )}

      {others.length > 0 && (
        <ul className="divide-y divide-slate-800 border border-slate-800">
          {others.map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-3 py-1.5 text-sm">
              <FileIcon size={15} className="shrink-0 text-slate-500" />
              <span className="min-w-0 flex-1 truncate text-slate-200" title={a.name}>
                {a.name}
              </span>
              <span className="text-slate-500 text-xs tabular-nums">{formatSize(a.size)}</span>
              <button
                type="button"
                className="p-1 text-slate-400 hover:text-white"
                aria-label={`Apri ${a.name}`}
                title="Apri con l'app predefinita"
                onClick={() =>
                  void window.desktop.attachments
                    .open(taskId, a.id)
                    .catch((e) => setError(e instanceof Error ? e.message : 'Impossibile aprire il file.'))
                }
              >
                <ExternalLink size={14} />
              </button>
              {!readOnly && (
                <button
                  type="button"
                  className="p-1 text-slate-400 hover:text-red-300"
                  aria-label={`Rimuovi ${a.name}`}
                  onClick={() => onRemove(a)}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {viewer !== null && (
        <Lightbox taskId={taskId} images={images} start={viewer} onClose={() => setViewer(null)} />
      )}
    </section>
  )
}
