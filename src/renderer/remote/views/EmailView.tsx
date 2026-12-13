import type { EmailDraft, MailMessage } from '@shared/types'
import { useCallback, useState } from 'react'
import { api } from '../api'
import { btnPrimary, DetailBar, errorText, field, Label, Message, row, useLoad } from '../ui'

interface MailSummary {
  id: string
  from: string
  to: string
  subject: string
  date: string
  direction: string
  preview: string
}

/** Bozze (modificabili) e Posta (sola lettura delle email già scaricate). */
export function EmailView() {
  const [tab, setTab] = useState<'drafts' | 'mail'>('drafts')
  return (
    <div>
      <div className="grid grid-cols-2 border-slate-800 border-b">
        {(
          [
            ['drafts', 'Bozze'],
            ['mail', 'Posta'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`py-2 text-sm ${tab === id ? 'border-emerald-400 border-b-2 text-white' : 'text-slate-400'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'drafts' ? <Drafts /> : <Mail />}
    </div>
  )
}

function Drafts() {
  const load = useCallback(() => api.get<EmailDraft[]>('emails'), [])
  const { data, error, reload } = useLoad(load)
  const [open, setOpen] = useState<EmailDraft | null>(null)
  if (open)
    return (
      <DraftDetail
        draft={open}
        onClose={() => {
          setOpen(null)
          reload()
        }}
      />
    )
  return (
    <div>
      <div className="p-3">
        <button
          type="button"
          className={btnPrimary}
          onClick={() => void api.post<EmailDraft>('emails', {}).then(setOpen)}
        >
          Nuova bozza
        </button>
      </div>
      {error && <Message tone="error">{error}</Message>}
      {data?.length === 0 && <Message>Nessuna bozza.</Message>}
      <ul>
        {data?.map((d) => (
          <li key={d.id}>
            <button type="button" className={row} onClick={() => setOpen(d)}>
              <span className="min-w-0 flex-1">
                <span className="block truncate">{d.title || d.subject || '(senza titolo)'}</span>
                <span className="block truncate text-slate-500 text-xs">{d.subject}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function DraftDetail({ draft, onClose }: { draft: EmailDraft; onClose: () => void }) {
  const [d, setD] = useState(draft)
  const [error, setError] = useState<string | null>(null)
  const set = (k: 'title' | 'subject' | 'draft' | 'result', v: string) => setD((x) => ({ ...x, [k]: v }))
  const save = async () => {
    try {
      await api.patch(`emails/${d.id}`, {
        title: d.title,
        subject: d.subject,
        draft: d.draft,
        result: d.result,
      })
      onClose()
    } catch (e) {
      setError(errorText(e))
    }
  }
  return (
    <div>
      <DetailBar onBack={onClose}>
        <button type="button" className={btnPrimary} onClick={() => void save()}>
          Salva
        </button>
      </DetailBar>
      {error && <Message tone="error">{error}</Message>}
      <div className="space-y-3 p-3">
        <Label text="Titolo">
          <input className={field} value={d.title} onChange={(e) => set('title', e.target.value)} />
        </Label>
        <Label text="Oggetto">
          <input className={field} value={d.subject} onChange={(e) => set('subject', e.target.value)} />
        </Label>
        <Label text="Bozza">
          <textarea
            className={field}
            rows={8}
            value={d.draft}
            onChange={(e) => set('draft', e.target.value)}
          />
        </Label>
        <Label text="Testo finale">
          <textarea
            className={field}
            rows={10}
            value={d.result}
            onChange={(e) => set('result', e.target.value)}
          />
        </Label>
        <p className="text-slate-500 text-xs">La riscrittura con l'AI si usa dal PC.</p>
      </div>
    </div>
  )
}

function Mail() {
  const load = useCallback(() => api.get<MailSummary[]>('mail'), [])
  const { data, error } = useLoad(load)
  const [open, setOpen] = useState<MailMessage | null>(null)
  if (open)
    return (
      <div>
        <DetailBar onBack={() => setOpen(null)} />
        <div className="space-y-2 p-3 text-sm">
          <h2 className="font-semibold text-base text-slate-100">{open.subject || '(senza oggetto)'}</h2>
          <p className="text-slate-400">Da: {open.from}</p>
          <p className="text-slate-400">A: {open.to}</p>
          <pre className="whitespace-pre-wrap wrap-break-word pt-2 font-sans text-slate-200">{open.text}</pre>
        </div>
      </div>
    )
  return (
    <div>
      {error && <Message tone="error">{error}</Message>}
      {data?.length === 0 && <Message>Nessuna email scaricata.</Message>}
      <ul>
        {data?.map((m) => (
          <li key={m.id}>
            <button
              type="button"
              className={row}
              onClick={() => void api.get<MailMessage>(`mail/${m.id}`).then(setOpen)}
            >
              <span className="min-w-0 flex-1">
                <span className="flex gap-2">
                  <span className="min-w-0 flex-1 truncate text-slate-400 text-xs">
                    {m.direction === 'out' ? `A: ${m.to}` : m.from}
                  </span>
                  <span className="shrink-0 text-slate-500 text-xs">
                    {new Date(m.date).toLocaleDateString('it-IT')}
                  </span>
                </span>
                <span className="block truncate">{m.subject || '(senza oggetto)'}</span>
                <span className="block truncate text-slate-500 text-xs">{m.preview}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
