import { type CommitDetail, type GitCommit, LOG_PAGE_SIZE } from '@shared/git'
import { validateBranchName } from '@shared/git-branch'
import { layoutGraph } from '@shared/git-graph'
import { type RefKind, refBadges } from '@shared/git-refs'
import { validateTagName } from '@shared/git-release'
import { Cherry, Copy, GitBranch, Search, Tag, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  askConfirm,
  BackToList,
  btnSecondary,
  diffTone,
  Empty,
  field,
  iconBtn,
  ListRow,
  listBox,
  useToast,
} from '../../components/ui'
import { GraphCell, ROW_HEIGHT } from './CommitGraph'
import { NameDialog } from './NameDialog'
import { PatchView } from './PatchView'

const REF_TONE: Record<RefKind, string> = {
  head: 'border-emerald-400/60 bg-emerald-500/10 text-emerald-200',
  local: 'border-slate-600 bg-slate-800 text-slate-200',
  tag: 'border-amber-400/50 bg-amber-500/10 text-amber-200',
  remote: 'border-sky-400/40 bg-sky-500/10 text-sky-200',
}

const badgeBase = 'min-w-0 truncate border px-1.5 py-px font-mono text-[11px] leading-4'

/**
 * Etichette dei riferimenti di un commit: al massimo due, colorate per tipo, mai più strette di
 * ~10 caratteri; il nome intero è nel title, le altre finiscono in «+N».
 */
function RefBadges({ refs }: { refs: string[] }) {
  const { shown, hidden } = refBadges(refs, 2)
  if (!shown.length) return null
  return (
    <span className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden">
      {shown.map((r) => (
        <span
          key={r.title}
          title={r.title}
          className={`${badgeBase} min-w-[5.5rem] max-w-[13rem] shrink ${REF_TONE[r.kind]}`}
        >
          {r.kind === 'tag' && <Tag aria-hidden size={10} className="mr-1 inline align-[-1px]" />}
          {r.label}
        </span>
      ))}
      {hidden.length > 0 && (
        <span
          title={hidden.map((r) => r.title).join('\n')}
          className={`${badgeBase} shrink-0 ${REF_TONE.local}`}
        >
          +{hidden.length}
        </span>
      )}
    </span>
  )
}

export const cleanError = (e: unknown) =>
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

function Detail({
  repoId,
  hash,
  onChanged,
}: {
  repoId: string
  hash: string
  onChanged: () => void | Promise<void>
}) {
  const toast = useToast()
  const [branching, setBranching] = useState(false)
  const [tagging, setTagging] = useState(false)
  const [busy, setBusy] = useState(false)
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
  const isMerge = detail.parents.length > 1

  const runOp = async (verb: 'cherryPick' | 'revert') => {
    const ok = await askConfirm({
      title: verb === 'revert' ? 'Annulla il commit' : 'Cherry-pick',
      text:
        verb === 'revert'
          ? `Creare un nuovo commit che annulla «${detail.subject}»?`
          : `Applicare «${detail.subject}» sul ramo corrente?`,
      confirmLabel: verb === 'revert' ? 'Annulla il commit' : 'Applica',
    })
    if (!ok) return
    setBusy(true)
    try {
      const out = await window.desktop.git.commitOps[verb](repoId, detail.hash)
      toast(out.conflicts ? 'error' : 'success', out.message)
      await onChanged()
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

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
      <div role="group" aria-label="Azioni sul commit" className="flex flex-wrap gap-2">
        <button type="button" className={btnSecondary} disabled={busy} onClick={() => setBranching(true)}>
          <GitBranch size={14} /> Crea ramo qui…
        </button>
        <button type="button" className={btnSecondary} disabled={busy} onClick={() => setTagging(true)}>
          <Tag size={14} /> Crea tag qui…
        </button>
        <button
          type="button"
          className={btnSecondary}
          disabled={busy || isMerge}
          title={isMerge ? 'Commit di merge: usa il terminale' : 'Applica questo commit sul ramo corrente'}
          onClick={() => void runOp('cherryPick')}
        >
          <Cherry size={14} /> Cherry-pick
        </button>
        <button
          type="button"
          className={btnSecondary}
          disabled={busy || isMerge}
          title={isMerge ? 'Commit di merge: usa il terminale' : 'Crea un commit che annulla questo'}
          onClick={() => void runOp('revert')}
        >
          <Undo2 size={14} /> Annulla (revert)
        </button>
      </div>
      {tagging && (
        <NameDialog
          title="Crea un tag su questo commit"
          label="Nome del tag (es. v1.2.0)"
          confirmLabel="Crea tag"
          validate={(v) => validateTagName(v)}
          onClose={() => setTagging(false)}
          onSubmit={async (name) => {
            setTagging(false)
            try {
              await window.desktop.git.release.createTag(repoId, {
                name,
                commit: detail.hash,
                message: detail.subject,
              })
              toast(
                'success',
                `Tag «${name}» creato su ${detail.shortHash}. Pubblicalo dalla scheda Release.`,
              )
              await onChanged()
            } catch (e) {
              toast('error', cleanError(e))
            }
          }}
        />
      )}
      {branching && (
        <NameDialog
          title="Crea un ramo da questo commit"
          label="Nome del ramo"
          confirmLabel="Crea ramo"
          validate={(v) => validateBranchName(v)}
          onClose={() => setBranching(false)}
          onSubmit={async (name) => {
            setBranching(false)
            try {
              await window.desktop.git.branch.create(repoId, { name, from: detail.hash, switchTo: false })
              toast('success', `Ramo «${name}» creato su ${detail.shortHash}.`)
              await onChanged()
            } catch (e) {
              toast('error', cleanError(e))
            }
          }}
        />
      )}
      <section aria-label="File modificati">
        <h4 className="mb-1 font-semibold text-slate-300 text-xs uppercase">File ({detail.files.length})</h4>
        <ul className={`text-sm ${listBox}`}>
          {detail.files.map((f) => (
            <ListRow
              key={f.path}
              leading={
                <span
                  className={`ml-3 w-4 shrink-0 text-center font-bold font-mono ${STATUS_TONE[f.status] ?? ''}`}
                >
                  {f.status}
                </span>
              }
              title={
                <span className="font-mono" title={f.path}>
                  {f.origPath && <span className="text-slate-500">{f.origPath} → </span>}
                  {f.path}
                </span>
              }
              actions={
                <span className="shrink-0 px-2 font-mono text-xs">
                  {f.additions === null ? (
                    <span className="text-slate-500">binario</span>
                  ) : (
                    <>
                      <span className={diffTone.addText}>+{f.additions}</span>{' '}
                      <span className={diffTone.delText}>−{f.deletions}</span>
                    </>
                  )}
                </span>
              }
            />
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

export function HistoryTab({
  repoId,
  branches,
  onChanged,
}: {
  repoId: string
  branches: string[]
  onChanged: () => void | Promise<void>
}) {
  const [commits, setCommits] = useState<GitCommit[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [search, setSearch] = useState('')
  const [ref, setRef] = useState('all')
  const [selected, setSelected] = useState<string | null>(null)
  // Dopo il clic su un commit il dettaglio va a tutta larghezza; «Torna alla cronologia» riapre la lista.
  const [wide, setWide] = useState(false)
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
          topo: !search,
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

  // Il grafo ha senso solo sulla storia intera: con una ricerca i genitori possono mancare.
  const graph = useMemo(() => (search ? null : layoutGraph(commits)), [commits, search])

  // Ricerca con un breve ritardo: non si interroga git a ogni lettera.
  useEffect(() => {
    const t = setTimeout(() => void load(0), search ? 300 : 0)
    return () => clearTimeout(t)
  }, [load, search])

  const detail = selected ? (
    <Detail
      repoId={repoId}
      hash={selected}
      onChanged={async () => {
        await onChanged()
        await load(0)
      }}
    />
  ) : null
  if (wide && detail)
    return (
      <div className="min-w-0 space-y-3">
        <BackToList label="Torna alla cronologia" onClick={() => setWide(false)} />
        {detail}
      </div>
    )
  return (
    <div className="min-w-0 space-y-3">
      <div className="space-y-3">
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
            <option value="all">Tutti i rami</option>
            <option value="">Ramo corrente</option>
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
          {commits.map((c, i) => (
            <li key={c.hash}>
              <button
                type="button"
                aria-current={selected === c.hash ? 'true' : undefined}
                onClick={() => {
                  setSelected(c.hash)
                  setWide(true)
                }}
                title={`${c.subject}\n${c.author} · ${formatDate(c.date)}`}
                style={{ height: graph ? ROW_HEIGHT : undefined }}
                className={`flex w-full items-center gap-2 overflow-hidden pr-3 text-left hover:bg-slate-800/60 ${graph ? '' : 'px-3 py-2'} ${selected === c.hash ? 'bg-slate-800' : ''}`}
              >
                {graph?.rows[i] && <GraphCell row={graph.rows[i]} columns={graph.width} />}
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-sm">{c.subject}</span>
                    <span className="shrink-0 font-mono text-slate-500 text-xs">{c.shortHash}</span>
                  </span>
                  <span className="mt-0.5 flex items-center gap-x-2 overflow-hidden text-slate-500 text-xs">
                    {c.refs.length > 0 ? (
                      <RefBadges refs={c.refs} />
                    ) : (
                      <span className="min-w-0 flex-1 truncate">{c.author}</span>
                    )}
                    <span className="shrink-0">{formatDate(c.date)}</span>
                  </span>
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
    </div>
  )
}
