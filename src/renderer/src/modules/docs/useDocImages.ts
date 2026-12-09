import type { Attachment } from '@shared/types'
import { type ClipboardEvent, type DragEvent, type RefObject, useCallback } from 'react'
import { useToast } from '../../components/ui'

/** Immagini aggiunte a un documento in modifica: salvate in attachments/<fileId>/ e richiamate nel testo. */
export interface DocImagesDraft {
  /** Id del documento (anche se nuovo e non ancora salvato): cartella dei suoi file. */
  fileId: string
  content: string
  /** File aggiunti in questa modifica: si tolgono se la modifica viene annullata. */
  added: Attachment[]
}

const MAX_IMAGE_BYTES = 20 * 1024 * 1024

const imagesOf = (list: FileList | null | undefined) =>
  Array.from(list ?? []).filter((f) => f.type.startsWith('image/'))

/** Riga Markdown che mostra un'immagine allegata (il testo alternativo senza parentesi quadre). */
export const imageMarkdown = (owner: string, att: Attachment) =>
  `![${att.name.replace(/[[\]]/g, '')}](devhub-att:${owner}/${att.id})`

/** Incolla, trascina o scegli immagini: diventano allegati del documento e si inseriscono al cursore. */
export function useDocImages<D extends DocImagesDraft>(
  draft: D | null,
  setDraft: (update: (d: D | null) => D | null) => void,
  area: RefObject<HTMLTextAreaElement | null>,
) {
  const toast = useToast()

  const addImages = useCallback(
    async (files: File[]) => {
      if (!draft || files.length === 0) return
      const big = files.filter((f) => f.size > MAX_IMAGE_BYTES)
      if (big.length)
        toast('error', `Immagini oltre 20 MB non aggiunte: ${big.map((f) => f.name).join(', ')}.`)
      const saved: Attachment[] = []
      for (const f of files.filter((x) => x.size <= MAX_IMAGE_BYTES)) {
        try {
          const name = f.name || `immagine-${Date.now()}.png`
          saved.push(
            await window.desktop.attachments.addData(
              draft.fileId,
              name,
              new Uint8Array(await f.arrayBuffer()),
            ),
          )
        } catch {
          toast('error', `Immagine non salvata: ${f.name || 'dagli appunti'}.`)
        }
      }
      if (!saved.length) return
      const text = saved.map((a) => imageMarkdown(draft.fileId, a)).join('\n\n')
      const at = area.current?.selectionStart ?? draft.content.length
      setDraft((d) => {
        if (!d) return d
        const pos = Math.min(at, d.content.length)
        const before = d.content.slice(0, pos)
        const gap = before && !before.endsWith('\n') ? '\n\n' : ''
        return {
          ...d,
          content: `${before}${gap}${text}\n${d.content.slice(pos)}`,
          added: [...d.added, ...saved],
        }
      })
    },
    [draft, setDraft, area, toast],
  )

  const onPaste = useCallback(
    (e: ClipboardEvent<HTMLTextAreaElement>) => {
      const files = imagesOf(e.clipboardData?.files)
      if (!files.length) return
      e.preventDefault()
      void addImages(files)
    },
    [addImages],
  )

  const onDrop = useCallback(
    (e: DragEvent<HTMLTextAreaElement>) => {
      const files = imagesOf(e.dataTransfer?.files)
      if (!files.length) return
      e.preventDefault()
      void addImages(files)
    },
    [addImages],
  )

  /** Toglie i file aggiunti in una modifica annullata. */
  const discard = useCallback((d: DocImagesDraft) => {
    for (const a of d.added) void window.desktop.attachments.remove(d.fileId, a.id).catch(() => undefined)
  }, [])

  return { addImages, onPaste, onDrop, discard, imagesOf }
}
