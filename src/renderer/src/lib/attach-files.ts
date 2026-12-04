import { type Attachment, MAX_ATTACHMENT_BYTES } from '@shared/types'

/** Salva file trascinati o incollati tra gli allegati di `ownerId`; i file troppo grandi o falliti finiscono negli errori. */
export async function attachFiles(
  ownerId: string,
  files: File[],
): Promise<{ added: Attachment[]; errors: string[] }> {
  const added: Attachment[] = []
  const errors: string[] = []
  for (const file of files) {
    if (file.size > MAX_ATTACHMENT_BYTES) {
      errors.push(`«${file.name}» supera il limite di ${MAX_ATTACHMENT_BYTES / 1024 / 1024} MB.`)
      continue
    }
    try {
      const name = file.name || `incollato-${Date.now()}.${file.type.split('/')[1] ?? 'png'}`
      added.push(
        await window.desktop.attachments.addData(ownerId, name, new Uint8Array(await file.arrayBuffer())),
      )
    } catch (e) {
      errors.push(e instanceof Error ? e.message : 'Allegato non aggiunto.')
    }
  }
  return { added, errors }
}
