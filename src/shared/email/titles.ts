import type { EmailDraft } from '../types'

/** Titolo mostrato nell'elenco: quello scritto, altrimenti l'oggetto, altrimenti l'inizio del testo. */
export function emailTitle(
  e: Pick<EmailDraft, 'title' | 'subject' | 'context' | 'draft' | 'instructions'>,
): string {
  const first = (text: string) => text.replace(/\s+/g, ' ').trim().slice(0, 60)
  return (
    e.title.trim() ||
    e.subject.trim() ||
    first(e.draft) ||
    first(e.instructions) ||
    first(e.context) ||
    'Email senza titolo'
  )
}
