/** Download dal browser dell'app: scelta della destinazione. Codice puro. */
import { MAX_ATTACHMENT_BYTES } from './types'

export type DownloadTarget = 'attachments' | 'folder' | 'cancel'

/** I pulsanti della finestra, nell'ordine; «Allegati» solo se il file ci sta (dimensione ignota = si prova). */
export function downloadButtons(totalBytes: number): { labels: string[]; targets: DownloadTarget[] } {
  const fits = totalBytes <= 0 || totalBytes <= MAX_ATTACHMENT_BYTES
  const targets: DownloadTarget[] = fits ? ['attachments', 'folder', 'cancel'] : ['folder', 'cancel']
  const label: Record<DownloadTarget, string> = {
    attachments: "Allegati dell'app",
    folder: 'Scegli cartella…',
    cancel: 'Annulla',
  }
  return { labels: targets.map((t) => label[t]), targets }
}

/** Nome del file pulito per il disco: niente percorsi né caratteri vietati su Windows. */
export function downloadName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? ''
  const clean = Array.from(base, (c) => (c.charCodeAt(0) < 32 || '<>:"|?*'.includes(c) ? '_' : c))
    .join('')
    .replace(/^\.+$/, '')
    .trim()
  return clean.slice(0, 200) || 'download'
}
