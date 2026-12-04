import { type Attachment, isImageAttachment } from '@shared/types'
import { File as FileIcon, Paperclip, X } from 'lucide-react'
import { useImageUrl } from '../../components/Attachments'
import { CaptureMenu } from '../../components/CaptureMenu'

const iconBtn = 'inline-flex items-center gap-1 p-1 text-xs hover:bg-black/10 disabled:opacity-40'

function Chip({
  noteId,
  attachment,
  onOpen,
  onRemove,
}: {
  noteId: string
  attachment: Attachment
  onOpen: () => void
  onRemove: () => void
}) {
  const image = isImageAttachment(attachment)
  const url = useImageUrl(noteId, image ? attachment : undefined)
  return (
    <li className="flex max-w-full items-center border border-[#292921]/40 bg-black/5 text-xs">
      <button
        type="button"
        onClick={onOpen}
        title={`Apri ${attachment.name}`}
        aria-label={`Apri ${attachment.name}`}
        className="flex min-w-0 items-center gap-1 px-1 py-0.5 hover:bg-black/10"
      >
        {image && url ? (
          <img src={url} alt="" className="h-5 w-5 shrink-0 object-cover" />
        ) : (
          <FileIcon size={14} className="shrink-0" />
        )}
        <span className="max-w-32 truncate">{attachment.name}</span>
      </button>
      <button
        type="button"
        onClick={onRemove}
        title={`Rimuovi ${attachment.name}`}
        aria-label={`Rimuovi ${attachment.name}`}
        className="px-1 py-0.5 hover:bg-black/10"
      >
        <X size={12} />
      </button>
    </li>
  )
}

/** Allegati di un post-it: pulsanti «Allega» e «Cattura schermo» (barra in basso) ed elenco compatto. */
export function StickyAttachments({
  noteId,
  attachments,
  onPick,
  onAdd,
  onRemove,
  onOpen,
  onError,
}: {
  noteId: string
  attachments: Attachment[]
  onPick: () => void
  onAdd: (added: Attachment[]) => void | Promise<void>
  onRemove: (a: Attachment) => void
  onOpen: (a: Attachment) => void
  onError: (message: string) => void
}) {
  return (
    <div className="mt-2 shrink-0 space-y-1">
      {attachments.length > 0 && (
        <ul aria-label="Allegati" className="flex max-h-16 flex-wrap gap-1 overflow-y-auto">
          {attachments.map((a) => (
            <Chip
              key={a.id}
              noteId={noteId}
              attachment={a}
              onOpen={() => onOpen(a)}
              onRemove={() => onRemove(a)}
            />
          ))}
        </ul>
      )}
      <div className="flex items-center gap-1">
        <button
          type="button"
          className={iconBtn}
          title="Allega file"
          aria-label="Allega file"
          onClick={onPick}
        >
          <Paperclip size={14} /> Allega
        </button>
        <CaptureMenu
          ownerId={noteId}
          buttonClass={iconBtn}
          label="Cattura"
          onAdd={onAdd}
          onError={onError}
          placement="up"
        />
      </div>
    </div>
  )
}
