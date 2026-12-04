import { emailTitle } from '@shared/email/titles'
import { newEmail } from '@shared/factories'
import { hasTag, matchesSearch } from '@shared/tags'
import { useAtom } from 'jotai'
import { Mail, Plus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { TagFilter, useTagFilter } from '../../components/tags'
import { btnPrimary, Empty, field, listItem, PageHeader, useToast } from '../../components/ui'
import { focusEmailAtom } from '../../store/atoms'
import { useEmails } from '../../store/emails'
import { EmailEditor } from './EmailEditor'

const fmtDate = (iso: string): string =>
  new Date(iso).toLocaleDateString('it-IT', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })

/** Sezione Email: bozze di risposta rifinite o scritte dall'AI di Anthropic, con oscuramento dei dati personali. */
export function EmailView() {
  const { emails, save, trash } = useEmails()
  const toast = useToast()
  const [focus, setFocus] = useAtom(focusEmailAtom)
  const [selected, setSelected] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [hasKey, setHasKey] = useState(true)

  useEffect(() => {
    void window.desktop.ai
      .status()
      .then((s) => setHasKey(s.hasKey))
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    if (focus) {
      setSelected(focus)
      setFocus(null)
    }
  }, [focus, setFocus])

  const tagFilter = useTagFilter(emails)
  const visible = useMemo(
    () =>
      emails.filter(
        (e) =>
          (!tagFilter.active || hasTag(e.tags, tagFilter.active)) &&
          matchesSearch(query, [e.title, e.subject, e.context, e.draft, e.instructions, e.result], e.tags),
      ),
    [emails, query, tagFilter.active],
  )
  const current = emails.find((e) => e.id === selected) ?? visible[0]

  const create = async () => {
    try {
      const created = await save(newEmail())
      setSelected(created.id)
      setQuery('')
      tagFilter.clear()
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Impossibile creare la bozza.')
    }
  }

  const remove = async (email: Parameters<typeof trash>[0]) => {
    try {
      await trash(email)
      setSelected(null)
      toast('success', 'Bozza spostata nel Cestino.')
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Impossibile eliminare la bozza.')
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 px-6 py-5">
      <PageHeader
        title="Email"
        text="Rifinisci o scrivi le tue risposte con l'AI di Anthropic. Email, telefoni, IBAN e chiavi vengono sostituiti da segnaposto prima dell'invio."
      >
        <button type="button" className={btnPrimary} onClick={() => void create()}>
          <Plus size={14} /> Nuova email
        </button>
      </PageHeader>
      <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-[16rem_1fr]">
        <div className="flex min-h-0 flex-col gap-2">
          <input
            aria-label="Cerca nelle email"
            placeholder="Cerca per testo o #tag…"
            className={field}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <TagFilter filter={tagFilter} />
          <nav aria-label="Elenco email" className="min-h-0 flex-1 space-y-1 overflow-y-auto">
            {visible.map((e) => (
              <button
                key={e.id}
                type="button"
                onClick={() => setSelected(e.id)}
                className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm ${listItem(e.id === current?.id)}`}
              >
                <Mail size={14} className="shrink-0" />
                <span className="min-w-0">
                  <span className="block truncate">{emailTitle(e)}</span>
                  <span className="block truncate text-slate-500 text-xs">
                    {fmtDate(e.updatedAt)}
                    {e.result ? ' · pronta' : ''}
                    {!!e.tags?.length && ` · ${e.tags.join(', ')}`}
                  </span>
                </span>
              </button>
            ))}
            {emails.length > 0 && visible.length === 0 && (
              <p className="text-slate-500 text-sm">Nessun risultato.</p>
            )}
          </nav>
        </div>
        {current ? (
          // Lavorando nell'editor la bozza resta selezionata, anche se esce dal filtro (es. cambiando i tag).
          <div className="flex min-h-0 min-w-0 flex-col" onFocusCapture={() => setSelected(current.id)}>
            <EmailEditor
              key={current.id}
              email={current}
              onSave={save}
              onTrash={(e) => void remove(e)}
              hasKey={hasKey}
            />
          </div>
        ) : (
          <Empty>Nessuna email. Premi «Nuova email» per scrivere la prima risposta.</Empty>
        )}
      </div>
    </div>
  )
}
