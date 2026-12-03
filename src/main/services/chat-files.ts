import fs from 'node:fs/promises'
import path from 'node:path'
import {
  ATTACH_MAX_MD_BYTES,
  ATTACH_MAX_PDF_BYTES,
  attachmentKind,
  type ChatAttachment,
  clipAttachmentText,
} from '@shared/chat-attachments'
import { newId, nowIso } from '@shared/factories'

/** Estrae il testo da un PDF (senza OCR: le scansioni non hanno testo). */
export async function pdfText(data: Uint8Array): Promise<{ text: string; pages: number }> {
  const { extractText, getDocumentProxy } = await import('unpdf')
  const pdf = await getDocumentProxy(data)
  const { text, totalPages } = await extractText(pdf, { mergePages: true })
  return { text, pages: totalPages }
}

/** Legge un PDF o un file Markdown dal disco e lo trasforma in allegato. */
export async function readAttachment(filePath: string): Promise<ChatAttachment> {
  const name = path.basename(filePath)
  const kind = attachmentKind(name)
  if (!kind) throw new Error(`«${name}»: sono ammessi solo file PDF e Markdown (.md).`)
  const stat = await fs.stat(filePath)
  const max = kind === 'pdf' ? ATTACH_MAX_PDF_BYTES : ATTACH_MAX_MD_BYTES
  if (!stat.isFile()) throw new Error(`«${name}» non è un file.`)
  if (stat.size > max)
    throw new Error(`«${name}» è troppo grande (massimo ${Math.round(max / 1024 / 1024)} MB).`)
  const buffer = await fs.readFile(filePath)
  let raw: string
  let pages: number | null = null
  if (kind === 'pdf') {
    try {
      const result = await pdfText(new Uint8Array(buffer))
      raw = result.text
      pages = result.pages
    } catch {
      throw new Error(`«${name}» non è un PDF leggibile (protetto da password o danneggiato?).`)
    }
    if (!raw.trim())
      throw new Error(
        `«${name}» non contiene testo selezionabile (forse è una scansione): non posso leggerlo.`,
      )
  } else {
    raw = buffer.toString('utf8')
    if (!raw.trim()) throw new Error(`«${name}» è vuoto.`)
  }
  const clipped = clipAttachmentText(raw)
  return { id: newId(), name, kind, ...clipped, pages, addedAt: nowIso() }
}
