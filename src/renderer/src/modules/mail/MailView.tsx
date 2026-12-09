import { newEmail } from '@shared/factories'
import { emailForReply, messageSubject, type ReportKind, reportBody, reportTitle } from '@shared/mail'
import type { MailAccount, MailDirection, MailMessage } from '@shared/types'
import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { askConfirm, btnPrimary, btnSecondary, chip, field, Modal, useToast } from '../../components/ui'
import { loadEmailPrefs } from '../../lib/emailPrefs'
import {
  emailTabAtom,
  focusEmailAtom,
  mailAccountsAtom,
  mailMessagesAtom,
  selectedMailIdAtom,
  viewAtom,
} from '../../store/atoms'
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
  const [filter, setFilter] = useState<string>(() => loadEmailPrefs().defaultMailAccountId)
  const [fetching, setFetching] = useState(false)
  const [openMap, setOpenMap] = useState<Record<string, boolean>>({})
  const [box, setBox] = useState<MailDirection>('in')
  const [selectedId, setSelectedId] = useAtom(selectedMailIdAtom)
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
        reply: {
          accountId: message.accountId,
          ...pickReply(replyPrefill(message)),
        },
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

  const accountId = accounts.some((a) => a.id === filter) ? filter : (accounts[0]?.id ?? '')
  const activeAccount = accounts.find((a) => a.id === accountId) ?? null
  const visible = messages
    .filter((m) => m.accountId !== null && !m.deletedAt)
    .filter((m) => m.accountId === accountId)
    .filter((m) => m.direction === box)
    .sort((a, b) => (b.date ?? b.receivedAt).localeCompare(a.date ?? a.receivedAt))
  const selected = messages.find((m) => m.id === selectedId) ?? null
  // Conversazioni: le email della stessa catena (stessa radice) stanno in un'unica voce della lista.
  const threadOf = (m: MailMessage) => m.threadRoot ?? m.messageId
  const threads = (() => {
    const groups = new Map<string, MailMessage[]>()
    for (const m of visible) {
      const key = threadOf(m)
      groups.set(key, [...(groups.get(key) ?? []), m])
    }
    return [...groups.values()]
  })()
  const conversation = selected
    ? messages
        .filter(
          (m) => !m.deletedAt && m.accountId === selected.accountId && threadOf(m) === threadOf(selected),
        )
        .sort((a, b) => (a.date ?? a.receivedAt).localeCompare(b.date ?? b.receivedAt))
    : []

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

  const fetchMail = (account: MailAccount) => {
    setFetching(true)
    void run('Aggiornamento', async () => {
      const r = await window.desktop.mail.fetch(account.id)
      const news =
        r.added > 0 ? `${r.added} nuove email (su ${r.checked} controllate).` : 'Nessuna nuova email.'
      return r.removed > 0 ? `${news} ${r.removed} eliminate dalla casella, spostate nel cestino.` : news
    }).finally(() => setFetching(false))
  }

  /** Elimina l'intera conversazione (ricevute e inviate), come la mostra la lista. */
  const trash = (m: MailMessage) => {
    const thread = messages.filter(
      (x) => !x.deletedAt && x.accountId === m.accountId && threadOf(x) === threadOf(m),
    )
    void askConfirm({
      title: thread.length > 1 ? 'Spostare la conversazione nel cestino?' : 'Spostare l’email nel cestino?',
      text: `«${messageSubject(m)}»${
        thread.length > 1 ? ` (${thread.length} email)` : ''
      } non viene cancellata dalla casella: resta solo nell’app.`,
      confirmLabel: 'Sposta nel cestino',
      danger: true,
    }).then((ok) => {
      if (!ok) return
      void run('Operazione', async () => {
        for (const x of thread) await window.desktop.mail.trash(x.id, true)
        setSelectedId(null)
        return thread.length > 1 ? 'Conversazione nel cestino.' : 'Email nel cestino.'
      })
    })
  }

  return (
    <div className="grid h-full min-h-0 grid-cols-[17rem_minmax(0,1fr)] gap-4 px-6 py-5">
      <aside className="flex min-h-0 flex-col gap-3 border-slate-800 border-r pr-4">
        <h1 className="font-semibold text-slate-100 text-lg">Posta</h1>
        <select className={field} value={accountId} onChange={(e) => setFilter(e.target.value)}>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <button type="button" className={chip(box === 'in')} onClick={() => setBox('in')}>
            Ricevute
          </button>
          <button type="button" className={chip(box === 'out')} onClick={() => setBox('out')}>
            Inviate
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {activeAccount && (
            <button
              type="button"
              className={btnPrimary}
              disabled={busy || fetching}
              onClick={() => fetchMail(activeAccount)}
            >
              {fetching ? (
                <>
                  <Loader2 size={14} className="animate-spin" /> Aggiornamento…
                </>
              ) : (
                'Aggiorna'
              )}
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
          {threads.map((group) => {
            const head = group[0]
            if (!head) return null
            const active = group.some((m) => m.id === selectedId)
            return (
              <li key={threadOf(head)}>
                <button
                  type="button"
                  className={`w-full px-3 py-2 text-left text-sm ${active ? 'bg-slate-800 text-slate-100' : 'text-slate-300 hover:bg-slate-900'}`}
                  onClick={() => setSelectedId(head.id)}
                >
                  <span className="block truncate">
                    {messageSubject(head)}
                    {group.length > 1 && (
                      <span className="ml-2 text-slate-500 text-xs">({group.length})</span>
                    )}
                  </span>
                  <span className="block truncate text-slate-500 text-xs">
                    {box === 'out'
                      ? `A: ${addressOf(head.to) || 'destinatario sconosciuto'}`
                      : addressOf(head.from) || 'mittente sconosciuto'}
                  </span>
                </button>
              </li>
            )
          })}
          {visible.length === 0 && (
            <li className="px-3 text-slate-500 text-sm">
              {box === 'out' ? 'Nessuna email inviata.' : 'Nessuna email ricevuta.'}
            </li>
          )}
        </ul>
      </aside>

      <section className="min-h-0 overflow-y-auto">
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
                  <dd>
                    <AttachmentList message={selected} />
                  </dd>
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

            {conversation.length <= 1 && (
              <pre className="whitespace-pre-wrap break-words font-sans text-slate-200 text-sm leading-relaxed">
                {selected.text || '(corpo vuoto)'}
              </pre>
            )}
            {conversation.length > 1 && (
              <div className="space-y-2">
                <p className="text-slate-400 text-xs">Conversazione ({conversation.length} messaggi)</p>
                {conversation.map((m) => {
                  const open = openMap[m.id] ?? m.id === selectedId
                  const counterpart = m.direction === 'out' ? m.to : m.from
                  return (
                    <div key={m.id} className="border-slate-800 border">
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => {
                          setSelectedId(m.id)
                          setOpenMap((prev) => ({ ...prev, [m.id]: !open }))
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-slate-900"
                      >
                        <span className="text-slate-500">{open ? '▾' : '▸'}</span>
                        <span className="text-slate-300">
                          {m.direction === 'out' ? 'Inviata' : 'Ricevuta'}
                        </span>
                        <span className="truncate text-slate-400">{addressOf(counterpart) || '—'}</span>
                        <span className="ml-auto shrink-0 text-slate-500">{formatDate(m.date)}</span>
                      </button>
                      {open && (
                        <div className="space-y-2 border-slate-800 border-t px-3 py-2">
                          <dl className="grid grid-cols-[4rem_minmax(0,1fr)] gap-x-2 gap-y-1 text-slate-400 text-xs">
                            <dt>Da</dt>
                            <dd className="break-all text-slate-300">{m.from || '—'}</dd>
                            <dt>A</dt>
                            <dd className="break-all text-slate-300">{m.to || '—'}</dd>
                            {m.cc && (
                              <>
                                <dt>Cc</dt>
                                <dd className="break-all text-slate-300">{m.cc}</dd>
                              </>
                            )}
                          </dl>
                          <AttachmentList message={m} />
                          <pre className="whitespace-pre-wrap break-words font-sans text-slate-200 text-sm leading-relaxed">
                            {m.text || '(corpo vuoto)'}
                          </pre>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        ) : (
          <p className="text-slate-500 text-sm">Scegli un’email dalla lista.</p>
        )}
      </section>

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

/** Allegati di un'email: si scaricano nell'app solo al clic, poi si aprono dall'elenco degli allegati. */
function AttachmentList({ message }: { message: MailMessage }) {
  const toast = useToast()
  const [pending, setPending] = useState<number | null>(null)
  if (message.attachments.length === 0) return null

  const download = (index: number) => {
    setPending(index)
    window.desktop.mail
      .downloadAttachment(message.id, index)
      .then(() => toast('info', 'Allegato salvato tra gli allegati dell’app.'))
      .catch((error: unknown) =>
        toast('error', error instanceof Error ? error.message : 'Download non riuscito.'),
      )
      .finally(() => setPending(null))
  }

  // Se il file è stato tolto dall'app, si scarica di nuovo dal server.
  const open = (index: number, savedId: string) => {
    window.desktop.attachments.reveal(message.id, savedId).catch(() => download(index))
  }

  return (
    <ul className="space-y-1 text-xs">
      {message.attachments.map((a) => (
        <li key={a.index} className="flex flex-wrap items-center gap-2">
          <span className="break-all text-slate-300">{a.name}</span>
          <span className="text-slate-500">{Math.max(1, Math.round(a.size / 1024))} KB</span>
          {a.savedId ? (
            <button type="button" className={btnSecondary} onClick={() => open(a.index, a.savedId ?? '')}>
              Mostra nella cartella
            </button>
          ) : (
            <button
              type="button"
              className={btnSecondary}
              disabled={pending !== null || !message.accountId}
              onClick={() => download(a.index)}
            >
              {pending === a.index ? 'Scarico…' : 'Scarica'}
            </button>
          )}
        </li>
      ))}
    </ul>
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
/** Destinatari e filo di una risposta, da conservare con la bozza. */
const pickReply = (p: ReplyPrefill) => ({
  to: p.to,
  cc: p.cc,
  subject: p.subject,
  replyToMessageId: p.replyToMessageId,
})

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
