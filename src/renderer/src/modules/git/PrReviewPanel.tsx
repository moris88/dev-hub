import {
  anchorOf,
  type CommentSide,
  type CommentThread,
  groupThreads,
  orphanThreads,
  type PendingComment,
  type PrReviewDetail,
  type PrReviewFile,
  parsePatch,
  REVIEW_EVENTS,
  type ReviewEvent,
  threadsFor,
} from '@shared/pr-review'
import { ArrowLeft, ExternalLink, MessageSquarePlus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Checkbox } from '../../components/Checkbox'
import {
  Badge,
  btnPrimary,
  btnSecondary,
  diffTone,
  Empty,
  field,
  Markdown,
  useToast,
} from '../../components/ui'
import { cleanError } from './HistoryTab'
import { usePrApproved } from './usePrApproved'

const STATUS_LABEL: Record<PrReviewFile['status'], string> = {
  added: 'nuovo',
  removed: 'eliminato',
  modified: 'modificato',
  renamed: 'rinominato',
  other: 'altro',
}

const ROW: Record<string, string> = {
  add: diffTone.add,
  del: diffTone.del,
  hunk: 'bg-sky-500/5 text-sky-300',
  ctx: '',
  note: 'text-slate-500',
}

const when = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })
}

interface Draft {
  path: string
  line: number
  side: CommentSide
}

/**
 * Review di una pull request dentro l'app, come su GitHub: file modificati con il diff, conversazioni sulle righe
 * (con risposta), commenti nuovi in sospeso e invio finale con «Commenta», «Approva» o «Richiedi modifiche».
 */
export function PrReviewPanel({
  repoId,
  number,
  onBack,
}: {
  repoId: string
  number: number
  onBack: () => void
}) {
  const toast = useToast()
  const [detail, setDetail] = useState<PrReviewDetail | null>(null)
  const [error, setError] = useState('')
  const [current, setCurrent] = useState('')
  const [pending, setPending] = useState<PendingComment[]>([])
  const [draft, setDraft] = useState<Draft | null>(null)
  const [text, setText] = useState('')
  const [replying, setReplying] = useState<number | null>(null)
  const [replyText, setReplyText] = useState('')
  const [event, setEvent] = useState<ReviewEvent>('COMMENT')
  const [summary, setSummary] = useState('')
  const [busy, setBusy] = useState(false)
  const { approved, toggle } = usePrApproved(repoId, number)

  const load = useCallback(async () => {
    try {
      const d = await window.desktop.git.github.pulls.review(repoId, number)
      setDetail(d)
      setCurrent((c) => (d.files.some((f) => f.path === c) ? c : (d.files[0]?.path ?? '')))
      setError('')
    } catch (e) {
      setError(cleanError(e))
    }
  }, [repoId, number])
  useEffect(() => {
    void load()
  }, [load])

  const threads = useMemo(() => groupThreads(detail?.comments ?? []), [detail])
  const file = detail?.files.find((f) => f.path === current) ?? null
  const lines = useMemo(() => (file?.patch ? parsePatch(file.patch) : []), [file])
  const countFor = (path: string) =>
    threads.filter((t) => t.root.path === path).length + pending.filter((p) => p.path === path).length

  const addPending = () => {
    if (!draft || !text.trim()) return
    setPending((p) => [...p, { ...draft, body: text.trim() }])
    setDraft(null)
    setText('')
  }

  const reply = async (t: CommentThread) => {
    if (!replyText.trim()) return
    setBusy(true)
    try {
      await window.desktop.git.github.pulls.reply(repoId, number, t.root.id, replyText.trim())
      setReplying(null)
      setReplyText('')
      await load()
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const submit = async () => {
    if (!detail) return
    setBusy(true)
    try {
      await window.desktop.git.github.pulls.submitReview(
        repoId,
        { number, event, body: summary, comments: pending },
        detail.headSha,
      )
      toast('success', 'Review inviata.')
      setPending([])
      setSummary('')
      setEvent('COMMENT')
      await load()
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const renderThread = (t: CommentThread) => (
    <div
      key={t.root.id}
      className="my-1 ml-16 max-w-3xl border border-slate-700 bg-slate-900 p-2 font-sans text-sm"
    >
      {[t.root, ...t.replies].map((c) => (
        <div key={c.id} className="mb-2 border-slate-800 border-b pb-2 last:mb-0 last:border-b-0 last:pb-0">
          <div className="text-slate-400 text-xs">
            <b className="text-slate-200">{c.author}</b> · {when(c.createdAt)}
          </div>
          <Markdown>{c.body}</Markdown>
        </div>
      ))}
      {replying === t.root.id ? (
        <div className="flex flex-col gap-2">
          <textarea
            className={`${field} min-h-16`}
            aria-label="Risposta"
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
          />
          <div className="flex gap-2">
            <button
              type="button"
              className={btnPrimary}
              disabled={busy || !replyText.trim()}
              onClick={() => void reply(t)}
            >
              Rispondi
            </button>
            <button type="button" className={btnSecondary} onClick={() => setReplying(null)}>
              Annulla
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className={btnSecondary}
          onClick={() => {
            setReplying(t.root.id)
            setReplyText('')
          }}
        >
          Rispondi alla conversazione
        </button>
      )}
    </div>
  )

  if (error)
    return (
      <div className="space-y-3">
        <button type="button" className={btnSecondary} onClick={onBack}>
          <ArrowLeft size={14} /> Elenco
        </button>
        <p role="alert" className="text-red-300 text-sm">
          {error}
        </p>
      </div>
    )
  if (!detail) return <p className="text-slate-500 text-sm">Carico la pull request…</p>

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btnSecondary} onClick={onBack}>
          <ArrowLeft size={14} /> Elenco
        </button>
        <h3 className="min-w-0 flex-1 truncate font-semibold">
          #{detail.number} {detail.title}
        </h3>
        <Badge>
          {detail.state === 'open'
            ? detail.draft
              ? 'Bozza'
              : 'Aperta'
            : detail.state === 'merged'
              ? 'Unita'
              : 'Chiusa'}
        </Badge>
        <button
          type="button"
          className={btnSecondary}
          onClick={() =>
            void window.desktop.git.github.open(detail.url).catch((e) => toast('error', cleanError(e)))
          }
        >
          <ExternalLink size={14} /> Apri su GitHub
        </button>
      </div>
      <p className="text-slate-400 text-xs">
        {detail.author} · {detail.head} → {detail.base} · {detail.files.length}{' '}
        {detail.files.length === 1 ? 'file modificato' : 'file modificati'}
      </p>
      {detail.body.trim() && (
        <details className="border border-slate-800 p-2 text-sm">
          <summary className="cursor-pointer text-slate-300">Descrizione</summary>
          <Markdown>{detail.body}</Markdown>
        </details>
      )}
      <section
        aria-label="Invia la review"
        className="flex flex-col gap-2 border border-slate-800 p-3 text-sm"
      >
        <h4 className="font-semibold">Invia la review</h4>
        <textarea
          className={`${field} min-h-20`}
          aria-label="Riepilogo della review"
          placeholder="Riepilogo (facoltativo con commenti sulle righe)"
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
        />
        <div role="radiogroup" aria-label="Esito" className="flex flex-wrap gap-3">
          {REVIEW_EVENTS.map((e) => (
            <label key={e.id} className="flex items-center gap-1.5">
              <input
                type="radio"
                name="review-event"
                checked={event === e.id}
                onChange={() => setEvent(e.id)}
              />
              {e.label}
            </label>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            className={btnPrimary}
            disabled={busy || (event !== 'APPROVE' && !summary.trim() && pending.length === 0)}
            onClick={() => void submit()}
          >
            {busy ? 'Invio…' : 'Invia la review'}
          </button>
          <span className="text-slate-400 text-xs">
            {pending.length} {pending.length === 1 ? 'commento in sospeso' : 'commenti in sospeso'}
          </span>
        </div>
      </section>
      {detail.files.length === 0 && <Empty>Questa pull request non ha file modificati.</Empty>}
      <div className="grid gap-3 lg:grid-cols-[16rem_1fr]">
        <ul aria-label="File modificati" className="max-h-[70vh] overflow-y-auto border border-slate-800">
          {detail.files.map((f) => (
            <li
              key={f.path}
              className={`flex items-start border-slate-800 border-b hover:bg-slate-800/60 ${f.path === current ? 'bg-slate-800' : ''}`}
            >
              <Checkbox
                className="mt-2.5 ml-2"
                label={`Approvato: ${f.path}`}
                title="Segna come approvato (solo in questa app)"
                checked={approved.has(f.path)}
                onChange={() => toggle(f.path)}
              />
              <button
                type="button"
                aria-current={f.path === current ? 'true' : undefined}
                onClick={() => setCurrent(f.path)}
                className="flex min-w-0 flex-1 flex-col gap-0.5 px-2 py-1.5 text-left text-xs"
              >
                <span className="break-all font-mono text-slate-200">{f.path}</span>
                <span className="text-slate-500">
                  {STATUS_LABEL[f.status]} · <span className={diffTone.addText}>+{f.additions}</span>{' '}
                  <span className={diffTone.delText}>−{f.deletions}</span>
                  {countFor(f.path) > 0 && ` · ${countFor(f.path)} 💬`}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="min-w-0">
          {file &&
            (file.patch === null ? (
              <Empty>
                Diff non disponibile per {file.path} (file binario o troppo grande): aprilo su GitHub.
              </Empty>
            ) : (
              <section
                aria-label={`Diff di ${file.path}`}
                className="overflow-x-auto border border-slate-800 bg-slate-950"
              >
                <div className="border-slate-800 border-b px-3 py-1.5 font-mono text-slate-300 text-xs">
                  {file.previousPath ? `${file.previousPath} → ` : ''}
                  {file.path}
                </div>
                {orphanThreads(threads, file.path).map(renderThread)}
                <div className="font-mono text-xs leading-5">
                  {lines.map((l, i) => {
                    const anchor = anchorOf(l)
                    const here = anchor ? threadsFor(threads, file.path, anchor.side, anchor.line) : []
                    const mine = anchor
                      ? pending.filter(
                          (p) => p.path === file.path && p.side === anchor.side && p.line === anchor.line,
                        )
                      : []
                    const composing =
                      anchor &&
                      draft?.path === file.path &&
                      draft.side === anchor.side &&
                      draft.line === anchor.line
                    return (
                      <div key={`${i}-${l.text}`}>
                        <div className={`group flex ${ROW[l.kind]}`}>
                          <span className="w-10 shrink-0 select-none pr-1 text-right text-slate-600">
                            {l.oldLine ?? ''}
                          </span>
                          <span className="w-10 shrink-0 select-none pr-1 text-right text-slate-600">
                            {l.newLine ?? ''}
                          </span>
                          <span className="w-6 shrink-0 text-center">
                            {anchor && (
                              <button
                                type="button"
                                title="Commenta questa riga"
                                aria-label={`Commenta la riga ${anchor.line}${anchor.side === 'LEFT' ? ' (eliminata)' : ''}`}
                                className="invisible text-sky-400 group-hover:visible focus:visible"
                                onClick={() => {
                                  setDraft({ path: file.path, ...anchor })
                                  setText('')
                                }}
                              >
                                <MessageSquarePlus size={12} />
                              </button>
                            )}
                          </span>
                          <code className="min-w-0 flex-1 whitespace-pre-wrap break-all">
                            {l.kind === 'add' ? '+' : l.kind === 'del' ? '-' : l.kind === 'ctx' ? ' ' : ''}
                            {l.text || ' '}
                          </code>
                        </div>
                        {here.map(renderThread)}
                        {mine.map((p) => (
                          <div
                            key={`${p.path}:${p.side}:${p.line}:${p.body}`}
                            className="my-1 ml-16 flex max-w-3xl items-start gap-2 border border-amber-700/50 bg-amber-950/20 p-2 font-sans text-sm"
                          >
                            <div className="min-w-0 flex-1">
                              <Badge>in sospeso</Badge>
                              <p className="mt-1 whitespace-pre-wrap">{p.body}</p>
                            </div>
                            <button
                              type="button"
                              className={btnSecondary}
                              aria-label="Togli il commento in sospeso"
                              onClick={() => setPending((all) => all.filter((x) => x !== p))}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ))}
                        {composing && (
                          <div className="my-1 ml-16 flex max-w-3xl flex-col gap-2 border border-sky-700/50 bg-slate-900 p-2 font-sans text-sm">
                            <textarea
                              className={`${field} min-h-20`}
                              aria-label="Nuovo commento"
                              value={text}
                              autoFocus
                              onChange={(e) => setText(e.target.value)}
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                className={btnPrimary}
                                disabled={!text.trim()}
                                onClick={addPending}
                              >
                                Aggiungi alla review
                              </button>
                              <button type="button" className={btnSecondary} onClick={() => setDraft(null)}>
                                Annulla
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </section>
            ))}
        </div>
      </div>
    </div>
  )
}
