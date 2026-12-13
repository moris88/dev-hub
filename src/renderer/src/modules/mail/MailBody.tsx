import type { MailMessage } from '@shared/types'
import { Markdown } from '../../components/ui'

/** Corpo dell'email: Markdown (dall'HTML, con le immagini incorporate) se c'è, altrimenti il testo semplice. */
export function MailBody({ message }: { message: MailMessage }) {
  if (message.markdown)
    return <Markdown className="wrap-break-word text-slate-200 text-sm">{message.markdown}</Markdown>
  return (
    <pre className="whitespace-pre-wrap wrap-break-word font-sans text-slate-200 text-sm leading-relaxed">
      {message.text || '(corpo vuoto)'}
    </pre>
  )
}
