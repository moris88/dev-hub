import { composeHtml, escapeHtml } from '@shared/email/signature'
import type { MailAccount } from '@shared/types'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { askConfirm, btnPrimary, btnSecondary, field, Modal, useToast } from '../../components/ui'
import { loadEmailPrefs } from '../../lib/emailPrefs'
import { ContactPicker } from './ContactPicker'

/** Dati iniziali del messaggio: destinatario, oggetto e testo, poi modificabili. */
export interface ReplyPrefill {
  to: string
  cc: string
  subject: string
  text: string
  replyToMessageId: string | null
}

/** Testo di un'email scritta in Markdown, ridotto a testo semplice per l'invio. */
export function markdownToPlain(md: string): string {
  return md
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-*]\s+/gm, '- ')
    .trim()
}

/**
 * Invio di un messaggio con conferma (casella, destinatario, Cc e oggetto in chiaro).
 * Usato sia dalla posta sia dalle bozze AI, così l'invio è identico ovunque.
 */
export function ReplyModal({
  accounts,
  initialAccountId,
  prefill,
  onClose,
  onSent,
  onGenerateDraft,
}: {
  accounts: MailAccount[]
  initialAccountId: string | null
  prefill: ReplyPrefill
  onClose: () => void
  onSent: () => void
  /** Se presente, mostra «Genera bozza» (copia l'email in Bozze AI). */
  onGenerateDraft?: () => void
}) {
  const toast = useToast()
  const [accountId, setAccountId] = useState(initialAccountId ?? accounts[0]?.id ?? '')
  const [to, setTo] = useState(prefill.to)
  const [cc, setCc] = useState(prefill.cc)
  const [subject, setSubject] = useState(prefill.subject)
  const [text, setText] = useState(prefill.text)
  const [busy, setBusy] = useState(false)
  const [signature] = useState(() => loadEmailPrefs().signatureHtml)
  const [withSignature, setWithSignature] = useState(true)
  const [preview, setPreview] = useState(false)
  const account = accounts.find((a) => a.id === accountId)
  const html = withSignature ? composeHtml(text, signature) : null
  const previewHtml =
    html ?? `<div style="font-family: sans-serif">${escapeHtml(text).replace(/\r?\n/g, '<br>')}</div>`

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
          replyToMessageId: prefill.replyToMessageId,
          html,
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
    <Modal title="Invia messaggio" onClose={onClose} wide>
      <div className="space-y-3">
        {onGenerateDraft && (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={btnSecondary} onClick={onGenerateDraft}>
              Genera bozza
            </button>
            <span className="text-slate-500 text-xs">
              Copia l’email in Bozze AI, dove puoi generare la risposta con l’AI.
            </span>
          </div>
        )}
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
          <ContactPicker value={to} onChange={setTo} />
        </Field>
        <Field label="Cc">
          <ContactPicker value={cc} onChange={setCc} />
        </Field>
        <Field label="Oggetto">
          <input className={`${field} w-full`} value={subject} onChange={(e) => setSubject(e.target.value)} />
        </Field>
        <Field label="Messaggio">
          <textarea
            className={`${field} w-full`}
            rows={10}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          {signature.trim() && (
            <label className="flex items-center gap-2 text-slate-300 text-sm">
              <input
                type="checkbox"
                checked={withSignature}
                onChange={(e) => setWithSignature(e.target.checked)}
              />
              Aggiungi la firma
            </label>
          )}
          <button type="button" className={btnSecondary} onClick={() => setPreview((p) => !p)}>
            {preview ? 'Chiudi anteprima' : 'Anteprima'}
          </button>
        </div>
        {preview && (
          <iframe
            title="Anteprima email"
            sandbox=""
            srcDoc={previewHtml}
            className="h-96 w-full border border-slate-800 bg-white"
          />
        )}
        <button type="button" className={btnPrimary} disabled={busy || !accountId} onClick={send}>
          {busy ? 'Attendi…' : 'Invia'}
        </button>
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
