import type { GithubComment, GithubIssue, GithubMeta, IssueFilter, IssueStateFilter } from '@shared/github'
import { ExternalLink, MessageSquare, Plus, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { btnDanger, btnPrimary, btnSecondary, Empty, field, useToast } from '../../components/ui'
import { cleanError } from './HistoryTab'
import { IssueFixButton } from './IssueFixButton'

const dateIt = (iso: string) => (iso ? new Date(iso).toLocaleDateString('it-IT') : '')

function Labels({ issue }: { issue: GithubIssue }) {
  return (
    <>
      {issue.labels.map((l) => (
        <span
          key={l.name}
          className="border px-1.5 py-px text-[11px]"
          style={{ borderColor: `#${l.color}88`, color: `#${l.color}` }}
        >
          {l.name}
        </span>
      ))}
    </>
  )
}

function Detail({ repoId, number, onChanged }: { repoId: string; number: number; onChanged: () => void }) {
  const toast = useToast()
  const [data, setData] = useState<{
    issue: GithubIssue
    comments: GithubComment[]
  } | null>(null)
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      setData(await window.desktop.git.github.issues.get(repoId, number))
      setError('')
    } catch (e) {
      setError(cleanError(e))
    }
  }, [repoId, number])

  useEffect(() => {
    setData(null)
    void load()
  }, [load])

  const act = async (run: () => Promise<unknown>, done: string) => {
    setBusy(true)
    try {
      await run()
      toast('success', done)
      await load()
      onChanged()
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  if (error)
    return (
      <p role="alert" className="text-red-300 text-sm">
        {error}
      </p>
    )
  if (!data) return <p className="text-slate-500 text-sm">Carico l’issue…</p>
  const { issue, comments } = data
  return (
    <article aria-label={`Issue #${issue.number}`} className="space-y-3 text-sm">
      <header className="space-y-1">
        <h3 className="font-semibold text-slate-100">
          #{issue.number} {issue.title}
        </h3>
        <p className="flex flex-wrap items-center gap-2 text-slate-500 text-xs">
          <span className={issue.state === 'open' ? 'text-emerald-300' : 'text-violet-300'}>
            {issue.state === 'open'
              ? 'Aperta'
              : issue.stateReason === 'not_planned'
                ? 'Chiusa (non pianificata)'
                : 'Chiusa (completata)'}
          </span>
          <span>
            {issue.author} · {dateIt(issue.createdAt)}
          </span>
          <Labels issue={issue} />
          {issue.assignees.length > 0 && <span>assegnata a {issue.assignees.join(', ')}</span>}
          {issue.milestone && <span>milestone {issue.milestone}</span>}
        </p>
      </header>
      <div className="flex flex-wrap gap-2">
        <IssueFixButton repoId={repoId} issue={issue} />
        {issue.state === 'open' ? (
          <>
            <button
              type="button"
              className={btnSecondary}
              disabled={busy}
              onClick={() =>
                void act(
                  () => window.desktop.git.github.issues.setState(repoId, number, 'completed'),
                  'Issue chiusa come completata.',
                )
              }
            >
              Chiudi come completata
            </button>
            <button
              type="button"
              className={btnDanger}
              disabled={busy}
              onClick={() =>
                void act(
                  () => window.desktop.git.github.issues.setState(repoId, number, 'not_planned'),
                  'Issue chiusa come non pianificata.',
                )
              }
            >
              Chiudi come non pianificata
            </button>
          </>
        ) : (
          <button
            type="button"
            className={btnSecondary}
            disabled={busy}
            onClick={() =>
              void act(
                () => window.desktop.git.github.issues.setState(repoId, number, 'open'),
                'Issue riaperta.',
              )
            }
          >
            Riapri
          </button>
        )}
        <button
          type="button"
          className={btnSecondary}
          onClick={() => void window.desktop.git.github.open(issue.url)}
        >
          <ExternalLink size={14} /> Apri su GitHub
        </button>
      </div>
      <p className="whitespace-pre-wrap border border-slate-800 bg-slate-950 p-3 text-slate-300">
        {issue.body || 'Nessuna descrizione.'}
      </p>
      <section aria-label="Commenti" className="space-y-2">
        <h4 className="flex items-center gap-2 text-slate-400 text-xs">
          <MessageSquare size={12} /> Commenti ({comments.length})
        </h4>
        {comments.map((c) => (
          <div key={c.id} className="border border-slate-800 p-2">
            <p className="text-slate-500 text-xs">
              {c.author} · {dateIt(c.createdAt)}
            </p>
            <p className="whitespace-pre-wrap text-slate-300">{c.body}</p>
          </div>
        ))}
        <textarea
          aria-label="Nuovo commento"
          rows={3}
          className={field}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
        <button
          type="button"
          className={btnPrimary}
          disabled={busy || !comment.trim()}
          onClick={() =>
            void act(async () => {
              await window.desktop.git.github.issues.comment(repoId, number, comment)
              setComment('')
            }, 'Commento aggiunto.')
          }
        >
          Commenta
        </button>
      </section>
    </article>
  )
}

function Composer({
  repoId,
  meta,
  onCreated,
  onClose,
}: {
  repoId: string
  meta: GithubMeta | null
  onCreated: (issue: GithubIssue) => void
  onClose: () => void
}) {
  const toast = useToast()
  const [idea, setIdea] = useState('')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [labels, setLabels] = useState<string[]>([])
  const [assignee, setAssignee] = useState('')
  const [milestone, setMilestone] = useState(0)
  const [busy, setBusy] = useState<'draft' | 'create' | null>(null)
  const [error, setError] = useState('')

  const draft = async () => {
    setBusy('draft')
    setError('')
    try {
      const d = await window.desktop.git.github.issues.draft(repoId, idea)
      setTitle(d.title)
      setBody(d.body)
      setLabels(d.labels)
    } catch (e) {
      setError(cleanError(e))
    } finally {
      setBusy(null)
    }
  }

  const create = async () => {
    setBusy('create')
    setError('')
    try {
      const issue = await window.desktop.git.github.issues.create(repoId, {
        title,
        body,
        labels,
        assignees: assignee ? [assignee] : [],
        milestone: milestone || null,
      })
      toast('success', `Issue #${issue.number} creata.`)
      onCreated(issue)
    } catch (e) {
      setError(cleanError(e))
    } finally {
      setBusy(null)
    }
  }

  return (
    <section aria-label="Nuova issue" className="space-y-3 border border-slate-800 p-3 text-sm">
      <label className="block text-slate-400 text-xs">
        Descrivi con parole tue (facoltativo, l’AI ne ricava titolo e corpo)
        <textarea
          rows={3}
          className={`${field} mt-1`}
          value={idea}
          onChange={(e) => setIdea(e.target.value)}
        />
      </label>
      <button
        type="button"
        className={btnSecondary}
        disabled={!idea.trim() || busy !== null}
        onClick={() => void draft()}
      >
        <Sparkles size={14} /> {busy === 'draft' ? 'Scrivo la bozza…' : 'Bozza con l’AI'}
      </button>
      <label className="block text-slate-400 text-xs">
        Titolo
        <input className={`${field} mt-1`} value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label className="block text-slate-400 text-xs">
        Descrizione (Markdown)
        <textarea
          rows={8}
          className={`${field} mt-1 font-mono`}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      </label>
      {meta && meta.labels.length > 0 && (
        <fieldset className="flex flex-wrap gap-3 text-slate-300 text-xs">
          <legend className="mb-1 text-slate-400">Etichette</legend>
          {meta.labels.map((l) => (
            <label key={l.name} className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={labels.includes(l.name)}
                onChange={(e) =>
                  setLabels(e.target.checked ? [...labels, l.name] : labels.filter((x) => x !== l.name))
                }
              />
              {l.name}
            </label>
          ))}
        </fieldset>
      )}
      <div className="flex flex-wrap gap-3">
        {meta && meta.assignees.length > 0 && (
          <label className="text-slate-400 text-xs">
            Assegnata a
            <select
              className={`${field} mt-1 block w-auto`}
              value={assignee}
              onChange={(e) => setAssignee(e.target.value)}
            >
              <option value="">Nessuno</option>
              {meta.assignees.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
        )}
        {meta && meta.milestones.length > 0 && (
          <label className="text-slate-400 text-xs">
            Milestone
            <select
              className={`${field} mt-1 block w-auto`}
              value={milestone}
              onChange={(e) => setMilestone(Number(e.target.value))}
            >
              <option value={0}>Nessuna</option>
              {meta.milestones.map((m) => (
                <option key={m.number} value={m.number}>
                  {m.title}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {error && (
        <p role="alert" className="border border-red-400/50 bg-red-950/30 px-3 py-2 text-red-200">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          className={btnPrimary}
          disabled={!title.trim() || busy !== null}
          onClick={() => void create()}
        >
          {busy === 'create' ? 'Creo…' : 'Crea issue'}
        </button>
        <button type="button" className={btnSecondary} onClick={onClose}>
          Annulla
        </button>
      </div>
    </section>
  )
}

/** Scheda «Issue»: filtri, dettaglio con commenti, creazione (anche da un testo libero con l'AI) e cambio di stato. */
export function IssuesTab({ repoId }: { repoId: string }) {
  const [state, setState] = useState<IssueStateFilter>('open')
  const [label, setLabel] = useState('')
  const [text, setText] = useState('')
  const [applied, setApplied] = useState('')
  const [issues, setIssues] = useState<GithubIssue[] | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState('')
  const [meta, setMeta] = useState<GithubMeta | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [composing, setComposing] = useState(false)

  useEffect(() => {
    window.desktop.git.github
      .meta(repoId)
      .then(setMeta)
      .catch(() => undefined)
  }, [repoId])

  const load = useCallback(
    async (page: number) => {
      const filter: IssueFilter = {
        state,
        label,
        assignee: '',
        text: applied,
        page,
      }
      try {
        const out = await window.desktop.git.github.issues.list(repoId, filter)
        setIssues((prev) => (page === 1 ? out.items : [...(prev ?? []), ...out.items]))
        setHasMore(out.hasMore)
        setError('')
      } catch (e) {
        setError(cleanError(e))
      }
    },
    [repoId, state, label, applied],
  )

  useEffect(() => {
    setIssues(null)
    void load(1)
  }, [load])

  return (
    <div className="space-y-4">
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          setApplied(text.trim())
        }}
      >
        <select
          aria-label="Stato"
          className={`${field} w-auto`}
          value={state}
          onChange={(e) => setState(e.target.value as IssueStateFilter)}
        >
          <option value="open">Aperte</option>
          <option value="closed">Chiuse</option>
          <option value="all">Tutte</option>
        </select>
        <select
          aria-label="Etichetta"
          className={`${field} w-auto`}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        >
          <option value="">Tutte le etichette</option>
          {meta?.labels.map((l) => (
            <option key={l.name} value={l.name}>
              {l.name}
            </option>
          ))}
        </select>
        <input
          aria-label="Cerca nelle issue"
          placeholder="Cerca…"
          className={`${field} w-56`}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className={btnSecondary}>
          Cerca
        </button>
        <span className="flex-1" />
        {!composing && (
          <button type="button" className={btnPrimary} onClick={() => setComposing(true)}>
            <Plus size={14} /> Nuova issue
          </button>
        )}
      </form>
      {composing && (
        <Composer
          repoId={repoId}
          meta={meta}
          onClose={() => setComposing(false)}
          onCreated={(issue) => {
            setComposing(false)
            setSelected(issue.number)
            void load(1)
          }}
        />
      )}
      {error && (
        <p role="alert" className="text-red-300 text-sm">
          {error}
        </p>
      )}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="space-y-2">
          {issues && issues.length === 0 && !error && <Empty>Nessuna issue.</Empty>}
          {issues && issues.length > 0 && (
            <ul aria-label="Issue" className="divide-y divide-slate-800 border border-slate-800">
              {issues.map((i) => (
                <li key={i.number}>
                  <button
                    type="button"
                    onClick={() => setSelected(i.number)}
                    className={`block w-full px-3 py-2 text-left hover:bg-slate-800/60 ${selected === i.number ? 'bg-slate-800' : ''}`}
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className={`text-[11px] ${i.state === 'open' ? 'text-emerald-300' : 'text-violet-300'}`}
                      >
                        {i.state === 'open' ? 'Aperta' : 'Chiusa'}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm">{i.title}</span>
                      <span className="shrink-0 text-slate-500 text-xs">#{i.number}</span>
                    </span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-2 text-slate-500 text-xs">
                      <Labels issue={i} />
                      <span>{i.author}</span>
                      {i.comments > 0 && <span>{i.comments} commenti</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {hasMore && (
            <button
              type="button"
              className={btnSecondary}
              onClick={() => void load(Math.floor((issues?.length ?? 0) / 30) + 1)}
            >
              Carica altre
            </button>
          )}
        </div>
        <div>
          {selected ? (
            <Detail key={selected} repoId={repoId} number={selected} onChanged={() => void load(1)} />
          ) : (
            <p className="text-slate-500 text-sm">Scegli un’issue per vedere i dettagli.</p>
          )}
        </div>
      </div>
    </div>
  )
}
