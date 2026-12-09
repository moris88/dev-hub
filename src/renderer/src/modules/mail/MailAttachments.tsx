import type { MailMessage } from '@shared/types'
import { ChevronRight, Download, FolderOpen, Paperclip } from 'lucide-react'
import { useState } from 'react'
import { btnSecondary, useToast } from '../../components/ui'

type Pending = { index: number; target: 'pc' | 'app' } | null

const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Download non riuscito.')

/**
 * Allegati di un'email, chiusi di default per non occupare la vista. Ogni file si scarica solo al clic:
 * sul PC (in un file scelto) oppure tra gli allegati dell'app (Impostazioni → Allegati).
 */
export function MailAttachments({ message }: { message: MailMessage }) {
  const toast = useToast()
  const [pending, setPending] = useState<Pending>(null)
  if (message.attachments.length === 0) return null

  const run = (index: number, target: 'pc' | 'app', job: () => Promise<unknown>) => {
    setPending({ index, target })
    job()
      .catch((error: unknown) => toast('error', errorText(error)))
      .finally(() => setPending(null))
  }
  const toApp = (index: number) =>
    run(index, 'app', async () => {
      await window.desktop.mail.downloadAttachment(message.id, index)
      toast('info', 'Allegato salvato tra gli allegati dell’app.')
    })
  const toPc = (index: number) =>
    run(index, 'pc', async () => {
      if (await window.desktop.mail.saveAttachmentAs(message.id, index))
        toast('info', 'Allegato salvato sul PC.')
    })
  // Se il file è stato tolto dall'app, si scarica di nuovo dal server.
  const reveal = (index: number, savedId: string) =>
    window.desktop.attachments.reveal(message.id, savedId).catch(() => toApp(index))
  const noAccount = !message.accountId

  return (
    <details className="group border border-slate-800 text-xs">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-slate-300 hover:bg-slate-800/50">
        <ChevronRight size={14} className="transition-transform group-open:rotate-90" />
        <Paperclip size={14} /> Allegati ({message.attachments.length})
      </summary>
      <ul className="space-y-2 border-slate-800 border-t px-3 py-2" aria-label="Allegati dell'email">
        {message.attachments.map((a) => {
          const busy = (target: 'pc' | 'app') => pending?.index === a.index && pending.target === target
          return (
            <li key={a.index} className="flex flex-wrap items-center gap-2">
              <span className="break-all text-slate-300">{a.name}</span>
              <span className="text-slate-500">{Math.max(1, Math.round(a.size / 1024))} KB</span>
              <span className="ml-auto flex flex-wrap gap-2">
                <button
                  type="button"
                  className={btnSecondary}
                  disabled={pending !== null || (noAccount && !a.savedId)}
                  onClick={() => toPc(a.index)}
                >
                  <Download size={13} /> {busy('pc') ? 'Scarico…' : 'Scarica sul PC'}
                </button>
                {a.savedId ? (
                  <button
                    type="button"
                    className={btnSecondary}
                    onClick={() => reveal(a.index, a.savedId ?? '')}
                  >
                    <FolderOpen size={13} /> Mostra negli allegati dell’app
                  </button>
                ) : (
                  <button
                    type="button"
                    className={btnSecondary}
                    disabled={pending !== null || noAccount}
                    onClick={() => toApp(a.index)}
                  >
                    <Paperclip size={13} /> {busy('app') ? 'Scarico…' : 'Scarica negli allegati dell’app'}
                  </button>
                )}
              </span>
            </li>
          )
        })}
      </ul>
    </details>
  )
}
