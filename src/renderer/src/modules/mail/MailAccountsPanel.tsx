import {
  MAIL_PRESETS,
  MAIL_SECURITY_LABEL,
  type MailAccountInput,
  type MailPreset,
  validateMailAccountInput,
} from '@shared/mail'
import type { MailAccount, MailSecurity } from '@shared/types'
import { useAtomValue } from 'jotai'
import { Pencil } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import {
  askConfirm,
  btnPrimary,
  btnSecondary,
  field,
  iconBtn,
  ListRow,
  listBox,
  Modal,
  useToast,
} from '../../components/ui'
import { mailAccountsAtom } from '../../store/atoms'

/** Caselle di posta: elenco, nuova casella e modifica. Vive in Impostazioni → Email. */
export function MailAccountsPanel() {
  const accounts = useAtomValue(mailAccountsAtom)
  const [editing, setEditing] = useState<MailAccount | 'new' | null>(null)
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <p className="mr-auto text-slate-300 text-sm">Caselle collegate ({accounts.length})</p>
        <button type="button" className={btnPrimary} onClick={() => setEditing('new')}>
          Nuova casella
        </button>
      </div>
      <ul className={listBox}>
        {accounts.map((a) => (
          <ListRow
            key={a.id}
            title={a.name}
            subtitle={`${a.user} · ${a.imapHost}`}
            actions={
              <button
                type="button"
                className={iconBtn}
                title="Modifica"
                aria-label={`Modifica ${a.name}`}
                onClick={() => setEditing(a)}
              >
                <Pencil size={15} />
              </button>
            }
          />
        ))}
        {accounts.length === 0 && (
          <li className="px-3 py-3 text-slate-500 text-sm">
            Nessuna casella. Aggiungine una per leggere e inviare dalla Posta.
          </li>
        )}
      </ul>
      {editing && (
        <AccountModal
          account={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => setEditing(null)}
        />
      )}
    </div>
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

function Field({ label, children }: { label: string; children: ReactNode }) {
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
