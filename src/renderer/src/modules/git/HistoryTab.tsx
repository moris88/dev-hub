import { type CommitDetail, type GitCommit, LOG_PAGE_SIZE } from '@shared/git'
import { Copy, Search } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Badge, btnSecondary, Empty, field, iconBtn, useToast } from '../../components/ui'

const cleanError = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

const dateFmt = new Intl.DateTimeFormat('it-IT', { dateStyle: 'medium', timeStyle: 'short' })
const formatDate = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : dateFmt.format(d)
}

const STATUS_TONE: Record<string, string> = {
  A: 'text-emerald-300',
  D: 'text-red-300',
  R: 'text-sky-300',
  C: 'text-sky-300',
  M: 'text-amber-300',
}

function PatchView({ patch }: { patch: string }) {
  return (
    <pre className="max-h-[50vh] overflow-auto border border-slate-800 bg-slate-950 p-3 font-mono text-xs leading-5">
      {patch.split('\n').map((line, i) => {
        const tone =
          line.startsWith('+++') || line.startsWith('---')
            ? 'text-slate-400'
            : line.startsWith('+')
              ? 'bg-emerald-500/10 text-emerald-300'
              : line.startsWith('-')
                ? 'bg-red-500/10 text-red-300'
                : line.startsWith('@@')
                  ? 'text-sky-300'
                  : line.startsWith('diff ')
                    ? 'font-semibold text-slate-200'
                    : 'text-slate-400'
        // biome-ignore lint/suspicious/noArrayIndexKey: righe di un diff, ordine fisso
        return (
          <div key={i} className={tone}>
            {line || ' '}
          </div>
        )
      })}
    </pre>
  )
}

function Detail({ repoId, hash }: { repoId: string; hash: string }) {
  const toast = useToast()
  const [detail, setDetail] = useState<CommitDetail | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    setDetail(null)
    setError('')
    window.desktop.git
      .show(repoId, hash)
      .then((d) => live && setDetail(d))
      .catch((e) => live && setError(cleanError(e)))
    return () => {
      live = false
    }
  }, [repoId, hash])
  if (error)
    return (
      <p role="alert" className="text-red-300 text-sm">
        {error}
      </p>
    )
  if (!detail) return <p className="text-slate-500 text-sm">Carico il commit…</p>
  return (
    <article aria-label={`Commit ${detail.shortHash}`} className="space-y-3">
      <div>
        <h3 className="font-semibold">{detail.subject}</h3>
        {detail.body && <p className="mt-2 whitespace-pre-wrap text-slate-300 text-sm">{detail.body}</p>}
      </div>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-400 text-xs">
        <span>{detail.author}</span>
        <span>{formatDate(detail.date)}</span>
        <span className="inline-flex items-center gap-1 font-mono">
          {detail.hash}
          <button
            type="button"
            className={iconBtn}
            title="Copia l'hash"
            aria-label="Copia l'hash"
            onClick={() =>
              void navigator.clipboard
                .writeText(detail.hash)
                .then(() => toast('success', 'Hash copiato.'))
                .catch(() => toast('error', 'Copia non riuscita.'))
            }
          >
            <Copy size={13} />
          </button>
        </span>
      </p>
      <section aria-label="File modificati">
        <h4 className="mb-1 font-semibold text-slate-300 text-xs uppercase">File ({detail.files.length})</h4>
        <ul className="divide-y divide-slate-800/60 border border-slate-800 text-sm">
          {detail.files.map((f) => (
            <li key={f.path} className="flex items-center gap-3 px-3 py-1.5">
              <span className={`w-4 shrink-0 text-center font-bold font-mono ${STATUS_TONE[f.status] ?? ''}`}>
                {f.status}
              </span>
              <span className="min-w-0 flex-1 truncate font-mono" title={f.path}>
                {f.origPath && <span className="text-slate-500">{f.origPath} → </span>}
                {f.path}
              </span>
              <span className="shrink-0 font-mono text-xs">
                {f.additions === null ? (
                  <span className="text-slate-500">binario</span>
                ) : (
                  <>
                    <span className="text-emerald-300">+{f.additions}</span>{' '}
                    <span className="text-red-300">−{f.deletions}</span>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      </section>
      {detail.patch ? (
        <PatchView patch={detail.patch} />
      ) : (
        <p className="text-slate-500 text-sm">Nessuna differenza da mostrare (commit vuoto o di merge).</p>
      )}
      {detail.truncated && (
        <p className="text-amber-200 text-xs">Diff troppo grande: mostrata solo la prima parte.</p>
      )}
    </article>
  )
}

export function HistoryTab({ repoId, branches }: { repoId: string; branches: string[] }) {
  const [commits, setCommits] = useState<GitCommit[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [search, setSearch] = useState('')
  const [ref, setRef] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const generation = useRef(0)

  const load = useCallback(
    async (skip: number) => {
      const id = ++generation.current
      setLoading(true)
      setError('')
      try {
        const page = await window.desktop.git.log(repoId, {
          limit: LOG_PAGE_SIZE,
          skip,
          search: search || undefined,
          ref: ref || undefined,
        })
        if (id !== generation.current) return
        setCommits((all) => (skip === 0 ? page.commits : [...all, ...page.commits]))
        setHasMore(page.hasMore)
      } catch (e) {
        if (id === generation.current) setError(cleanError(e))
      } finally {
        if (id === generation.current) setLoading(false)
      }
    },
    [repoId, search, ref],
  )

  // Ricerca con un breve ritardo: non si interroga git a ogni lettera.
  useEffect(() => {
    const t = setTimeout(() => void load(0), search ? 300 : 0)
    return () => clearTimeout(t)
  }, [load, search])

  return (
    <div className="grid min-h-0 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap gap-2">
          <label className="relative min-w-40 flex-1">
            <Search size={14} className="-translate-y-1/2 absolute top-1/2 left-3 text-slate-500" />
            <input
              aria-label="Cerca nei messaggi"
              placeholder="Cerca nei messaggi"
              className={`${field} pl-9`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <select
            aria-label="Ramo"
            className={`${field} !w-48`}
            value={ref}
            onChange={(e) => setRef(e.target.value)}
          >
            <option value="">Ramo corrente</option>
            <option value="all">Tutti i rami</option>
            {branches.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>
        {error && (
          <p role="alert" className="text-red-300 text-sm">
            {error}
          </p>
        )}
        {!error && !loading && commits.length === 0 && (
          <Empty>
            {search ? 'Nessun commit corrisponde alla ricerca.' : 'Nessun commit in questa repo.'}
          </Empty>
        )}
        <ul aria-label="Commit" className="divide-y divide-slate-800/60 border border-slate-800">
          {commits.map((c) => (
            <li key={c.hash}>
              <button
                type="button"
                aria-current={selected === c.hash ? 'true' : undefined}
                onClick={() => setSelected(c.hash)}
                className={`block w-full px-3 py-2 text-left hover:bg-slate-800/60 ${selected === c.hash ? 'bg-slate-800' : ''}`}
              >
                <span className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm">{c.subject}</span>
                  <span className="shrink-0 font-mono text-slate-500 text-xs">{c.shortHash}</span>
                </span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-500 text-xs">
                  {c.refs.map((r) => (
                    <Badge key={r}>{r}</Badge>
                  ))}
                  <span>{c.author}</span>
                  <span>{formatDate(c.date)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {hasMore && (
          <button
            type="button"
            className={btnSecondary}
            disabled={loading}
            onClick={() => void load(commits.length)}
          >
            Carica altri commit
          </button>
        )}
      </div>
      <div className="min-w-0">
        {selected ? (
          <Detail repoId={repoId} hash={selected} />
        ) : (
          <Empty>Scegli un commit per vederne i dettagli.</Empty>
        )}
      </div>
    </div>
  )
}
