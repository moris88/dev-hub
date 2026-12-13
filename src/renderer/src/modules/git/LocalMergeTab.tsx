import type { GitRepo, GitStatus } from '@shared/git'
import type { BranchInfo, MergeMode } from '@shared/git-branch'
import {
  type LocalMergeInput,
  type LocalMergeOutcome,
  type LocalMergePreview,
  localMergeProblem,
  localMergeSteps,
} from '@shared/git-local-merge'
import { ArrowRight, CircleCheck, CircleX, GitMerge } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import {
  askConfirm,
  btnPrimary,
  btnSecondary,
  chip,
  field,
  Label,
  SectionTitle,
  useToast,
} from '../../components/ui'
import { cancelRunWithOutput, runWithOutput, useHookRun } from '../../lib/hook-runs'
import { PushProgress } from './PushProgress'

const cleanError = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

const lastLine = (text = '') =>
  text
    .split(/[\r\n]+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .pop() ?? ''

type Options = Pick<LocalMergeInput, 'mode' | 'push' | 'deleteSource' | 'returnBack'>

/**
 * Merge locale guidato: un ramo locale dentro un altro ramo (locale o remoto), poi a scelta
 * si pubblica solo la destinazione. Niente pull request e nessun ramo di lavoro messo online.
 */
export function LocalMergeTab({
  repo,
  status,
  onChanged,
}: {
  repo: GitRepo
  status: GitStatus | null
  onChanged: () => void | Promise<void>
}) {
  const toast = useToast()
  const mergeScope = `${repo.id}:local-merge`
  const running = useHookRun(mergeScope)
  const live = running?.live ?? {}
  const [branches, setBranches] = useState<BranchInfo[] | null>(null)
  const [source, setSource] = useState('')
  const [target, setTarget] = useState('')
  const [preview, setPreview] = useState<LocalMergePreview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const busyNow = busy || running !== undefined
  const [result, setResult] = useState<LocalMergeOutcome | null>(null)
  const [opts, setOpts] = useState<Options>({
    mode: 'no-ff',
    push: true,
    deleteSource: true,
    returnBack: true,
  })

  const loadBranches = useCallback(async () => {
    try {
      const list = await window.desktop.git.branch.list(repo.id)
      setBranches(list)
      const current = list.find((b) => b.current && !b.remote)
      setSource((s) => s || current?.name || '')
    } catch (e) {
      setError(cleanError(e))
    }
  }, [repo.id])

  useEffect(() => {
    void loadBranches()
  }, [loadBranches])

  // ogni cambio di rami o di stato della repo rifà l'anteprima
  const statusKey = `${status?.branch ?? ''}|${status?.files.length ?? 0}|${status?.ahead ?? 0}|${status?.behind ?? 0}`
  useEffect(() => {
    void statusKey
    setPreview(null)
    setError(null)
    if (!source || !target || source === target) return
    let live = true
    window.desktop.git.branch
      .localMergePreview(repo.id, source, target)
      .then((p) => {
        if (!live) return
        setPreview(p)
        setOpts((o) => ({ ...o, mode: p.fastForward ? o.mode : 'no-ff' }))
      })
      .catch((e) => live && setError(cleanError(e)))
    return () => {
      live = false
    }
  }, [repo.id, source, target, statusKey])

  const locals = (branches ?? []).filter((b) => !b.remote)
  const remotes = (branches ?? []).filter((b) => b.remote && !b.name.endsWith('/HEAD'))
  // una destinazione remota con lo stesso nome di una locale è già rappresentata dalla locale
  const remoteOnly = remotes.filter((r) => !locals.some((l) => r.name === `${r.remoteName}/${l.name}`))

  // il ramo protetto si conferma con il popup al clic, non blocca il pulsante
  const input: LocalMergeInput = {
    source,
    target,
    ...opts,
    push: opts.push && !!preview?.pushRemote,
    allowProtected: true,
    runId: '',
  }
  const problem = preview ? localMergeProblem(preview, input) : null
  const steps = preview ? localMergeSteps(preview, input) : []
  const set = <K extends keyof Options>(k: K, v: Options[K]) => setOpts((o) => ({ ...o, [k]: v }))

  const run = async () => {
    if (!preview) return
    if (preview.protectedTarget) {
      const ok = await askConfirm({
        title: `Unire dentro «${preview.target}»?`,
        text: `«${preview.target}» è il ramo principale: di solito si aggiorna con una pull request. Confermi di unire «${preview.source}» direttamente${opts.push ? ' e pubblicarlo' : ''}?`,
        confirmLabel: 'Unisci senza PR',
        danger: true,
      })
      if (!ok) return
    }
    setBusy(true)
    setResult(null)
    try {
      const r = await runWithOutput(mergeScope, (runId) =>
        window.desktop.git.branch.localMerge(repo.id, { ...input, runId }),
      )
      setResult(r)
      if (r.ok) {
        toast('success', r.message)
        if (opts.deleteSource && source === preview.source) setSource('')
      }
    } catch (e) {
      setResult({ ok: false, reason: 'error', message: cleanError(e), steps: [] })
    } finally {
      setBusy(false)
      await loadBranches()
      await onChanged()
    }
  }

  const abort = async () => {
    try {
      await window.desktop.git.branch.mergeAbort(repo.id)
      setResult(null)
      toast('success', 'Merge annullato.')
      await onChanged()
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <SectionTitle>Merge locale</SectionTitle>
        <p className="text-slate-400 text-sm">
          Unisci un ramo di lavoro locale in un altro ramo e pubblica solo la destinazione: niente pull
          request su GitHub e nessun ramo nuovo online.
        </p>
      </div>

      <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <Label text="Ramo da unire (locale)">
          <select
            className={field}
            value={source}
            disabled={busyNow}
            onChange={(e) => setSource(e.target.value)}
          >
            <option value="">Scegli…</option>
            {locals.map((b) => (
              <option key={b.name} value={b.name}>
                {b.name}
                {b.current ? ' (corrente)' : ''}
                {b.upstream ? '' : ' · solo locale'}
              </option>
            ))}
          </select>
        </Label>
        <ArrowRight size={16} className="mb-2.5 hidden text-slate-500 sm:block" aria-hidden />
        <Label text="Destinazione">
          <select
            className={field}
            value={target}
            disabled={busyNow}
            onChange={(e) => setTarget(e.target.value)}
          >
            <option value="">Scegli…</option>
            <optgroup label="Rami locali">
              {locals
                .filter((b) => b.name !== source)
                .map((b) => (
                  <option key={b.name} value={b.name}>
                    {b.name}
                    {b.upstream ? ` → ${b.upstream}` : ''}
                  </option>
                ))}
            </optgroup>
            {remoteOnly.length > 0 && (
              <optgroup label="Solo sul remoto (si crea in locale)">
                {remoteOnly.map((b) => (
                  <option key={b.name} value={b.name}>
                    {b.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </Label>
      </div>

      {error && (
        <p role="alert" className="text-red-300 text-sm">
          {error}
        </p>
      )}
      {source && target && !preview && !error && <p className="text-slate-500 text-sm">Controllo i rami…</p>}

      {preview && (
        <div className="space-y-4 border border-slate-800 p-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-slate-300">
              {preview.count === 1 ? '1 commit da integrare' : `${preview.count} commit da integrare`}
            </span>
            {preview.fastForward && preview.count > 0 && (
              <span className="text-slate-500">· basta far avanzare la destinazione</span>
            )}
            {preview.sourcePublished && (
              <span className="text-amber-300 text-xs">«{preview.source}» esiste anche sul remoto</span>
            )}
          </div>
          {preview.commits.length > 0 && (
            <ul className="space-y-0.5 font-mono text-slate-400 text-xs">
              {preview.commits.map((c) => (
                <li key={c.hash} className="truncate">
                  <span className="text-slate-500">{c.hash}</span> {c.subject}
                </li>
              ))}
              {preview.count > preview.commits.length && (
                <li className="text-slate-500">…e altri {preview.count - preview.commits.length}</li>
              )}
            </ul>
          )}

          <fieldset className="space-y-2">
            <legend className="mb-1.5 font-medium text-slate-400 text-xs">Come unire</legend>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={chip(opts.mode === 'no-ff')}
                aria-pressed={opts.mode === 'no-ff'}
                onClick={() => set('mode', 'no-ff')}
              >
                Con commit di merge
              </button>
              <button
                type="button"
                className={chip(opts.mode === 'ff-only')}
                aria-pressed={opts.mode === 'ff-only'}
                disabled={!preview.fastForward}
                title={preview.fastForward ? undefined : 'I rami sono divergenti: serve un commit di merge'}
                onClick={() => set('mode', 'ff-only' as MergeMode)}
              >
                Solo avanzamento
              </button>
            </div>
          </fieldset>

          <div className="space-y-2 text-sm">
            <Check
              checked={opts.push}
              disabled={!preview.pushRemote}
              onChange={(v) => set('push', v)}
              label={`Pubblica «${preview.target}» su ${preview.pushRemote ? `«${preview.pushRemote}»` : 'remoto (nessuno)'}`}
              hint="Solo la destinazione va online, con gli hook pre-push."
            />
            <Check
              checked={opts.deleteSource}
              onChange={(v) => set('deleteSource', v)}
              label={`Elimina il ramo locale «${preview.source}» dopo il merge`}
              hint={
                preview.sourcePublished
                  ? 'Si elimina solo la copia locale: quella sul remoto resta (eliminala da «Rami»).'
                  : 'Con «git branch -d»: solo se è stato unito davvero.'
              }
            />
            {preview.current && preview.current !== preview.target && (
              <Check
                checked={opts.returnBack}
                onChange={(v) => set('returnBack', v)}
                label={`Alla fine torna su «${preview.current}»`}
              />
            )}
          </div>

          <div className="space-y-1">
            <p className="font-medium text-slate-400 text-xs">Cosa farà</p>
            <ol className="list-decimal space-y-0.5 pl-5 text-slate-300 text-sm">
              {steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </div>

          {problem && (
            <p role="alert" className="text-amber-200 text-sm">
              {problem}
            </p>
          )}
          {preview.protectedTarget && (
            <p className="text-amber-200 text-sm">
              «{preview.target}» è il ramo principale: ti verrà chiesta una conferma per unire senza pull
              request.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className={btnPrimary}
              disabled={busyNow || !!problem}
              onClick={() => void run()}
            >
              <GitMerge size={14} /> {busyNow ? 'Unisco…' : input.push ? 'Unisci e pubblica' : 'Unisci'}
            </button>
            {busyNow && (
              <p role="status" className="min-w-0 flex-1 truncate font-mono text-sky-300 text-xs">
                {lastLine(live.sync) || 'In corso…'}
              </p>
            )}
          </div>
          {busyNow && input.push && (
            <PushProgress repo={repo} live={live} onCancel={() => cancelRunWithOutput(mergeScope)} />
          )}
        </div>
      )}

      {result && (
        <div
          role={result.ok ? 'status' : 'alert'}
          className={`space-y-2 border p-3 text-sm ${result.ok ? 'border-emerald-500/40' : 'border-red-500/40 bg-red-950/20'}`}
        >
          <p className={result.ok ? 'text-slate-200' : 'text-red-200'}>{result.message}</p>
          {result.steps.length > 0 && (
            <ul className="space-y-0.5 text-slate-400 text-xs">
              {result.steps.map((s) => (
                <li key={s} className="flex items-center gap-1.5">
                  <CircleCheck size={13} className="text-emerald-300" aria-hidden /> {s}
                </li>
              ))}
              {!result.ok && (
                <li className="flex items-center gap-1.5">
                  <CircleX size={13} className="text-red-300" aria-hidden /> Fermato qui
                </li>
              )}
            </ul>
          )}
          {!result.ok && result.reason === 'conflicts' && (
            <button type="button" className={btnSecondary} onClick={() => void abort()}>
              Annulla il merge
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function Check({
  checked,
  onChange,
  label,
  hint,
  disabled = false,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: string
  hint?: string
  disabled?: boolean
}) {
  return (
    <label className={`flex items-start gap-2 ${disabled ? 'opacity-50' : ''}`}>
      <input
        type="checkbox"
        className="mt-0.5 accent-emerald-500"
        checked={checked && !disabled}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        <span className="text-slate-200">{label}</span>
        {hint && <span className="block text-slate-500 text-xs">{hint}</span>}
      </span>
    </label>
  )
}
