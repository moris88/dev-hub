import { type CheckIssue, runLocalChecks } from '@shared/email/checks'
import {
  DETAIL_LEVELS,
  type EmailOption,
  LANGUAGES,
  PERSONAS,
  STRUCTURES,
  TONES,
} from '@shared/email/options'
import { REDACTION_LABELS } from '@shared/email/redact'
import type { EmailAiRequest, EmailAiResult } from '@shared/ipc'
import type { EmailDraft } from '@shared/types'
import { useAtomValue } from 'jotai'
import {
  ChevronRight,
  ClipboardPaste,
  Copy,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Undo2,
  Wand2,
} from 'lucide-react'
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { AiEngineSwitch } from '../../components/AiEngineSwitch'
import { TagInput } from '../../components/tags'
import {
  btnPrimary,
  btnSecondary,
  chip,
  field,
  fieldFixed,
  Label,
  Markdown,
  SectionTitle,
  useToast,
} from '../../components/ui'
import { copyEmail } from '../../lib/emailCopy'
import { loadEmailPrefs, parseTerms } from '../../lib/emailPrefs'
import { useAiEngineChoice } from '../../lib/useAiEngineChoice'
import { mailAccountsAtom } from '../../store/atoms'
import { markdownToPlain, ReplyModal } from '../mail/ReplyModal'

const cleanError = (e: unknown): string =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

const SEVERITY_STYLE: Record<CheckIssue['severity'], string> = {
  error: 'border-red-900 bg-red-950/30 text-red-200',
  warning: 'border-amber-800 bg-amber-950/30 text-amber-200',
  info: 'border-slate-700 bg-slate-900 text-slate-300',
}

function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: EmailOption[]
  onChange: (id: string) => void
}) {
  return (
    <Label text={label}>
      <select className={field} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </Label>
  )
}

function Block({
  title,
  children,
  action,
  collapsible = false,
}: {
  title: string
  children: ReactNode
  action?: ReactNode
  /** Sezione a fisarmonica, chiusa all'apertura. */
  collapsible?: boolean
}) {
  const [open, setOpen] = useState(!collapsible)
  return (
    <section className="space-y-3 border border-slate-800 bg-slate-900/40 p-4" aria-label={title}>
      <div className="flex items-center justify-between gap-3">
        {collapsible ? (
          <button
            type="button"
            aria-expanded={open}
            className="flex items-center gap-1.5 text-left"
            onClick={() => setOpen((o) => !o)}
          >
            <ChevronRight size={14} className={`transition-transform ${open ? 'rotate-90' : ''}`} />
            <SectionTitle>{title}</SectionTitle>
          </button>
        ) : (
          <SectionTitle>{title}</SectionTitle>
        )}
        {action}
      </div>
      {open && children}
    </section>
  )
}

/** Editor di una bozza: salva da solo poco dopo ogni modifica; le operazioni AI passano dal processo principale. */
export function EmailEditor({
  email,
  onSave,
  onTrash,
  hasKey,
}: {
  email: EmailDraft
  onSave: (e: EmailDraft) => Promise<EmailDraft>
  onTrash: (e: EmailDraft) => void
  hasKey: boolean
}) {
  const toast = useToast()
  const [engine, setEngine] = useAiEngineChoice('devhub.email.aiEngine')
  const canAi = hasKey || engine === 'claude-code'
  const [local, setLocal] = useState(email)
  const latest = useRef(email)
  const dirty = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const flush = useCallback(async () => {
    clearTimeout(timer.current)
    if (!dirty.current) return
    dirty.current = false
    try {
      await onSave(latest.current)
    } catch (e) {
      dirty.current = true
      toast('error', `Bozza non salvata: ${cleanError(e)}`)
    }
  }, [onSave, toast])

  const update = useCallback(
    (patch: Partial<EmailDraft>) => {
      latest.current = { ...latest.current, ...patch }
      dirty.current = true
      setLocal(latest.current)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => void flush(), 600)
    },
    [flush],
  )

  // Cambiando bozza (o uscendo dalla sezione) le modifiche in sospeso vengono salvate.
  useEffect(() => () => void flush(), [flush])

  const [busy, setBusy] = useState('')
  const [redactions, setRedactions] = useState<Record<string, number>>({})
  const [issues, setIssues] = useState<CheckIssue[] | null>(null)
  const [review, setReview] = useState('')
  const [reviseText, setReviseText] = useState('')
  const [editingResult, setEditingResult] = useState(false)
  const mailAccounts = useAtomValue(mailAccountsAtom)
  const [mailing, setMailing] = useState(false)
  const [history, setHistory] = useState<string[]>([])

  // I controlli valgono per il testo attuale: se cambia, il risultato vecchio non è più vero.
  // biome-ignore lint/correctness/useExhaustiveDependencies: si azzerano solo quando cambia il testo
  useEffect(() => {
    setIssues(null)
    setReview('')
  }, [local.draft, local.result, local.subject])

  const ai = async (name: string, request: EmailAiRequest): Promise<EmailAiResult | null> => {
    setBusy(name)
    try {
      const r = await window.desktop.emails.ai({ ...request, engine })
      // Genera e oggetto sono due chiamate: il riepilogo tiene il massimo per tipo, così la seconda non cancella la prima.
      setRedactions((prev) => {
        const next = { ...prev }
        for (const [type, n] of Object.entries(r.redactions)) next[type] = Math.max(next[type] ?? 0, n)
        return next
      })
      return r
    } catch (e) {
      toast('error', cleanError(e))
      return null
    } finally {
      setBusy('')
    }
  }

  const setResult = (result: string, patch: Partial<EmailDraft> = {}) => {
    const previous = latest.current.result
    if (previous && previous !== result) setHistory((h) => [...h.slice(-19), previous])
    update({ result, ...patch })
  }

  const subjectFor = async (result: string) => {
    const r = await ai('subject', {
      kind: 'subject',
      input: { context: local.context, draft: local.draft, result, language: local.language },
    })
    if (r) update({ subject: r.text })
  }

  const generate = async () => {
    const prefs = loadEmailPrefs()
    setRedactions({})
    const r = await ai('generate', {
      kind: 'generate',
      input: {
        mode: local.mode,
        persona: local.persona,
        tone: local.tone,
        detail: local.detail,
        language: local.language,
        structure: local.structure,
        keywords: local.keywords,
        context: local.context,
        draft: local.draft,
        instructions: local.instructions,
        extraPrompt: prefs.extraPrompt,
      },
    })
    if (!r) return
    setResult(r.text, { resultSource: local.mode })
    setEditingResult(false)
    if (local.generateSubject && !local.subject) await subjectFor(r.text)
  }

  const revise = async () => {
    const r = await ai('revise', {
      kind: 'revise',
      input: { result: local.result, instructions: reviseText, language: local.language },
    })
    if (!r) return
    setResult(r.text)
    setReviseText('')
  }

  const makeTitle = async () => {
    const r = await ai('title', {
      kind: 'title',
      input: { context: local.context, draft: local.draft || local.instructions },
    })
    if (r) update({ title: r.text })
  }

  const askReview = async () => {
    const r = await ai('review', {
      kind: 'review',
      input: {
        draft: local.result || local.draft,
        subject: local.subject,
        context: local.context,
        tone: local.tone,
        language: local.language,
      },
    })
    if (r) setReview(r.text)
  }

  const runChecks = () =>
    setIssues(
      runLocalChecks(
        { subject: local.subject, body: local.result || local.draft },
        parseTerms(loadEmailPrefs().forbiddenTerms),
      ),
    )

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText()
      update({ context: local.context ? `${local.context}\n${text}` : text })
    } catch {
      toast('error', 'Impossibile leggere gli appunti.')
    }
  }

  const copy = async (what: 'email' | 'subject') => {
    try {
      if (what === 'email') await copyEmail(local.result)
      else await navigator.clipboard.writeText(local.subject)
      toast('success', what === 'email' ? 'Email copiata negli appunti.' : 'Oggetto copiato negli appunti.')
    } catch {
      toast('error', 'Impossibile scrivere negli appunti.')
    }
  }

  const working = busy !== ''
  const redactionText = Object.entries(redactions)
    .map(([type, n]) => `${n} ${REDACTION_LABELS[type] ?? type}`)
    .join(', ')
  const canGenerate = local.mode === 'refine' ? !!local.draft.trim() : !!local.instructions.trim()

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-1">
      <div className="flex flex-wrap items-center gap-2">
        <input
          aria-label="Titolo della bozza"
          className={`${fieldFixed} min-w-0 flex-1`}
          placeholder="Titolo (lascialo vuoto per usare l'oggetto)"
          value={local.title}
          onChange={(e) => update({ title: e.target.value })}
        />
        <button
          type="button"
          className={btnSecondary}
          disabled={working || !canAi}
          onClick={() => void makeTitle()}
        >
          {busy === 'title' ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />} Titolo
          con AI
        </button>
        <button type="button" className={btnSecondary} onClick={() => onTrash(local)}>
          <Trash2 size={14} /> Elimina
        </button>
      </div>

      <TagInput
        label="Tag della bozza"
        className="w-full shrink-0"
        tags={local.tags}
        onChange={(tags) => update({ tags })}
      />

      <Block
        title="Email ricevuta"
        collapsible
        action={
          <button type="button" className={btnSecondary} onClick={() => void paste()}>
            <ClipboardPaste size={14} /> Incolla
          </button>
        }
      >
        <textarea
          aria-label="Email ricevuta o conversazione"
          className={`${field} min-h-24 resize-y`}
          rows={5}
          placeholder="Incolla qui l'email a cui rispondere o la conversazione (facoltativo)"
          value={local.context}
          onChange={(e) => update({ context: e.target.value })}
        />
      </Block>

      <Block title="La tua risposta">
        <div role="group" aria-label="Modalità" className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={local.mode === 'refine'}
            className={chip(local.mode === 'refine')}
            onClick={() => update({ mode: 'refine' })}
          >
            Ho già una bozza
          </button>
          <button
            type="button"
            aria-pressed={local.mode === 'write'}
            className={chip(local.mode === 'write')}
            onClick={() => update({ mode: 'write' })}
          >
            Scrivila da zero
          </button>
        </div>
        {local.mode === 'refine' ? (
          <textarea
            aria-label="Bozza"
            className={`${field} field-sizing-content min-h-40 resize-y`}
            placeholder="Scrivi la bozza: l'AI la rifinisce nel tono e nella lingua scelti"
            value={local.draft}
            onChange={(e) => update({ draft: e.target.value })}
          />
        ) : (
          <textarea
            aria-label="Indicazioni"
            className={`${field} field-sizing-content min-h-24 resize-y`}
            placeholder="Cosa vuoi dire? Es.: conferma la call di giovedì, chiedi i log dell'errore, proponi un'alternativa"
            value={local.instructions}
            onChange={(e) => update({ instructions: e.target.value })}
          />
        )}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Select
            label="Chi scrive"
            value={local.persona}
            options={PERSONAS}
            onChange={(persona) => update({ persona })}
          />
          <Select label="Tono" value={local.tone} options={TONES} onChange={(tone) => update({ tone })} />
          <Select
            label="Dettaglio"
            value={local.detail}
            options={DETAIL_LEVELS}
            onChange={(detail) => update({ detail })}
          />
          <Select
            label="Lingua"
            value={local.language}
            options={LANGUAGES}
            onChange={(language) => update({ language })}
          />
          <Select
            label="Struttura"
            value={local.structure}
            options={STRUCTURES}
            onChange={(structure) => update({ structure })}
          />
          <Label text="Parole chiave">
            <input
              className={field}
              placeholder="es. scadenza, preventivo"
              value={local.keywords}
              onChange={(e) => update({ keywords: e.target.value })}
            />
          </Label>
        </div>
        <label className="flex items-center gap-2 text-slate-300 text-sm">
          <input
            type="checkbox"
            checked={local.generateSubject}
            onChange={(e) => update({ generateSubject: e.target.checked })}
          />
          Genera anche l'oggetto
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={btnPrimary}
            disabled={working || !canAi || !canGenerate}
            onClick={() => void generate()}
          >
            {busy === 'generate' ? <Loader2 size={14} className="animate-spin" /> : <Wand2 size={14} />}{' '}
            {local.result ? 'Rigenera email' : 'Genera email'}
          </button>
          <AiEngineSwitch engine={engine} onChange={setEngine} />
          <button type="button" className={btnSecondary} onClick={runChecks}>
            <ShieldCheck size={14} /> Controlla
          </button>
          <button
            type="button"
            className={btnSecondary}
            disabled={working || !canAi || !(local.result || local.draft).trim()}
            onClick={() => void askReview()}
          >
            {busy === 'review' ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}{' '}
            Suggerimenti AI
          </button>
          {!canAi && (
            <span className="text-amber-300 text-sm">
              Manca la chiave API: Impostazioni → Intelligenza artificiale.
            </span>
          )}
        </div>
        {redactionText && (
          <p role="status" className="border border-slate-700 bg-slate-900 px-3 py-2 text-slate-300 text-sm">
            Prima dell'invio ad Anthropic ho sostituito con segnaposto: {redactionText}. Nel testo restituito
            i valori veri sono stati rimessi.
          </p>
        )}
        {issues && (
          <ul aria-label="Esito dei controlli" className="space-y-1">
            {issues.length === 0 && (
              <li className="border border-emerald-700 bg-emerald-950/30 px-3 py-2 text-emerald-200 text-sm">
                Nessun problema trovato.
              </li>
            )}
            {issues.map((i) => (
              <li key={i.id} className={`border px-3 py-2 text-sm ${SEVERITY_STYLE[i.severity]}`}>
                {i.message}
              </li>
            ))}
          </ul>
        )}
        {review && (
          <div className="border border-slate-700 bg-slate-900 px-3 py-2">
            <p className="mb-1 font-medium text-slate-300 text-xs">Suggerimenti dell'AI</p>
            <Markdown>{review}</Markdown>
          </div>
        )}
      </Block>

      {local.result && (
        <Block
          title="Email pronta"
          action={
            <div className="flex gap-2">
              <button
                type="button"
                className={btnSecondary}
                disabled={history.length === 0}
                onClick={() => {
                  const previous = history[history.length - 1]
                  if (previous === undefined) return
                  setHistory((h) => h.slice(0, -1))
                  update({ result: previous })
                }}
              >
                <Undo2 size={14} /> Annulla modifica
              </button>
              <button type="button" className={btnSecondary} onClick={() => setEditingResult((v) => !v)}>
                {editingResult ? 'Anteprima' : 'Modifica testo'}
              </button>
              <button
                type="button"
                className={btnSecondary}
                onClick={() =>
                  mailAccounts.length > 0
                    ? setMailing(true)
                    : toast('error', 'Aggiungi prima una casella nella scheda Posta.')
                }
              >
                Invia per posta
              </button>
              {mailing && (
                <ReplyModal
                  accounts={mailAccounts}
                  initialAccountId={
                    mailAccounts.find((a) => a.id === local.reply?.accountId)?.id ??
                    mailAccounts[0]?.id ??
                    null
                  }
                  prefill={{
                    to: local.reply?.to ?? '',
                    cc: local.reply?.cc ?? '',
                    subject: local.subject || local.reply?.subject || '',
                    text: markdownToPlain(local.result || local.draft),
                    replyToMessageId: local.reply?.replyToMessageId ?? null,
                  }}
                  onClose={() => setMailing(false)}
                  onSent={() => setMailing(false)}
                />
              )}
              <button type="button" className={btnPrimary} onClick={() => void copy('email')}>
                <Copy size={14} /> Copia email
              </button>
            </div>
          }
        >
          <div className="flex flex-wrap items-end gap-2">
            <Label text="Oggetto" className="min-w-0 flex-1">
              <input
                aria-label="Oggetto"
                className={field}
                value={local.subject}
                onChange={(e) => update({ subject: e.target.value })}
              />
            </Label>
            <button
              type="button"
              className={btnSecondary}
              disabled={working || !canAi}
              onClick={() => void subjectFor(local.result)}
            >
              {busy === 'subject' ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}{' '}
              Genera oggetto
            </button>
            <button
              type="button"
              className={btnSecondary}
              disabled={!local.subject}
              onClick={() => void copy('subject')}
            >
              <Copy size={14} /> Copia oggetto
            </button>
          </div>
          {editingResult ? (
            <textarea
              aria-label="Testo dell'email"
              className={`${field} min-h-48 resize-y font-mono`}
              rows={12}
              value={local.result}
              onChange={(e) => update({ result: e.target.value })}
            />
          ) : (
            <div className="border border-slate-800 bg-slate-950 p-4">
              <Markdown>{local.result}</Markdown>
            </div>
          )}
          <div className="flex flex-wrap items-end gap-2">
            <Label text="Chiedi una modifica" className="min-w-0 flex-1">
              <input
                aria-label="Istruzioni di modifica"
                className={field}
                placeholder="Es.: più breve, aggiungi la scadenza di venerdì, tono meno formale"
                value={reviseText}
                onChange={(e) => setReviseText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && reviseText.trim() && !working && void revise()}
              />
            </Label>
            <button
              type="button"
              className={btnSecondary}
              disabled={working || !canAi || !reviseText.trim()}
              onClick={() => void revise()}
            >
              {busy === 'revise' ? <Loader2 size={14} className="animate-spin" /> : <Wand2 size={14} />}{' '}
              Applica
            </button>
          </div>
        </Block>
      )}
    </div>
  )
}
