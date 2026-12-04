import type { GithubLabel, GithubPull, PrDraft, PrPreview } from '@shared/github'
import { ExternalLink, GitPullRequest, Plus, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { btnPrimary, btnSecondary, Empty, field, useToast } from '../../components/ui'
import { cleanError } from './HistoryTab'
import { PrReviewPanel } from './PrReviewPanel'
import { SecretFindings } from './SecretFindings'

type Filter = 'open' | 'closed' | 'all'

const STATE_TONE = {
  open: 'border-emerald-400/50 text-emerald-300',
  merged: 'border-violet-400/50 text-violet-300',
  closed: 'border-red-400/50 text-red-300',
} as const
const STATE_LABEL = { open: 'Aperta', merged: 'Unita', closed: 'Chiusa' } as const

function Composer({
  repoId,
  branches,
  onCreated,
  onClose,
}: {
  repoId: string
  branches: string[]
  onCreated: () => void
  onClose: () => void
}) {
  const toast = useToast()
  const [base, setBase] = useState(
    branches.find((b) => b === 'main') ?? branches.find((b) => b === 'master') ?? branches[0] ?? '',
  )
  const [preview, setPreview] = useState<PrPreview | null>(null)
  const [form, setForm] = useState<{ title: string; body: string; notes: string } | null>(null)
  const [draft, setDraft] = useState(false)
  const [labels, setLabels] = useState<GithubLabel[]>([])
  const [picked, setPicked] = useState<string[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [created, setCreated] = useState<GithubPull | null>(null)

  useEffect(() => {
    window.desktop.git.github
      .repoInfo(repoId)
      .then((info) => branches.includes(info.defaultBranch) && setBase(info.defaultBranch))
      .catch(() => undefined)
  }, [repoId, branches])

  const secretFiles = preview ? [...new Set(preview.secrets.map((s) => s.path))] : []

  const loadLabels = () =>
    window.desktop.git.github
      .meta(repoId)
      .then((m) => setLabels(m.labels))
      .catch(() => undefined)

  const prepare = async () => {
    setBusy('preview')
    setError('')
    setPreview(null)
    setForm(null)
    try {
      setPreview(await window.desktop.git.github.pulls.preview(repoId, base, []))
    } catch (e) {
      setError(cleanError(e))
    } finally {
      setBusy(null)
    }
  }

  const generate = async () => {
    setBusy('draft')
    setError('')
    try {
      const d: PrDraft = await window.desktop.git.github.pulls.draft(repoId, base, secretFiles)
      setForm({ title: d.title, body: d.body, notes: d.notes })
      void loadLabels()
    } catch (e) {
      setError(cleanError(e))
    } finally {
      setBusy(null)
    }
  }

  const create = async () => {
    if (!form) return
    setBusy('create')
    setError('')
    try {
      const out = await window.desktop.git.github.pulls.create(repoId, {
        base,
        title: form.title,
        body: form.body,
        draft,
        labels: picked,
        reviewers: [],
      })
      setCreated(out.pull)
      for (const w of out.warnings) toast('info', w)
      toast('success', `Pull request #${out.pull.number} creata.`)
      onCreated()
    } catch (e) {
      setError(cleanError(e))
    } finally {
      setBusy(null)
    }
  }

  if (created)
    return (
      <section
        aria-label="Pull request creata"
        className="space-y-3 border border-emerald-400/40 p-3 text-sm"
      >
        <p className="text-emerald-200">
          Creata la pull request #{created.number}: {created.title}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            className={btnPrimary}
            onClick={() => void window.desktop.git.github.open(created.url)}
          >
            <ExternalLink size={14} /> Apri su GitHub
          </button>
          <button type="button" className={btnSecondary} onClick={onClose}>
            Chiudi
          </button>
        </div>
      </section>
    )

  return (
    <section aria-label="Nuova pull request" className="space-y-3 border border-slate-800 p-3 text-sm">
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-slate-400 text-xs">
          Ramo di base
          <select
            className={`${field} block w-auto`}
            value={base}
            onChange={(e) => {
              setBase(e.target.value)
              setPreview(null)
              setForm(null)
            }}
          >
            {branches.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={btnPrimary}
          disabled={!base || busy !== null}
          onClick={() => void prepare()}
        >
          <Sparkles size={14} /> {busy === 'preview' ? 'Preparo…' : 'Prepara con l’AI'}
        </button>
        <button
          type="button"
          className={btnSecondary}
          disabled={busy !== null}
          onClick={() => {
            setForm({ title: '', body: '', notes: '' })
            void loadLabels()
          }}
        >
          Scrivo io
        </button>
        <button type="button" className={btnSecondary} onClick={onClose}>
          Annulla
        </button>
      </div>
      {error && (
        <p role="alert" className="border border-red-400/50 bg-red-950/30 px-3 py-2 text-red-200">
          {error}
        </p>
      )}
      {preview && !form && (
        <div className="space-y-2 border border-slate-800 p-3">
          <p className="text-slate-300">
            «{preview.head}» → «{preview.base}»: <b>{preview.commits}</b> commit, diff di{' '}
            <b>{preview.included.length}</b> file (circa {preview.tokens.toLocaleString('it-IT')} token)
            {preview.hasTemplate ? ', con il modello di descrizione della repo' : ''}.
          </p>
          {!preview.published && (
            <p role="note" className="text-amber-300 text-xs">
              {preview.unpushed} commit non ancora pubblicati: fai Push prima di creare la pull request.
            </p>
          )}
          {secretFiles.length > 0 && (
            <div role="alert" className="space-y-1 text-amber-200 text-xs">
              <p>Possibili segreti in {secretFiles.join(', ')}: questi file non verranno inviati all’AI.</p>
              <SecretFindings repoId={repoId} secrets={preview.secrets} onAllowed={prepare} />
            </div>
          )}
          {preview.excluded.length > 0 && (
            <p className="text-slate-500 text-xs">
              Non inviati: {preview.excluded.map((e) => e.path).join(', ')}
            </p>
          )}
          <button
            type="button"
            className={btnPrimary}
            disabled={busy !== null}
            onClick={() => void generate()}
          >
            {busy === 'draft' ? 'Scrivo la bozza…' : 'Invia all’AI e scrivi titolo e descrizione'}
          </button>
        </div>
      )}
      {form && (
        <div className="space-y-3">
          {form.notes && (
            <p
              role="note"
              className="border border-amber-400/40 bg-amber-950/20 px-3 py-2 text-amber-100 text-xs"
            >
              {form.notes}
            </p>
          )}
          <label className="block text-slate-400 text-xs">
            Titolo
            <input
              className={`${field} mt-1`}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </label>
          <label className="block text-slate-400 text-xs">
            Descrizione (Markdown)
            <textarea
              rows={12}
              className={`${field} mt-1 font-mono`}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
            />
          </label>
          {labels.length > 0 && (
            <fieldset className="flex flex-wrap gap-3 text-slate-300 text-xs">
              <legend className="mb-1 text-slate-400">Etichette</legend>
              {labels.map((l) => (
                <label key={l.name} className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={picked.includes(l.name)}
                    onChange={(e) =>
                      setPicked(e.target.checked ? [...picked, l.name] : picked.filter((x) => x !== l.name))
                    }
                  />
                  {l.name}
                </label>
              ))}
            </fieldset>
          )}
          <label className="flex items-center gap-2 text-slate-300">
            <input type="checkbox" checked={draft} onChange={(e) => setDraft(e.target.checked)} />
            Crea come bozza
          </label>
          <button
            type="button"
            className={btnPrimary}
            disabled={!form.title.trim() || busy !== null}
            onClick={() => void create()}
          >
            <GitPullRequest size={14} /> {busy === 'create' ? 'Creo…' : 'Crea pull request'}
          </button>
        </div>
      )}
    </section>
  )
}

/** Scheda «Pull request»: elenco in sola lettura e creazione con titolo e descrizione proposti dall'AI. */
export function PullRequestTab({ repoId, branches }: { repoId: string; branches: string[] }) {
  const [filter, setFilter] = useState<Filter>('open')
  const [pulls, setPulls] = useState<GithubPull[] | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState('')
  const [composing, setComposing] = useState(false)
  const [reviewing, setReviewing] = useState<number | null>(null)

  const load = useCallback(
    async (page: number) => {
      try {
        const out = await window.desktop.git.github.pulls.list(repoId, filter, page)
        setPulls((prev) => (page === 1 ? out.items : [...(prev ?? []), ...out.items]))
        setHasMore(out.hasMore)
        setError('')
      } catch (e) {
        setError(cleanError(e))
      }
    },
    [repoId, filter],
  )

  useEffect(() => {
    setPulls(null)
    void load(1)
  }, [load])

  if (reviewing !== null)
    return <PrReviewPanel repoId={repoId} number={reviewing} onBack={() => setReviewing(null)} />

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Stato"
          className={`${field} w-auto`}
          value={filter}
          onChange={(e) => setFilter(e.target.value as Filter)}
        >
          <option value="open">Aperte</option>
          <option value="closed">Chiuse</option>
          <option value="all">Tutte</option>
        </select>
        <span className="flex-1" />
        {!composing && (
          <button type="button" className={btnPrimary} onClick={() => setComposing(true)}>
            <Plus size={14} /> Nuova pull request
          </button>
        )}
      </div>
      {composing && (
        <Composer
          repoId={repoId}
          branches={branches}
          onCreated={() => void load(1)}
          onClose={() => setComposing(false)}
        />
      )}
      {error && (
        <p role="alert" className="text-red-300 text-sm">
          {error}
        </p>
      )}
      {pulls && pulls.length === 0 && !error && <Empty>Nessuna pull request.</Empty>}
      {pulls && pulls.length > 0 && (
        <ul aria-label="Pull request" className="divide-y divide-slate-800 border border-slate-800">
          {pulls.map((p) => (
            <li key={p.number} className="flex items-center hover:bg-slate-800/60">
              <button
                type="button"
                aria-label={`Rivedi #${p.number}`}
                onClick={() => setReviewing(p.number)}
                className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left"
              >
                <span className={`border px-1.5 py-px text-[11px] ${STATE_TONE[p.state]}`}>
                  {p.draft && p.state === 'open' ? 'Bozza' : STATE_LABEL[p.state]}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{p.title}</span>
                  <span className="block truncate text-slate-500 text-xs">
                    #{p.number} · {p.author} · {p.head} → {p.base}
                  </span>
                </span>
              </button>
              <button
                type="button"
                title="Apri su GitHub"
                aria-label={`Apri #${p.number} su GitHub`}
                onClick={() => void window.desktop.git.github.open(p.url)}
                className="shrink-0 px-3 py-2 text-slate-500 hover:text-slate-200"
              >
                <ExternalLink size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {hasMore && (
        <button
          type="button"
          className={btnSecondary}
          onClick={() => void load(Math.floor((pulls?.length ?? 0) / 30) + 1)}
        >
          Carica altre
        </button>
      )}
    </div>
  )
}
