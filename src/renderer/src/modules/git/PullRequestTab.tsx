import type { GithubPull } from '@shared/github'
import { ExternalLink, Plus, UserPlus } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { btnPrimary, btnSecondary, Empty, field } from '../../components/ui'
import { cleanError } from './HistoryTab'
import { PrReviewPanel } from './PrReviewPanel'
import { PullAssigneesPanel } from './PullAssigneesPanel'
import { PullComposer } from './PullComposer'

type Filter = 'open' | 'closed' | 'all'

const STATE_TONE = {
  open: 'border-emerald-400/50 text-emerald-300',
  merged: 'border-violet-400/50 text-violet-300',
  closed: 'border-red-400/50 text-red-300',
} as const
const STATE_LABEL = {
  open: 'Aperta',
  merged: 'Unita',
  closed: 'Chiusa',
} as const

/** Scheda «Pull request»: elenco, creazione con titolo e descrizione proposti dall'AI, assegnatari. */
export function PullRequestTab({ repoId, branches }: { repoId: string; branches: string[] }) {
  const [filter, setFilter] = useState<Filter>('open')
  const [pulls, setPulls] = useState<GithubPull[] | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState('')
  const [composing, setComposing] = useState(false)
  const [reviewing, setReviewing] = useState<number | null>(null)
  const [assigning, setAssigning] = useState<GithubPull | null>(null)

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

  if (assigning)
    return (
      <PullAssigneesPanel
        repoId={repoId}
        pull={assigning}
        onBack={() => setAssigning(null)}
        onSaved={() => {
          setAssigning(null)
          void load(1)
        }}
      />
    )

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
        <PullComposer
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
                    {p.assignees.length > 0 ? ` · assegnati: ${p.assignees.join(', ')}` : ''}
                  </span>
                </span>
              </button>
              <button
                type="button"
                title="Assegnatari"
                aria-label={`Assegnatari di #${p.number}`}
                onClick={() => setAssigning(p)}
                className="shrink-0 px-3 py-2 text-slate-500 hover:text-slate-200"
              >
                <UserPlus size={14} aria-hidden="true" />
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
