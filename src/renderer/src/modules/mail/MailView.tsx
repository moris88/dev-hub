import {
  MAIL_PRESETS,
  MAIL_REPLY_INSTRUCTIONS_MAX,
  MAIL_SECURITY_LABEL,
  type MailAccountInput,
  type MailPreset,
  messageSubject,
  type ReportKind,
  reportBody,
  reportTitle,
  validateMailAccountInput,
} from '@shared/mail'
import type { MailAccount, MailMessage, MailSecurity } from '@shared/types'
import { useAtomValue } from 'jotai'
import { useEffect, useState } from 'react'
import { askConfirm, btnPrimary, btnSecondary, field, Modal, useToast } from '../../components/ui'
import { mailAccountsAtom, mailMessagesAtom } from '../../store/atoms'

const IMPORTED = 'imported'
const TRASHED = 'trashed'

/** Address di una riga «Nome <indirizzo>», o la riga intera se non ha parentesi. */
const addressOf = (raw: string): string => {
  const match = raw.match(/<([^>]+)>/)
  return (match?.[1] ?? raw).split(',')[0]?.trim() ?? ''
}

const formatDate = (iso: string | null): string =>
  iso ? new Date(iso).toLocaleString('it-IT') : 'data non indicata'

const redactionsText = (r: Record<string, number>): string => {
  const parts = Object.entries(r).map(([type, n]) => `${n} ${type.toLowerCase()}`)
  return parts.length ? parts.join(', ') : 'nessun dato personale rilevato'
}

/** Posta: caselle configurate, email ricevute (in sola lettura), importate, cestino, segnalazioni, risposte e invio. */
export function MailView() {
  const accounts = useAtomValue(mailAccountsAtom)
  const messages = useAtomValue(mailMessagesAtom)
  const toast = useToast()
  const [filter, setFilter] = useState<string>('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editing, setEditing] = useState<MailAccount | 'new' | null>(null)
  const [replyTo, setReplyTo] = useState<MailMessage | null>(null)
  const [pasting, setPasting] = useState(false)
  const [reporting, setReporting] = useState<ReportKind | null>(null)
  const [busy, setBusy] = useState(false)

  const visible = messages
    .filter((m) => (filter === TRASHED ? Boolean(m.deletedAt) : !m.deletedAt))
    .filter((m) => {
      if (filter === '' || filter === TRASHED) return true
      if (filter === IMPORTED) return m.accountId === null
      return m.accountId === filter
    })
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

  const importFiles = () =>
    run('Importazione', async () => {
      const r = await window.desktop.mail.importFiles()
      return r.cancelled ? undefined : `Importate ${r.imported} email.`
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

  const restore = (m: MailMessage) =>
    run('Ripristino', async () => {
      await window.desktop.mail.trash(m.id, false)
      return 'Email ripristinata.'
    })

  const purge = (m: MailMessage) => {
    void askConfirm({
      title: 'Eliminare per sempre?',
      text: `«${messageSubject(m)}» viene tolta dall’app in modo definitivo. Le segnalazioni già create (task, note, documenti) restano.`,
      confirmLabel: 'Elimina per sempre',
      danger: true,
    }).then((ok) => {
      if (!ok) return
      void run('Eliminazione', async () => {
        await window.desktop.mail.purge(m.id)
        setSelectedId(null)
        return 'Email eliminata.'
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
          <option value={IMPORTED}>Importate</option>
          <option value={TRASHED}>Cestino</option>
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
          <button type="button" className={btnSecondary} disabled={busy} onClick={() => void importFiles()}>
            Importa .eml
          </button>
          <button type="button" className={btnSecondary} onClick={() => setPasting(true)}>
            Incolla email
          </button>
          {activeAccount && (
            <button type="button" className={btnSecondary} onClick={() => setEditing(activeAccount)}>
              Casella
            </button>
          )}
          <button type="button" className={btnSecondary} onClick={() => setEditing('new')}>
            Nuova casella
          </button>
        </div>
        {accounts.length === 0 && (
          <p className="text-slate-500 text-xs">
            Aggiungi una casella per leggere e inviare dall’app, oppure importa o incolla email.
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
          {visible.length === 0 && (
            <li className="px-3 text-slate-500 text-sm">
              {filter === TRASHED ? 'Il cestino è vuoto.' : 'Nessuna email.'}
            </li>
          )}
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
            {selected.deletedAt ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={btnPrimary}
                  disabled={busy}
                  onClick={() => void restore(selected)}
                >
                  Ripristina
                </button>
                <button
                  type="button"
                  className={btnSecondary}
                  disabled={busy}
                  onClick={() => purge(selected)}
                >
                  Elimina per sempre
                </button>
              </div>
            ) : (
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
            )}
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

      {editing && (
        <AccountModal
          account={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(a) => {
            setFilter(a.id)
            setEditing(null)
          }}
        />
      )}
      {pasting && (
        <PasteModal
          onClose={() => setPasting(false)}
          onImported={(m) => {
            setSelectedId(m.id)
            setPasting(false)
          }}
        />
      )}
      {reporting && selected && (
        <ReportModal message={selected} kind={reporting} onClose={() => setReporting(null)} />
      )}
      {replyTo && (
        <ReplyModal
          message={replyTo}
          accounts={accounts}
          onClose={() => setReplyTo(null)}
          onSent={() => setReplyTo(null)}
        />
      )}
    </div>
  )
}

/** Incolla il testo grezzo di un'email (intestazioni e corpo, come in un file .eml). */
function PasteModal({ onClose, onImported }: { onClose: () => void; onImported: (m: MailMessage) => void }) {
  const toast = useToast()
  const [raw, setRaw] = useState('')
  const [busy, setBusy] = useState(false)

  const save = async () => {
    if (!raw.trim()) return toast('error', 'Incolla il testo dell’email.')
    setBusy(true)
    try {
      onImported(await window.desktop.mail.importRaw(raw))
      toast('info', 'Email importata.')
    } catch (error) {
      toast('error', error instanceof Error ? error.message : 'Importazione non riuscita.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Incolla email" onClose={onClose} wide>
      <div className="space-y-3">
        <p className="text-slate-500 text-xs">
          Incolla il sorgente dell’email, con le intestazioni (Da, A, Oggetto, Data) e il corpo.
        </p>
        <textarea
          className={`${field} w-full font-mono text-xs`}
          rows={14}
          placeholder={'From: cliente@esempio.it\nSubject: ...\n\nTesto del messaggio'}
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
        />
        <button type="button" className={btnPrimary} disabled={busy} onClick={() => void save()}>
          Importa
        </button>
      </div>
    </Modal>
  )
}

/** Form generico per qualunque casella, con preset opzionali. La password non si rilegge: si lascia vuota per tenerla. */
function AccountModal({
  account,
  onClose,
  onSaved,
}: {
  account: MailAccount | null
  onClose: () => void
  onSaved: (a: MailAccount) => void
}) {
  const toast = useToast()
  const [preset, setPreset] = useState<MailPreset>(MAIL_PRESETS[0] as MailPreset)
  const [form, setForm] = useState<MailAccountInput & { password: string }>(() =>
    account
      ? { ...account, password: '' }
      : {
          name: '',
          imapHost: '',
          imapPort: 993,
          imapSecurity: 'ssl',
          smtpHost: '',
          smtpPort: 465,
          smtpSecurity: 'ssl',
          user: '',
          password: '',
        },
  )
  const [busy, setBusy] = useState(false)
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  const applyPreset = (id: string) => {
    const p = MAIL_PRESETS.find((x) => x.id === id) ?? (MAIL_PRESETS[0] as MailPreset)
    setPreset(p)
    setForm((f) => ({
      ...f,
      imapHost: p.imapHost,
      imapPort: p.imapPort,
      imapSecurity: p.imapSecurity,
      smtpHost: p.smtpHost,
      smtpPort: p.smtpPort,
      smtpSecurity: p.smtpSecurity,
    }))
  }

  const payload = (): MailAccountInput => {
    const { password: _password, ...rest } = form
    return rest
  }

  const test = async () => {
    if (!form.password) return toast('error', 'Inserisci la password per provare la connessione.')
    setBusy(true)
    try {
      const r = await window.desktop.mail.test({ ...payload(), password: form.password })
      toast(
        r.imap.ok && r.smtp.ok ? 'info' : 'error',
        `Posta in arrivo: ${r.imap.message} · Posta in uscita: ${r.smtp.message}`,
      )
    } catch (error) {
      toast('error', error instanceof Error ? error.message : 'Prova non riuscita.')
    } finally {
      setBusy(false)
    }
  }

  const save = async () => {
    const problem = validateMailAccountInput({ ...payload(), id: account?.id })
    if (problem) return toast('error', problem)
    if (!account && !form.password) return toast('error', 'Inserisci la password della casella.')
    setBusy(true)
    try {
      const saved = await window.desktop.mail.accountSave({
        ...payload(),
        id: account?.id,
        password: form.password ? form.password : null,
      })
      toast('info', 'Casella salvata.')
      onSaved(saved)
    } catch (error) {
      toast('error', error instanceof Error ? error.message : 'Salvataggio non riuscito.')
    } finally {
      setBusy(false)
    }
  }

  const remove = () => {
    if (!account) return
    void askConfirm({
      title: `Eliminare la casella «${account.name}»?`,
      text: 'Le email già scaricate restano nell’app. Viene dimenticata solo la password salvata.',
      confirmLabel: 'Elimina casella',
      danger: true,
    }).then((ok) => {
      if (!ok) return
      void window.desktop.mail
        .accountRemove(account.id)
        .then(onClose)
        .catch((error: unknown) =>
          toast('error', error instanceof Error ? error.message : 'Eliminazione non riuscita.'),
        )
    })
  }

  return (
    <Modal title={account ? 'Casella di posta' : 'Nuova casella di posta'} onClose={onClose} wide>
      <div className="space-y-4">
        <label className="block space-y-1 text-slate-400 text-xs">
          Provider (suggerimento)
          <select
            className={`${field} w-full`}
            value={preset.id}
            onChange={(e) => applyPreset(e.target.value)}
          >
            {MAIL_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        {preset.note && <p className="text-slate-500 text-xs">{preset.note}</p>}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Nome della casella">
            <input
              className={`${field} w-full`}
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
            />
          </Field>
          <Field label="Utente o indirizzo">
            <input
              className={`${field} w-full`}
              value={form.user}
              onChange={(e) => set('user', e.target.value)}
            />
          </Field>
          <Field label="Server posta in arrivo (IMAP)">
            <input
              className={`${field} w-full`}
              value={form.imapHost}
              onChange={(e) => set('imapHost', e.target.value)}
            />
          </Field>
          <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-2">
            <Field label="Porta">
              <input
                className={`${field} w-full`}
                type="number"
                value={form.imapPort}
                onChange={(e) => set('imapPort', Number(e.target.value))}
              />
            </Field>
            <Field label="Sicurezza">
              <SecuritySelect value={form.imapSecurity} onChange={(v) => set('imapSecurity', v)} />
            </Field>
          </div>
          <Field label="Server posta in uscita (SMTP)">
            <input
              className={`${field} w-full`}
              value={form.smtpHost}
              onChange={(e) => set('smtpHost', e.target.value)}
            />
          </Field>
          <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-2">
            <Field label="Porta">
              <input
                className={`${field} w-full`}
                type="number"
                value={form.smtpPort}
                onChange={(e) => set('smtpPort', Number(e.target.value))}
              />
            </Field>
            <Field label="Sicurezza">
              <SecuritySelect value={form.smtpSecurity} onChange={(v) => set('smtpSecurity', v)} />
            </Field>
          </div>
          <Field label="Password">
            <input
              className={`${field} w-full`}
              type="password"
              autoComplete="new-password"
              placeholder={
                account ? 'Lascia vuoto per tenere quella salvata' : 'Password o password per le app'
              }
              value={form.password}
              onChange={(e) => set('password', e.target.value)}
            />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={btnSecondary} disabled={busy} onClick={() => void test()}>
            Prova connessione
          </button>
          <button type="button" className={btnPrimary} disabled={busy} onClick={() => void save()}>
            Salva
          </button>
          {account && (
            <button type="button" className={btnSecondary} onClick={remove}>
              Elimina casella
            </button>
          )}
        </div>
      </div>
    </Modal>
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

function SecuritySelect({ value, onChange }: { value: MailSecurity; onChange: (v: MailSecurity) => void }) {
  return (
    <select
      className={`${field} w-full`}
      value={value}
      onChange={(e) => onChange(e.target.value as MailSecurity)}
    >
      {(Object.keys(MAIL_SECURITY_LABEL) as MailSecurity[]).map((s) => (
        <option key={s} value={s}>
          {MAIL_SECURITY_LABEL[s]}
        </option>
      ))}
    </select>
  )
}

/**
 * Risposta: bozza con l'AI (con repo come contesto, oscuramento scelto dall'utente e anteprima), poi invio
 * solo dopo la conferma con casella, destinatario e oggetto in chiaro.
 */
function ReplyModal({
  message,
  accounts,
  onClose,
  onSent,
}: {
  message: MailMessage
  accounts: MailAccount[]
  onClose: () => void
  onSent: () => void
}) {
  const toast = useToast()
  const initialAccount = accounts.find((a) => a.id === message.accountId)?.id ?? accounts[0]?.id ?? ''
  const [accountId, setAccountId] = useState(initialAccount)
  const [to, setTo] = useState(addressOf(message.from))
  const [cc, setCc] = useState('')
  const [subject, setSubject] = useState(
    messageSubject(message).toLowerCase().startsWith('re:')
      ? messageSubject(message)
      : `Re: ${messageSubject(message)}`,
  )
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [repos, setRepos] = useState<{ id: string; name: string }[]>([])
  const [repoId, setRepoId] = useState('')
  const [redact, setRedact] = useState(true)
  const [instructions, setInstructions] = useState('')
  const [preview, setPreview] = useState<{
    text: string
    redactions: Record<string, number>
    redacted: boolean
  } | null>(null)
  const account = accounts.find((a) => a.id === accountId)

  useEffect(() => {
    void window.desktop.git.repos.list().then((list) => {
      if (Array.isArray(list)) setRepos(list.map((r) => ({ id: r.id, name: r.name })))
    })
  }, [])

  const aiInput = () => ({
    messageId: message.id,
    repoId: repoId || null,
    redact,
    instructions: instructions.slice(0, MAIL_REPLY_INSTRUCTIONS_MAX),
  })
  const repoName = repos.find((r) => r.id === repoId)?.name

  const showPreview = async () => {
    try {
      const p = await window.desktop.mail.replyContext(aiInput())
      setPreview({ text: p.text, redactions: p.redactions, redacted: p.redacted })
    } catch (error) {
      toast('error', error instanceof Error ? error.message : 'Anteprima non disponibile.')
    }
  }

  const draftWithAi = () => {
    const warning = redact
      ? 'I dati personali (indirizzi, telefoni e simili) saranno oscurati prima dell’invio.'
      : 'ATTENZIONE: i dati personali NON saranno oscurati e partiranno così come sono.'
    void askConfirm({
      title: 'Inviare il contenuto all’AI?',
      text: `Partono all’AI: l’email${repoName ? ` e il README della repo «${repoName}»` : ''}. ${warning}`,
      confirmLabel: 'Genera bozza',
    }).then(async (ok) => {
      if (!ok) return
      setBusy(true)
      try {
        const draft = await window.desktop.mail.replyDraft(aiInput())
        setSubject(draft.subject)
        setText(draft.text)
        toast(
          'info',
          `Bozza pronta. Dati oscurati: ${redactionsText(draft.redactions)}. Controllala prima di inviare.`,
        )
      } catch (error) {
        toast('error', error instanceof Error ? error.message : 'Bozza non riuscita.')
      } finally {
        setBusy(false)
      }
    })
  }

  const send = () => {
    if (!account) return toast('error', 'Configura prima una casella per inviare.')
    if (!to.trim() || !text.trim()) return toast('error', 'Destinatario e messaggio sono obbligatori.')
    void askConfirm({
      title: 'Inviare il messaggio?',
      text: `Da: ${account.user}\nA: ${to}${cc ? `\nCc: ${cc}` : ''}\nOggetto: ${subject}`,
      confirmLabel: 'Invia',
    }).then(async (ok) => {
      if (!ok) return
      setBusy(true)
      try {
        await window.desktop.mail.send({
          accountId: account.id,
          to,
          cc,
          subject,
          text,
          replyToMessageId: message.messageId.startsWith('<') ? message.messageId : null,
        })
        toast('info', 'Messaggio inviato.')
        onSent()
      } catch (error) {
        toast('error', error instanceof Error ? error.message : 'Invio non riuscito.')
      } finally {
        setBusy(false)
      }
    })
  }

  return (
    <Modal title="Rispondi" onClose={onClose} wide>
      <div className="space-y-3">
        <div className="space-y-3 border-slate-800 border-b pb-3">
          <p className="font-medium text-slate-200 text-sm">Bozza con l’AI</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Repo di contesto (facoltativo)">
              <select
                className={`${field} w-full`}
                value={repoId}
                onChange={(e) => setRepoId(e.target.value)}
              >
                <option value="">Nessuna</option>
                {repos.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </Field>
            <label className="flex items-end gap-2 pb-1 text-slate-300 text-sm">
              <input type="checkbox" checked={redact} onChange={(e) => setRedact(e.target.checked)} />
              Oscura i dati personali prima dell’AI
            </label>
          </div>
          {!redact && (
            <p className="text-amber-300 text-xs">
              I dati personali di questa email (e del README scelto) partiranno all’AI così come sono.
            </p>
          )}
          <Field label="Istruzioni (facoltative)">
            <input
              className={`${field} w-full`}
              maxLength={MAIL_REPLY_INSTRUCTIONS_MAX}
              placeholder="Es.: conferma la presa in carico e chiedi lo screenshot dell’errore"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnSecondary} onClick={() => void showPreview()}>
              Vedi cosa parte
            </button>
            <button type="button" className={btnSecondary} disabled={busy} onClick={draftWithAi}>
              Genera bozza
            </button>
          </div>
          {preview && (
            <div className="space-y-1">
              <p className="text-slate-500 text-xs">
                {preview.redacted
                  ? `Oscurato: ${redactionsText(preview.redactions)}.`
                  : 'Dati NON oscurati: il testo è inviato così com’è.'}
              </p>
              <pre className="max-h-56 overflow-auto whitespace-pre-wrap border-slate-800 border p-2 text-slate-300 text-xs">
                {preview.text}
              </pre>
            </div>
          )}
        </div>

        <Field label="Casella mittente">
          <select
            className={`${field} w-full`}
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.user})
              </option>
            ))}
          </select>
        </Field>
        <Field label="A">
          <input className={`${field} w-full`} value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
        <Field label="Cc">
          <input className={`${field} w-full`} value={cc} onChange={(e) => setCc(e.target.value)} />
        </Field>
        <Field label="Oggetto">
          <input className={`${field} w-full`} value={subject} onChange={(e) => setSubject(e.target.value)} />
        </Field>
        <Field label="Messaggio">
          <textarea
            className={`${field} w-full`}
            rows={8}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </Field>
        <button type="button" className={btnPrimary} disabled={busy || !accountId} onClick={send}>
          {busy ? 'Attendi…' : 'Invia'}
        </button>
      </div>
    </Modal>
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
