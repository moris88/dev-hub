import { newEmail } from '@shared/factories'
import { emailForReply, messageSubject, type ReportKind, reportBody, reportTitle } from '@shared/mail'
import type { MailAccount, MailMessage } from '@shared/types'
import { useAtomValue, useSetAtom } from 'jotai'
import { useState } from 'react'
import { askConfirm, btnPrimary, btnSecondary, field, Modal, useToast } from '../../components/ui'
import { emailTabAtom, focusEmailAtom, mailAccountsAtom, mailMessagesAtom, viewAtom } from '../../store/atoms'
import { useEmails } from '../../store/emails'
import { ReplyModal, type ReplyPrefill } from './ReplyModal'

/** Address di una riga «Nome <indirizzo>», o la riga intera se non ha parentesi. */
const addressOf = (raw: string): string => {
  const match = raw.match(/<([^>]+)>/)
  return (match?.[1] ?? raw).split(',')[0]?.trim() ?? ''
}

const formatDate = (iso: string | null): string =>
  iso ? new Date(iso).toLocaleString('it-IT') : 'data non indicata'

/** Posta: caselle configurate, email ricevute (in sola lettura), importate, cestino, segnalazioni, risposte e invio. */
export function MailView() {
  const accounts = useAtomValue(mailAccountsAtom)
  const messages = useAtomValue(mailMessagesAtom)
  const toast = useToast()
  const [filter, setFilter] = useState<string>('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [replyTo, setReplyTo] = useState<MailMessage | null>(null)
  const [composing, setComposing] = useState(false)
  const [reporting, setReporting] = useState<ReportKind | null>(null)
  const { save } = useEmails()
  const setView = useSetAtom(viewAtom)
  const setEmailTab = useSetAtom(emailTabAtom)
  const setFocusEmail = useSetAtom(focusEmailAtom)

  /** Bozza vuota in Bozze AI per un'email nuova. */
  const copyNewToDrafts = () => {
    void save(newEmail({ title: 'Nuova email', mode: 'write', context: '', tags: ['email'] }))
      .then((draft) => {
        setEmailTab('bozze')
        setFocusEmail(draft.id)
        setView('email')
        setComposing(false)
        toast('info', 'Bozza creata in Bozze AI.')
      })
      .catch((error: unknown) => toast('error', error instanceof Error ? error.message : 'Bozza non creata.'))
  }

  /** Copia l'email in Bozze AI e apre la scheda, dove si genera la risposta. */
  const copyToDrafts = (message: MailMessage) => {
    void save(
      newEmail({
        title: `Risposta a: ${messageSubject(message)}`.slice(0, 300),
        mode: 'write',
        context: emailForReply(message),
        tags: ['email'],
      }),
    )
      .then((draft) => {
        setEmailTab('bozze')
        setFocusEmail(draft.id)
        setView('email')
        setReplyTo(null)
        toast('info', 'Copia creata in Bozze AI.')
      })
      .catch((error: unknown) =>
        toast('error', error instanceof Error ? error.message : 'Copia non riuscita.'),
      )
  }
  const [busy, setBusy] = useState(false)

  const visible = messages
    .filter((m) => m.accountId !== null && !m.deletedAt)
    .filter((m) => filter === '' || m.accountId === filter)
    .sort((a, b) => (b.date ?? b.receivedAt).localeCompare(a.date ?? a.receivedAt))
  const selected = messages.find((m) => m.id === selectedId) ?? null
  const activeAccount = accounts.find((a) => a.id === filter) ?? null

  const run = async (label: string, fn: () => Promise<string | undefined>) => {
    setBusy(true)
    try {
      const done = await fn()
      if (done) toast('info', done)
    } catch (error) {
      toast('error', error instanceof Error ? error.message : `${label} non riuscito.`)
    } finally {
      setBusy(false)
    }
  }

  const fetchMail = (account: MailAccount) =>
    run('Aggiornamento', async () => {
      const r = await window.desktop.mail.fetch(account.id)
      return r.added > 0 ? `${r.added} nuove email (su ${r.checked} controllate).` : 'Nessuna nuova email.'
    })

  const trash = (m: MailMessage) => {
    void askConfirm({
      title: 'Spostare l’email nel cestino?',
      text: `«${messageSubject(m)}» non viene cancellata dalla casella: resta solo nell’app.`,
      confirmLabel: 'Sposta nel cestino',
      danger: true,
    }).then((ok) => {
      if (!ok) return
      void run('Operazione', async () => {
        await window.desktop.mail.trash(m.id, true)
        setSelectedId(null)
        return 'Email nel cestino.'
      })
    })
  }

  return (
    <div className="grid h-full min-h-0 grid-cols-[17rem_minmax(0,1fr)_minmax(0,1fr)] gap-4 px-6 py-5">
      <aside className="flex min-h-0 flex-col gap-3 border-slate-800 border-r pr-4">
        <h1 className="font-semibold text-slate-100 text-lg">Posta</h1>
        <select className={field} value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">Tutte le email</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <div className="flex flex-wrap gap-2">
          {activeAccount && (
            <button
              type="button"
              className={btnPrimary}
              disabled={busy}
              onClick={() => void fetchMail(activeAccount)}
            >
              Aggiorna
            </button>
          )}
          <button
            type="button"
            className={btnPrimary}
            onClick={() =>
              accounts.length > 0 ? setComposing(true) : toast('error', 'Aggiungi prima una casella.')
            }
          >
            Scrivi email
          </button>
        </div>
        {accounts.length === 0 && (
          <p className="text-slate-500 text-xs">
            Nessuna casella configurata: aggiungila in Impostazioni → Email.
          </p>
        )}
        <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto">
          {visible.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                className={`w-full px-3 py-2 text-left text-sm ${m.id === selectedId ? 'bg-slate-800 text-slate-100' : 'text-slate-300 hover:bg-slate-900'}`}
                onClick={() => setSelectedId(m.id)}
              >
                <span className="block truncate">{messageSubject(m)}</span>
                <span className="block truncate text-slate-500 text-xs">
                  {addressOf(m.from) || 'mittente sconosciuto'}
                </span>
              </button>
            </li>
          ))}
          {visible.length === 0 && <li className="px-3 text-slate-500 text-sm">Nessuna email.</li>}
        </ul>
      </aside>

      <section className="min-h-0 overflow-y-auto border-slate-800 border-r pr-4">
        {selected ? (
          <div className="space-y-3">
            <h2 className="font-medium text-slate-100 text-base">{messageSubject(selected)}</h2>
            <dl className="grid grid-cols-[4rem_minmax(0,1fr)] gap-x-2 gap-y-1 text-slate-400 text-xs">
              <dt>Da</dt>
              <dd className="break-all text-slate-300">{selected.from || '—'}</dd>
              <dt>A</dt>
              <dd className="break-all text-slate-300">{selected.to || '—'}</dd>
              {selected.cc && (
                <>
                  <dt>Cc</dt>
                  <dd className="break-all text-slate-300">{selected.cc}</dd>
                </>
              )}
              <dt>Data</dt>
              <dd className="text-slate-300">{formatDate(selected.date)}</dd>
              {selected.attachments.length > 0 && (
                <>
                  <dt>Allegati</dt>
                  <dd className="text-slate-300">{selected.attachments.map((a) => a.name).join(', ')}</dd>
                </>
              )}
            </dl>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={btnPrimary}
                disabled={busy}
                onClick={() => setReporting('task')}
              >
                Segnala come task
              </button>
              <button
                type="button"
                className={btnSecondary}
                disabled={busy}
                onClick={() => setReporting('note')}
              >
                Nota
              </button>
              <button
                type="button"
                className={btnSecondary}
                disabled={busy}
                onClick={() => setReporting('doc')}
              >
                Documento
              </button>
              <button type="button" className={btnSecondary} onClick={() => setReplyTo(selected)}>
                Rispondi
              </button>
              <button type="button" className={btnSecondary} onClick={() => trash(selected)}>
                Cestino
              </button>
            </div>

            <pre className="whitespace-pre-wrap break-words border-slate-800 border p-3 font-sans text-slate-200 text-sm">
              {selected.text || '(corpo vuoto)'}
            </pre>
          </div>
        ) : (
          <p className="text-slate-500 text-sm">Scegli un’email dalla lista.</p>
        )}
      </section>

      <aside className="min-h-0 overflow-y-auto text-slate-400 text-xs">
        <p className="mb-2 font-medium text-slate-200 text-sm">Come funziona</p>
        <p>
          Le email della casella si leggono in sola lettura: nulla viene cancellato o spostato sul server. Le
          segnalazioni creano un task, una nota o un documento con il contenuto dell’email, e l’email ricorda
          cosa ha creato.
        </p>
        <p className="mt-2">
          Le risposte si preparano con l’AI, ma partono solo dopo una tua conferma. La password resta cifrata
          sul computer e non entra nel backup.
        </p>
      </aside>

      {composing && (
        <ReplyModal
          accounts={accounts}
          initialAccountId={activeAccount?.id ?? accounts[0]?.id ?? null}
          prefill={{ to: '', cc: '', subject: '', text: '', replyToMessageId: null }}
          onClose={() => setComposing(false)}
          onSent={() => setComposing(false)}
          onGenerateDraft={() => copyNewToDrafts()}
        />
      )}
      {reporting && selected && (
        <ReportModal message={selected} kind={reporting} onClose={() => setReporting(null)} />
      )}
      {replyTo && (
        <ReplyModal
          accounts={accounts}
          initialAccountId={accounts.find((a) => a.id === replyTo.accountId)?.id ?? accounts[0]?.id ?? null}
          prefill={replyPrefill(replyTo)}
          onClose={() => setReplyTo(null)}
          onSent={() => setReplyTo(null)}
          onGenerateDraft={() => copyToDrafts(replyTo)}
        />
      )}
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1 text-slate-400 text-xs">
      {label}
      {children}
    </label>
  )
}

/** Nuovo task, nota o documento dall'email: testo precompilato e modificabile, conferma prima di creare. */
function ReportModal({
  message,
  kind,
  onClose,
}: {
  message: MailMessage
  kind: ReportKind
  onClose: () => void
}) {
  const toast = useToast()
  const [title, setTitle] = useState(() =>
    reportTitle(message)
      .replace(/^Segnalazione: /, '')
      .slice(0, 300),
  )
  const [content, setContent] = useState(() => reportBody(message))
  const [busy, setBusy] = useState(false)
  const name = kind === 'task' ? 'task' : kind === 'note' ? 'nota' : 'documento'

  const create = () => {
    if (!title.trim()) return toast('error', 'Il titolo è obbligatorio.')
    void askConfirm({
      title: `Creare ${kind === 'task' ? 'il task' : kind === 'note' ? 'la nota' : 'il documento'}?`,
      text: `Titolo: ${title.trim()}\nIl contenuto è copiato dall’email. L’email ricorderà che è stata segnalata.`,
      confirmLabel: 'Crea',
    }).then(async (ok) => {
      if (!ok) return
      setBusy(true)
      try {
        await window.desktop.mail.report(message.id, kind, { title: title.trim(), content })
        toast('info', 'Creato.')
        onClose()
      } catch (error) {
        toast('error', error instanceof Error ? error.message : 'Creazione non riuscita.')
      } finally {
        setBusy(false)
      }
    })
  }

  return (
    <Modal title={`Nuovo ${name} dall’email`} onClose={onClose} wide>
      <div className="space-y-3">
        <p className="text-slate-500 text-xs">
          Da: {message.from || '—'} · {formatDate(message.date)}
        </p>
        <Field label="Titolo">
          <input className={`${field} w-full`} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Contenuto">
          <textarea
            className={`${field} w-full`}
            rows={14}
            value={content}
            onChange={(e) => setContent(e.target.value)}
          />
        </Field>
        <div className="flex gap-2">
          <button type="button" className={btnPrimary} disabled={busy} onClick={create}>
            Crea {name}
          </button>
          <button type="button" className={btnSecondary} onClick={onClose}>
            Annulla
          </button>
        </div>
      </div>
    </Modal>
  )
}

/** Destinatario, oggetto e riferimento per rispondere a un'email ricevuta. */
function replyPrefill(message: MailMessage): ReplyPrefill {
  const subject = messageSubject(message)
  return {
    to: addressOf(message.from),
    cc: '',
    subject: subject.toLowerCase().startsWith('re:') ? subject : `Re: ${subject}`,
    text: '',
    replyToMessageId: message.messageId.startsWith('<') ? message.messageId : null,
  }
}
