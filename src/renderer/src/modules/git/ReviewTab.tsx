import { newDoc } from '@shared/factories'
import type { GitRepo } from '@shared/git'
import {
  categoryLabel,
  filterFindings,
  REVIEW_CATEGORIES,
  REVIEW_DISCLAIMER,
  REVIEW_SEVERITIES,
  type ReviewCategory,
  type ReviewFinding,
  type ReviewPreview,
  type ReviewResult,
  type ReviewScope,
  type ReviewSeverity,
  reviewToMarkdown,
  scopeLabel,
  severityLabel,
} from '@shared/git-review'
import { Copy, FileText, ShieldAlert, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Checkbox } from '../../components/Checkbox'
import { btnPrimary, btnSecondary, diffTone, Empty, field, Modal, useToast } from '../../components/ui'
import { useDocs } from '../../store/documents'
import { cleanError } from './HistoryTab'
import { PatchView } from './PatchView'
import { ReviewPrComment } from './ReviewPrComment'
import { SecretFindings } from './SecretFindings'

type Kind = ReviewScope['kind']
interface CommitOption {
  hash: string
  shortHash: string
  subject: string
}

const SEVERITY_TONE: Record<ReviewSeverity, string> = {
  high: 'border-red-400/60 bg-red-500/10 text-red-200',
  medium: 'border-amber-400/50 bg-amber-500/10 text-amber-200',
  low: 'border-slate-600 bg-slate-800 text-slate-300',
}

const defaultBase = (branches: string[]) =>
  branches.find((b) => b === 'main') ?? branches.find((b) => b === 'master') ?? branches[0] ?? ''

/** Scheda «Revisione AI»: sceglie cosa rivedere, mostra cosa verrebbe inviato, poi il report filtrabile. */
export function ReviewTab({ repo, branches }: { repo: GitRepo; branches: string[] }) {
  const toast = useToast()
  const { save } = useDocs()
  const [kind, setKind] = useState<Kind>('staged')
  const [commits, setCommits] = useState<CommitOption[]>([])
  const [hash, setHash] = useState('')
  const [base, setBase] = useState(() => defaultBase(branches))
  const [includeFiles, setIncludeFiles] = useState(false)
  const [preview, setPreview] = useState<ReviewPreview | null>(null)
  const [busy, setBusy] = useState<'preview' | 'run' | null>(null)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{
    data: ReviewResult
    scope: ReviewScope
  } | null>(null)
  const [category, setCategory] = useState<ReviewCategory | ''>('')
  const [severity, setSeverity] = useState<ReviewSeverity | ''>('')
  const [opened, setOpened] = useState<ReviewFinding | null>(null)

  useEffect(() => {
    if (!base) setBase(defaultBase(branches))
  }, [branches, base])

  useEffect(() => {
    if (kind !== 'commit' || commits.length > 0) return
    let live = true
    window.desktop.git
      .log(repo.id, { limit: 50, skip: 0 })
      .then((page) => {
        if (!live) return
        setCommits(page.commits)
        setHash((h) => h || page.commits[0]?.hash || '')
      })
      .catch((e) => live && setError(cleanError(e)))
    return () => {
      live = false
    }
  }, [kind, commits.length, repo.id])

  const scope = (): ReviewScope | null =>
    kind === 'commit'
      ? hash
        ? { kind, hash }
        : null
      : kind === 'branch'
        ? base
          ? { kind, base }
          : null
        : { kind }
  const current = scope()

  const options = (p?: ReviewPreview) => ({
    // i file con possibili segreti si escludono dall'invio
    excludePaths: [...new Set((p?.secrets ?? []).map((s) => s.path))],
    includeFiles,
  })

  const prepare = async () => {
    if (!current) return
    setBusy('preview')
    setError('')
    setPreview(null)
    try {
      setPreview(await window.desktop.git.review.preview(repo.id, current, options()))
    } catch (e) {
      setError(cleanError(e))
    } finally {
      setBusy(null)
    }
  }

  const run = async () => {
    if (!current || !preview) return
    setBusy('run')
    setError('')
    try {
      const data = await window.desktop.git.review.run(repo.id, current, options(preview))
      setResult({ data, scope: current })
      setPreview(null)
      setCategory('')
      setSeverity('')
    } catch (e) {
      setError(cleanError(e))
    } finally {
      setBusy(null)
    }
  }

  const shown = useMemo(
    () => (result ? filterFindings(result.data.findings, { category, severity }) : []),
    [result, category, severity],
  )

  const markdown = () =>
    result
      ? reviewToMarkdown(result.data, {
          repo: repo.name,
          scope: scopeLabel(result.scope),
          date: new Date().toLocaleDateString('it-IT'),
        })
      : ''

  const saveDoc = async () => {
    if (!result) return
    try {
      await save(
        newDoc({
          title: `Revisione AI: ${repo.name} (${scopeLabel(result.scope)})`,
          content: markdown(),
          tags: ['revisione-ai'],
        }),
      )
      toast('success', 'Salvata nei documenti con il tag «revisione-ai».')
    } catch {
      toast('error', 'Salvataggio non riuscito.')
    }
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(markdown())
      toast('info', 'Report copiato.')
    } catch {
      toast('error', 'Copia non riuscita.')
    }
  }

  if (result) {
    const r = result.data
    return (
      <div className="space-y-4">
        <p
          role="note"
          className="border border-amber-400/40 bg-amber-950/20 px-3 py-2 text-amber-100 text-xs"
        >
          {REVIEW_DISCLAIMER}
        </p>
        <section
          aria-label="Riepilogo della revisione"
          className="space-y-1 border border-slate-800 p-3 text-sm"
        >
          <p className="text-slate-500 text-xs">
            {scopeLabel(result.scope)} · {r.groups} {r.groups === 1 ? 'gruppo' : 'gruppi'} di file ·{' '}
            {r.findings.length} segnalazioni
          </p>
          <p className="text-slate-200">{r.summary || 'Nessun riepilogo.'}</p>
          {r.verdict && <p className="font-medium text-emerald-300">{r.verdict}</p>}
          {r.notReviewed.length > 0 && (
            <p className="text-amber-300 text-xs">
              Non esaminati (troppi file): {r.notReviewed.join(', ')}. Rivedili a parte.
            </p>
          )}
        </section>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Categoria"
            className={`${field} w-auto`}
            value={category}
            onChange={(e) => setCategory(e.target.value as ReviewCategory | '')}
          >
            <option value="">Tutte le categorie</option>
            {REVIEW_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Gravità"
            className={`${field} w-auto`}
            value={severity}
            onChange={(e) => setSeverity(e.target.value as ReviewSeverity | '')}
          >
            <option value="">Tutte le gravità</option>
            {REVIEW_SEVERITIES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
          <span className="flex-1" />
          <button type="button" className={btnSecondary} onClick={() => void saveDoc()}>
            <FileText size={14} /> Salva come documento
          </button>
          <button type="button" className={btnSecondary} onClick={() => void copy()}>
            <Copy size={14} /> Copia Markdown
          </button>
          <button type="button" className={btnSecondary} onClick={() => setResult(null)}>
            Nuova revisione
          </button>
        </div>
        {shown.length === 0 ? (
          <Empty>
            {r.findings.length === 0
              ? 'L’AI non ha trovato nulla da segnalare.'
              : 'Nessuna segnalazione con questi filtri.'}
          </Empty>
        ) : (
          <ul aria-label="Segnalazioni" className="space-y-3">
            {shown.map((f, i) => (
              <li key={`${f.category}-${f.file}-${f.line}-${i}`}>
                <article className="space-y-2 border border-slate-800 p-3 text-sm">
                  <header className="flex flex-wrap items-center gap-2">
                    <span className={`border px-1.5 py-px text-[11px] ${SEVERITY_TONE[f.severity]}`}>
                      {severityLabel(f.severity)}
                    </span>
                    <span className="border border-slate-700 px-1.5 py-px text-[11px] text-slate-300">
                      {categoryLabel(f.category)}
                    </span>
                    <h3 className="font-medium text-slate-100">{f.title}</h3>
                  </header>
                  {f.file && (
                    <button
                      type="button"
                      className="font-mono text-emerald-300 text-xs hover:underline"
                      onClick={() => setOpened(f)}
                    >
                      {f.file}
                      {f.line ? `:${f.line}` : ''}
                    </button>
                  )}
                  <p className="whitespace-pre-wrap text-slate-300">{f.explanation}</p>
                  {f.suggestion && (
                    <pre className="overflow-auto whitespace-pre-wrap border border-slate-800 bg-slate-950 p-2 font-mono text-slate-300 text-xs">
                      {f.suggestion}
                    </pre>
                  )}
                </article>
              </li>
            ))}
          </ul>
        )}
        <ReviewPrComment repoId={repo.id} markdown={markdown()} />
        {opened && (
          <Modal
            title={`${opened.file}${opened.line ? ` — riga ${opened.line}` : ''}`}
            wide
            onClose={() => setOpened(null)}
          >
            <PatchView patch={r.patches[opened.file] ?? ''} />
          </Modal>
        )}
      </div>
    )
  }

  const secretFiles = preview ? [...new Set(preview.secrets.map((s) => s.path))] : []
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-slate-400 text-xs">
          Cosa rivedere
          <select
            className={`${field} block w-auto`}
            value={kind}
            onChange={(e) => {
              setKind(e.target.value as Kind)
              setPreview(null)
              setError('')
            }}
          >
            <option value="staged">Modifiche in stage</option>
            <option value="all">Tutte le modifiche non committate</option>
            <option value="commit">Un commit</option>
            <option value="branch">Il ramo rispetto a una base</option>
          </select>
        </label>
        {kind === 'commit' && (
          <label className="min-w-0 space-y-1 text-slate-400 text-xs">
            Commit
            <select
              className={`${field} block w-72 max-w-full`}
              value={hash}
              onChange={(e) => {
                setHash(e.target.value)
                setPreview(null)
              }}
            >
              {commits.map((c) => (
                <option key={c.hash} value={c.hash}>
                  {c.shortHash} {c.subject}
                </option>
              ))}
            </select>
          </label>
        )}
        {kind === 'branch' && (
          <label className="space-y-1 text-slate-400 text-xs">
            Base
            <select
              className={`${field} block w-auto`}
              value={base}
              onChange={(e) => {
                setBase(e.target.value)
                setPreview(null)
              }}
            >
              {branches.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="flex items-center gap-2 pb-2 text-slate-300 text-sm">
          <Checkbox
            checked={includeFiles}
            onChange={(v) => {
              setIncludeFiles(v)
              setPreview(null)
            }}
          />
          Invia anche il contenuto dei file modificati
        </label>
        <button
          type="button"
          className={btnPrimary}
          disabled={!current || busy !== null}
          onClick={() => void prepare()}
        >
          <Sparkles size={14} /> {busy === 'preview' ? 'Preparo…' : 'Prepara la revisione'}
        </button>
      </div>
      <p className="text-slate-500 text-xs">
        Controlla accessibilità, sicurezza, bug, duplicazione del codice, prestazioni, test e refactoring. I
        file non tracciati non sono inclusi. Non blocca commit né push.
      </p>
      {error && (
        <p role="alert" className="border border-red-400/50 bg-red-950/30 px-3 py-2 text-red-200 text-sm">
          {error}
        </p>
      )}
      {preview && (
        <section
          aria-label="Cosa viene inviato all’AI"
          className="space-y-3 border border-slate-800 p-3 text-sm"
        >
          <p className="text-slate-300">
            Verranno inviati il diff di <b>{preview.included.length}</b> file ({preview.scopeLabel}), circa{' '}
            <b>{preview.tokens.toLocaleString('it-IT')}</b> token in {preview.groups}{' '}
            {preview.groups === 1 ? 'chiamata' : 'chiamate'}
            {preview.withFiles ? ', più il contenuto dei file entro un limite' : ''}.
          </p>
          {secretFiles.length > 0 && (
            <div
              role="alert"
              className="space-y-1 border border-amber-400/50 bg-amber-950/30 p-3 text-amber-100"
            >
              <p className="flex items-center gap-2 font-medium">
                <ShieldAlert size={14} /> Possibili segreti
              </p>
              <p className="text-xs">In {secretFiles.join(', ')}: questi file non verranno inviati.</p>
              <SecretFindings repoId={repo.id} secrets={preview.secrets} onAllowed={prepare} />
            </div>
          )}
          {preview.notReviewed.length > 0 && (
            <p className="text-amber-300 text-xs">
              Troppi file: {preview.notReviewed.join(', ')} non saranno esaminati.
            </p>
          )}
          <ul aria-label="File inviati" className="max-h-40 overflow-auto font-mono text-xs">
            {preview.included.map((f) => (
              <li key={f.path} className="flex gap-2 text-slate-300">
                <span className="min-w-0 flex-1 truncate">{f.path}</span>
                <span className={diffTone.addText}>+{f.additions}</span>
                <span className={diffTone.delText}>−{f.deletions}</span>
                {f.truncated && <span className="text-amber-300">parziale</span>}
              </li>
            ))}
          </ul>
          {preview.excluded.length > 0 && (
            <p className="text-slate-500 text-xs">
              Non inviati: {preview.excluded.map((e) => `${e.path} (${e.reason})`).join(', ')}
            </p>
          )}
          <div className="flex gap-2">
            <button type="button" className={btnSecondary} onClick={() => setPreview(null)}>
              Annulla
            </button>
            <button type="button" className={btnPrimary} disabled={busy !== null} onClick={() => void run()}>
              {busy === 'run' ? 'Revisione in corso…' : 'Invia all’AI e rivedi'}
            </button>
          </div>
        </section>
      )}
    </div>
  )
}
