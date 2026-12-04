import type { GitRepo } from '@shared/git'
import {
  defaultPlan,
  isReordered,
  moveItem,
  type PlanItem,
  planStats,
  previewPlan,
  REBASE_ACTIONS,
  type RebaseAiPreview,
  type RebaseCommit,
  type RebaseList,
  type RebaseOutcome,
  type RebaseRange,
  type RebaseState,
  validatePlan,
} from '@shared/git-rebase'
import { ArrowDown, ArrowUp, ShieldAlert, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  askConfirm,
  Badge,
  btnDanger,
  btnPrimary,
  btnSecondary,
  Empty,
  field,
  Modal,
  useToast,
} from '../../components/ui'
import { cleanError } from './HistoryTab'
import { RebaseHelp } from './RebaseHelp'
import { RebaseModeSwitch, RebaseOntoPanel } from './RebaseOntoPanel'
import { SecretFindings } from './SecretFindings'

type Kind = RebaseRange['kind']

/** Rebase guidato: riordina, unisci, elimina e riscrivi i commit, con proposta dell'AI e backup per tornare indietro. */
export function RebaseTab({
  repo,
  branches,
  onChanged,
}: {
  repo: GitRepo
  branches: string[]
  onChanged: () => void | Promise<void>
}) {
  const toast = useToast()
  const [kind, setKind] = useState<Kind>('count')
  const [count, setCount] = useState(5)
  const [base, setBase] = useState('')
  const [list, setList] = useState<RebaseList | null>(null)
  const [plan, setPlan] = useState<PlanItem[]>([])
  const [summary, setSummary] = useState('')
  const [warnings, setWarnings] = useState<string[]>([])
  const [state, setState] = useState<RebaseState | null>(null)
  const [outcome, setOutcome] = useState<RebaseOutcome | null>(null)
  const [autostash, setAutostash] = useState(false)
  const [mode, setMode] = useState<'onto' | 'plan'>('onto')
  const [busy, setBusy] = useState(false)
  const [aiPreview, setAiPreview] = useState<RebaseAiPreview | null>(null)
  const [excluded, setExcluded] = useState<Set<string>>(new Set())

  const range = useMemo<RebaseRange>(
    () => (kind === 'unpublished' ? { kind } : kind === 'count' ? { kind, count } : { kind, base }),
    [kind, count, base],
  )

  const loadState = useCallback(async () => {
    try {
      setState(await window.desktop.git.rebase.state(repo.id))
    } catch (e) {
      toast('error', cleanError(e))
    }
  }, [repo.id, toast])
  useEffect(() => {
    void loadState()
  }, [loadState])

  const load = async () => {
    setBusy(true)
    setOutcome(null)
    setSummary('')
    setWarnings([])
    try {
      const l = await window.desktop.git.rebase.list(repo.id, range)
      setList(l)
      setPlan(defaultPlan(l.commits))
    } catch (e) {
      setList(null)
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const commits: RebaseCommit[] = list?.commits ?? []
  const problems = useMemo(() => (list ? validatePlan(plan, commits) : []), [list, plan, commits])
  const stats = planStats(plan)
  const changed =
    stats.dropped + stats.merged + stats.reworded > 0 || (list ? isReordered(plan, commits) : false)
  const byHash = new Map(commits.map((c) => [c.hash, c]))

  const patch = (i: number, p: Partial<PlanItem>) =>
    setPlan((cur) => cur.map((it, j) => (j === i ? { ...it, ...p } : it)))

  const openAiPreview = async () => {
    setBusy(true)
    try {
      setAiPreview(await window.desktop.git.rebase.aiPreview(repo.id, range, [...excluded]))
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }
  const propose = async () => {
    setBusy(true)
    try {
      const r = await window.desktop.git.rebase.propose(repo.id, range, [...excluded])
      setPlan(r.items)
      setSummary(r.summary)
      setWarnings(r.warnings)
      setAiPreview(null)
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const finish = async (o: RebaseOutcome) => {
    setOutcome(o)
    if (o.done) {
      toast('success', o.message)
      setList(null)
    }
    await loadState()
    await onChanged()
  }
  const run = async (fn: () => Promise<RebaseOutcome>) => {
    setBusy(true)
    try {
      await finish(await fn())
    } catch (e) {
      toast('error', cleanError(e))
      await loadState()
      await onChanged()
    } finally {
      setBusy(false)
    }
  }

  const start = async () => {
    if (!list) return
    const lines = [
      `${commits.length} commit su «${list.branch}»`,
      stats.dropped ? `${stats.dropped} eliminati` : '',
      stats.merged ? `${stats.merged} uniti` : '',
      stats.reworded ? `${stats.reworded} con messaggio riscritto` : '',
      isReordered(plan, commits) ? 'ordine cambiato (possibili conflitti)' : '',
    ].filter(Boolean)
    const published = list.publishedCount > 0
    const ok = await askConfirm({
      title: 'Riscrivere la storia?',
      text: `${lines.join(' · ')}. Salvo un backup del ramo per poter tornare indietro.${
        published
          ? ` Attenzione: ${list.publishedCount} commit sono già pubblicati, dopo servirà un push forzato.`
          : ''
      }`,
      confirmLabel: 'Riscrivi',
      danger: published,
    })
    if (!ok) return
    await run(() =>
      window.desktop.git.rebase.start(repo.id, { range, plan, autostash, allowPublished: published }),
    )
  }

  const abort = async () => {
    const ok = await askConfirm({
      title: 'Annullare il rebase?',
      text: 'Il ramo torna com’era prima di iniziare.',
      confirmLabel: 'Annulla rebase',
      danger: true,
    })
    if (ok) await run(() => window.desktop.git.rebase.abort(repo.id))
  }

  if (state?.inProgress) {
    const conflicts = outcome?.conflicts?.length ? outcome.conflicts : state.conflicts
    return (
      <div className="flex max-w-3xl flex-col gap-3">
        <div className="border border-amber-700/50 bg-amber-950/30 p-3 text-sm text-amber-200">
          Rebase in corso{state.total ? ` (passo ${state.step} di ${state.total})` : ''}.{' '}
          {outcome?.message ??
            'Risolvi i conflitti, mettili in stage dalla scheda Modifiche e premi «Continua».'}
        </div>
        {conflicts.length > 0 && (
          <ul className="flex flex-col gap-1 border border-slate-800 p-2 text-sm">
            {conflicts.map((f) => (
              <li key={f} className="flex items-center justify-between gap-2">
                <span className="truncate font-mono text-slate-300">{f}</span>
                <button
                  type="button"
                  className={btnSecondary}
                  onClick={() =>
                    window.desktop.git.rebase.openFile(repo.id, f).catch((e) => toast('error', cleanError(e)))
                  }
                >
                  Apri
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            className={btnPrimary}
            disabled={busy}
            onClick={() => run(() => window.desktop.git.rebase.continue(repo.id))}
          >
            Continua
          </button>
          <button
            type="button"
            className={btnSecondary}
            disabled={busy}
            onClick={() => run(() => window.desktop.git.rebase.skip(repo.id))}
          >
            Salta
          </button>
          <button type="button" className={btnDanger} disabled={busy} onClick={() => void abort()}>
            Annulla rebase
          </button>
        </div>
      </div>
    )
  }

  if (mode === 'onto')
    return (
      <div className="flex flex-col gap-3">
        <RebaseHelp />
        <RebaseModeSwitch mode={mode} onChange={setMode} />
        <RebaseOntoPanel repo={repo} branches={branches} onOutcome={finish} />
      </div>
    )

  return (
    <div className="flex flex-col gap-3">
      <RebaseHelp />
      <RebaseModeSwitch mode={mode} onChange={setMode} />
      {outcome?.done && (
        <div className="border border-emerald-700/50 bg-emerald-950/30 p-3 text-sm text-emerald-200">
          {outcome.message}
          {outcome.backupRef && (
            <>
              {' '}
              Per tornare indietro: <code className="font-mono">git reset --hard {outcome.backupRef}</code>
            </>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-slate-400 text-xs">
          Quali commit
          <select className={field} value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
            <option value="count">Ultimi N commit</option>
            <option value="unpublished">Non ancora pubblicati</option>
            <option value="base">Rispetto a un ramo</option>
          </select>
        </label>
        {kind === 'count' && (
          <label className="flex flex-col gap-1 text-slate-400 text-xs">
            N
            <input
              className={field}
              type="number"
              min={1}
              max={50}
              value={count}
              onChange={(e) => setCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
            />
          </label>
        )}
        {kind === 'base' && (
          <label className="flex flex-col gap-1 text-slate-400 text-xs">
            Ramo di base
            <select className={field} value={base} onChange={(e) => setBase(e.target.value)}>
              <option value="">Scegli…</option>
              {branches.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          type="button"
          className={btnSecondary}
          disabled={busy || (kind === 'base' && !base)}
          onClick={() => void load()}
        >
          Carica commit
        </button>
      </div>

      {!list ? (
        <Empty>Scegli l’intervallo e carica i commit da riordinare, unire o riscrivere.</Empty>
      ) : (
        <>
          {list.protectedBranch && list.publishedCount > 0 && (
            <div className="flex items-center gap-2 border border-red-700/50 bg-red-950/30 p-2 text-red-200 text-sm">
              <ShieldAlert size={16} /> Ramo protetto con commit già pubblicati: non si può riscrivere da qui.
            </div>
          )}
          {summary && <p className="border border-slate-800 p-2 text-slate-300 text-sm">{summary}</p>}
          {warnings.length > 0 && (
            <ul className="list-disc pl-5 text-amber-300 text-xs">
              {warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
          <ol className="flex flex-col gap-2">
            {plan.map((it, i) => {
              const c = byHash.get(it.hash)
              return (
                <li key={it.hash} className="flex flex-col gap-1 border border-slate-800 p-2">
                  <div className="flex items-center gap-2">
                    <div className="flex">
                      <button
                        type="button"
                        aria-label={`Sposta su ${c?.shortHash}`}
                        className={btnSecondary}
                        disabled={i === 0}
                        onClick={() => setPlan(moveItem(plan, i, i - 1))}
                      >
                        <ArrowUp size={14} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Sposta giù ${c?.shortHash}`}
                        className={btnSecondary}
                        disabled={i === plan.length - 1}
                        onClick={() => setPlan(moveItem(plan, i, i + 1))}
                      >
                        <ArrowDown size={14} />
                      </button>
                    </div>
                    <code className="font-mono text-slate-500 text-xs">{c?.shortHash}</code>
                    <span className="min-w-0 flex-1 truncate text-sm">{c?.subject}</span>
                    {c?.published && <Badge>pubblicato</Badge>}
                    <select
                      aria-label={`Azione per ${c?.shortHash}`}
                      className={field}
                      value={it.action}
                      onChange={(e) => patch(i, { action: e.target.value as PlanItem['action'] })}
                    >
                      {REBASE_ACTIONS.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {(it.action === 'reword' || (it.action === 'pick' && it.message)) && (
                    <textarea
                      aria-label={`Messaggio per ${c?.shortHash}`}
                      className={`${field} min-h-20 font-mono text-xs`}
                      value={it.message}
                      onChange={(e) => patch(i, { message: e.target.value })}
                    />
                  )}
                </li>
              )
            })}
          </ol>
          {problems.length > 0 && <p className="text-red-300 text-sm">{problems[0]}</p>}
          {changed && problems.length === 0 && (
            <div className="border border-slate-800 p-2 text-sm">
              <div className="mb-1 text-slate-400 text-xs">
                Risultato ({previewPlan(plan, commits).length} commit)
              </div>
              <ul>
                {previewPlan(plan, commits).map((p) => (
                  <li key={p.from.join('+')} className="truncate">
                    {p.subject} <span className="text-slate-500 text-xs">{p.from.join(' + ')}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={autostash} onChange={(e) => setAutostash(e.target.checked)} />
            Accantona le modifiche non committate e riapplicale alla fine
            {list.dirty && <Badge>modifiche in corso</Badge>}
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              className={btnSecondary}
              disabled={busy || repo.aiBlocked}
              onClick={() => void openAiPreview()}
            >
              <Sparkles size={14} className="mr-1 inline" />
              Proponi con l’AI
            </button>
            <button
              type="button"
              className={btnPrimary}
              disabled={
                busy || problems.length > 0 || !changed || (list.protectedBranch && list.publishedCount > 0)
              }
              onClick={() => void start()}
            >
              Riscrivi la storia
            </button>
          </div>
        </>
      )}

      {state && state.backups.length > 0 && (
        <details className="text-slate-400 text-xs">
          <summary className="cursor-pointer">Backup recenti ({state.backups.length})</summary>
          <ul className="mt-1">
            {state.backups.map((b) => (
              <li key={b.ref} className="font-mono">
                {b.ref}
              </li>
            ))}
          </ul>
          <p className="mt-1">Per tornare indietro: git reset --hard &lt;ref&gt;</p>
        </details>
      )}

      {aiPreview && (
        <Modal title="Cosa viene inviato all’AI" onClose={() => setAiPreview(null)}>
          <div className="flex flex-col gap-2 text-sm">
            <p>
              {aiPreview.commits} commit · circa {aiPreview.tokens} token.
            </p>
            <ul className="max-h-48 overflow-y-auto font-mono text-xs">
              {aiPreview.included.map((f) => (
                <li key={f.path} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    aria-label={`Includi ${f.path}`}
                    checked={!excluded.has(f.path)}
                    onChange={(e) =>
                      setExcluded((s) => {
                        const n = new Set(s)
                        if (e.target.checked) n.delete(f.path)
                        else n.add(f.path)
                        return n
                      })
                    }
                  />
                  {f.path}
                </li>
              ))}
            </ul>
            {aiPreview.excluded.length > 0 && (
              <p className="text-slate-500 text-xs">
                Esclusi automaticamente: {aiPreview.excluded.map((e) => e.path).join(', ')}
              </p>
            )}
            {aiPreview.secrets.length > 0 && (
              <div className="space-y-1 text-red-300 text-xs">
                <p>
                  Possibili segreti in {[...new Set(aiPreview.secrets.map((s) => s.path))].join(', ')}:
                  escludili per continuare, o segnala i falsi positivi.
                </p>
                <SecretFindings repoId={repo.id} secrets={aiPreview.secrets} onAllowed={openAiPreview} />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" className={btnSecondary} onClick={() => setAiPreview(null)}>
                Annulla
              </button>
              <button
                type="button"
                className={btnPrimary}
                disabled={busy || aiPreview.secrets.some((s) => !excluded.has(s.path))}
                onClick={() => void propose()}
              >
                Invia e proponi
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
