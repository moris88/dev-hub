import type { EmailDraft } from '@shared/types'
import { useAtom } from 'jotai'
import { useCallback } from 'react'
import { emailsAtom } from './atoms'

/** Le bozze email si salvano subito su disco (un file ciascuna), come note e documenti. */
export function useEmails() {
  const [emails, setEmails] = useAtom(emailsAtom)

  const save = useCallback(
    async (email: EmailDraft): Promise<EmailDraft> => {
      const saved = await window.desktop.emails.save(email)
      setEmails((all) =>
        all.some((e) => e.id === saved.id)
          ? all.map((e) => (e.id === saved.id ? saved : e))
          : [saved, ...all],
      )
      return saved
    },
    [setEmails],
  )

  /** Sposta nel cestino (il file resta, con `deletedAt`). */
  const trash = useCallback(
    (email: EmailDraft) => save({ ...email, deletedAt: new Date().toISOString() }),
    [save],
  )
  const restore = useCallback((email: EmailDraft) => save({ ...email, deletedAt: null }), [save])

  /** Eliminazione definitiva: da usare solo dal cestino. */
  const remove = useCallback(
    async (id: string) => {
      await window.desktop.emails.remove(id)
      setEmails((all) => all.filter((e) => e.id !== id))
    },
    [setEmails],
  )

  return {
    emails: emails.filter((e) => !e.deletedAt),
    trashed: emails.filter((e) => e.deletedAt),
    save,
    trash,
    restore,
    remove,
  }
}
