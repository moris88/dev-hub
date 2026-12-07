import type { GitRepo } from '@shared/git'
import {
  CLAUDE_KINDS,
  type ClaudeContextPreview,
  type ClaudeFileData,
  type ClaudeFileInfo,
  type ClaudeKind,
  type ClaudeLayout,
  kindsFor,
  MAX_PLAN_ROUNDS,
  PLANNING_KINDS,
  type PlanQA,
  validateClaudeContent,
  validateClaudeName,
} from '@shared/git-claude'
import { FilePlus2, Sparkles, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { askConfirm, Badge, btnPrimary, btnSecondary, field, useToast } from '../../components/ui'
import { cleanError } from './HistoryTab'
import { NameDialog } from './NameDialog'
import { SettingsFormPanel } from './SettingsForm'

type Selected = { kind: ClaudeKind; name: string }
const NAMED: ClaudeKind[] = ['skill', 'rule', 'agent', 'command']

const sameSel = (a: Selected | null, kind: ClaudeKind, name: string) => a?.kind === kind && a.name === name

const label = (f: { kind: ClaudeKind; name: string }) =>
  CLAUDE_KINDS[f.kind].named ? `${CLAUDE_KINDS[f.kind].label}: ${f.name}` : CLAUDE_KINDS[f.kind].label

/** Scheda «Claude»: file di Claude Code (CLAUDE.md, .claude/) e di pianificazione, con l'aiuto dell'AI. */
export function ClaudeTab({
  scopeId,
  layout,
  repo,
}: {
  /** Id della repo, oppure «user» per la configurazione generale. */
  scopeId: string
  layout: ClaudeLayout
  repo: GitRepo | null
}) {
  const toast = useToast()
  const [files, setFiles] = useState<ClaudeFileInfo[]>([])
  const [error, setError] = useState('')
  const [sel, setSel] = useState<Selected | null>(null)
  const [data, setData] = useState<ClaudeFileData | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [creating, setCreating] = useState<ClaudeKind | null>(null)
  const [view, setView] = useState<'form' | 'json'>('form')
  /** Cambia quando il testo viene sostituito da fuori (apertura, AI, annulla): i campi a righe si rigenerano. */
  const [rev, setRev] = useState(0)
  const replaceText = useCallback((t: string) => {
    setText(t)
    setRev((r) => r + 1)
  }, [])

  const loadList = useCallback(async () => {
    try {
      setFiles(await window.desktop.git.claude.list(scopeId))
      setError('')
    } catch (e) {
      setError(cleanError(e))
    }
  }, [scopeId])

  useEffect(() => {
    setSel(null)
    setData(null)
    void loadList()
  }, [loadList])

  const dirty = !!data && (data.template || text !== data.content)

  const open = async (kind: ClaudeKind, name: string) => {
    if (
      dirty &&
      !(await askConfirm({
        title: 'Modifiche non salvate',
        text: 'Scartare le modifiche al file aperto?',
        confirmLabel: 'Scarta',
      }))
    )
      return
    try {
      const d = await window.desktop.git.claude.read(scopeId, kind, name)
      setSel({ kind, name })
      setData(d)
      replaceText(d.content)
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  const remove = async () => {
    if (!sel || !data) return
    const ok = await askConfirm({
      title: `Eliminare ${data.path}?`,
      text: 'Il file verrà cancellato dal disco. Se è in una repo, la cancellazione va poi committata.',
      confirmLabel: 'Elimina',
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      await window.desktop.git.claude.delete(scopeId, { kind: sel.kind, name: sel.name })
      toast('success', `Eliminato ${data.path}.`)
      setSel(null)
      setData(null)
      await loadList()
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const isSettings = sel?.kind === 'settings' || sel?.kind === 'settings-local'
  const problem = useMemo(() => (sel ? validateClaudeContent(sel.kind, sel.name, text) : null), [sel, text])

  const save = async () => {
    if (!sel) return
    setBusy(true)
    try {
      const r = await window.desktop.git.claude.save(scopeId, {
        kind: sel.kind,
        name: sel.name,
        content: text,
      })
      toast(r.warning ? 'error' : 'success', r.warning || `Salvato ${r.path}.`)
      await loadList()
      setData(await window.desktop.git.claude.read(scopeId, sel.kind, sel.name))
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const present = (kind: ClaudeKind) => files.find((f) => f.kind === kind && !CLAUDE_KINDS[kind].named)
  const groups = (g: 'claude' | 'planning') =>
    (Object.keys(CLAUDE_KINDS) as ClaudeKind[]).filter(
      (k) => CLAUDE_KINDS[k].group === g && kindsFor(layout).includes(k),
    )

  return (
    <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
      <nav aria-label="File di Claude" className="flex flex-col gap-4 text-sm">
        {error && (
          <p role="alert" className="text-red-300">
            {error}
          </p>
        )}
        {(['claude', 'planning'] as const)
          .filter((g) => layout === 'repo' || g === 'claude')
          .map((g) => (
            <section key={g} aria-label={g === 'claude' ? 'Claude Code' : 'Pianificazione'}>
              <h3 className="mb-1 font-semibold text-slate-400 text-xs uppercase">
                {g === 'claude' ? 'Claude Code' : 'Pianificazione'}
              </h3>
              <ul className="flex flex-col gap-0.5">
                {groups(g)
                  .filter((k) => !CLAUDE_KINDS[k].named)
                  .map((k) => (
                    <li key={k}>
                      <button
                        type="button"
                        aria-pressed={sameSel(sel, k, '')}
                        className={`flex w-full items-center justify-between px-2 py-1 text-left hover:bg-slate-800 ${sameSel(sel, k, '') ? 'bg-slate-800' : ''}`}
                        onClick={() => void open(k, '')}
                      >
                        <span>{CLAUDE_KINDS[k].label}</span>
                        {present(k)?.exists ? (
                          <Badge>presente</Badge>
                        ) : (
                          <span className="text-slate-500 text-xs">nuovo</span>
                        )}
                      </button>
                    </li>
                  ))}
                {g === 'claude' &&
                  files
                    .filter((f) => CLAUDE_KINDS[f.kind].named)
                    .map((f) => (
                      <li key={f.path}>
                        <button
                          type="button"
                          aria-pressed={sameSel(sel, f.kind, f.name)}
                          className={`w-full truncate px-2 py-1 text-left hover:bg-slate-800 ${sameSel(sel, f.kind, f.name) ? 'bg-slate-800' : ''}`}
                          onClick={() => void open(f.kind, f.name)}
                        >
                          {label(f)}
                        </button>
                      </li>
                    ))}
              </ul>
              {g === 'claude' && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {NAMED.map((k) => (
                    <button key={k} type="button" className={btnSecondary} onClick={() => setCreating(k)}>
                      <FilePlus2 size={14} /> {CLAUDE_KINDS[k].label}
                    </button>
                  ))}
                </div>
              )}
            </section>
          ))}
      </nav>

      <section aria-label="Editor" className="min-w-0">
        {!sel || !data ? (
          <p className="text-slate-500 text-sm">
            Scegli un file a sinistra: se non esiste parti da un modello, e puoi farlo scrivere a Claude
            partendo dal contenuto della repo.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            <div>
              <h3 className="font-semibold">
                {label(sel)} <span className="font-mono font-normal text-slate-500 text-xs">{data.path}</span>
              </h3>
              <p className="text-slate-400 text-xs">{CLAUDE_KINDS[sel.kind].help}</p>
              {data.template && (
                <p className="mt-1 text-amber-200 text-xs">Il file non esiste ancora: questo è un modello.</p>
              )}
            </div>
            {isSettings && (
              <div className="flex gap-1" role="group" aria-label="Vista delle impostazioni">
                {(['form', 'json'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={view === v}
                    className={view === v ? btnPrimary : btnSecondary}
                    onClick={() => setView(v)}
                  >
                    {v === 'form' ? 'Modulo' : 'JSON'}
                  </button>
                ))}
              </div>
            )}
            {isSettings && view === 'form' ? (
              <SettingsFormPanel
                key={`${data.path}-${rev}`}
                text={text}
                onText={setText}
                shared={sel.kind === 'settings'}
              />
            ) : (
              <textarea
                aria-label="Contenuto del file"
                className={`${field} min-h-72 font-mono text-xs`}
                spellCheck={false}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            )}
            {problem && (
              <p role="alert" className="text-amber-200 text-xs">
                {problem}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={btnPrimary}
                disabled={busy || !!problem || !dirty}
                onClick={() => void save()}
              >
                {data.exists ? 'Salva' : 'Crea il file'}
              </button>
              {data.exists && (
                <button type="button" className={btnSecondary} disabled={busy} onClick={() => void remove()}>
                  <Trash2 size={14} /> Elimina file
                </button>
              )}
              {dirty && !data.template && (
                <button type="button" className={btnSecondary} onClick={() => replaceText(data.content)}>
                  Annulla le modifiche
                </button>
              )}
            </div>
            {repo &&
              (PLANNING_KINDS.includes(sel.kind) ? (
                <PlanPanel key={sel.kind} repo={repo} kind={sel.kind} onUse={replaceText} />
              ) : (
                <GeneratePanel key={`${sel.kind}-${sel.name}`} repo={repo} sel={sel} onUse={replaceText} />
              ))}
          </div>
        )}
      </section>

      {creating && (
        <NameDialog
          title={`Nuovo: ${CLAUDE_KINDS[creating].label}`}
          label="Nome (minuscole e trattini)"
          confirmLabel="Crea"
          validate={validateClaudeName}
          onClose={() => setCreating(null)}
          onSubmit={async (name) => {
            const kind = creating
            setCreating(null)
            if (files.some((f) => f.kind === kind && f.name === name)) {
              toast('error', 'Esiste già: aprilo dall’elenco.')
              return
            }
            await open(kind, name)
          }}
        />
      )}
    </div>
  )
}

/** Cosa parte verso l'AI: file di cui si manda il testo ed esclusi. */
function ContextInfo({ repoId }: { repoId: string }) {
  const [info, setInfo] = useState<ClaudeContextPreview | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    window.desktop.git.claude
      .preview(repoId)
      .then(setInfo)
      .catch((e) => setError(cleanError(e)))
  }, [repoId])
  if (error)
    return (
      <p role="alert" className="text-red-300 text-xs">
        {error}
      </p>
    )
  if (!info) return <p className="text-slate-500 text-xs">Preparo il contesto…</p>
  return (
    <details className="text-slate-400 text-xs">
      <summary className="cursor-pointer">
        Cosa viene inviato: elenco di {info.tree} percorsi e {info.files.length} file (circa {info.tokens}{' '}
        token)
      </summary>
      <p className="mt-1">Contenuto di: {info.files.map((f) => f.path).join(', ') || 'nessun file'}.</p>
      {info.excluded.length > 0 && (
        <p className="mt-1">
          Mai inviati:{' '}
          {info.excluded
            .slice(0, 12)
            .map((e) => `${e.path} (${e.reason})`)
            .join(', ')}
          {info.excluded.length > 12 ? '…' : ''}
        </p>
      )}
    </details>
  )
}

function GeneratePanel({
  repo,
  sel,
  onUse,
}: {
  repo: GitRepo
  sel: Selected
  onUse: (text: string) => void
}) {
  const toast = useToast()
  const [request, setRequest] = useState('')
  const [busy, setBusy] = useState(false)
  const [out, setOut] = useState<{ content: string; notes: string; problem: string | null } | null>(null)
  const run = async () => {
    setBusy(true)
    try {
      setOut(await window.desktop.git.claude.generate(repo.id, { kind: sel.kind, name: sel.name, request }))
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section aria-label="Scrivi con Claude" className="flex flex-col gap-2 border border-slate-800 p-3">
      <h4 className="flex items-center gap-1 font-semibold text-sm">
        <Sparkles size={14} /> Scrivi con Claude
      </h4>
      <textarea
        aria-label="Cosa deve contenere"
        className={`${field} min-h-20`}
        placeholder="Facoltativo: cosa deve contenere o cosa cambiare (se il file esiste viene migliorato)."
        value={request}
        onChange={(e) => setRequest(e.target.value)}
      />
      <ContextInfo repoId={repo.id} />
      <div>
        <button type="button" className={btnSecondary} disabled={busy} onClick={() => void run()}>
          {busy ? 'Scrivo…' : 'Genera'}
        </button>
      </div>
      {out && (
        <div className="flex flex-col gap-2">
          {out.notes && <p className="text-slate-300 text-xs">{out.notes}</p>}
          {out.problem && <p className="text-amber-200 text-xs">Da correggere: {out.problem}</p>}
          <pre className="max-h-72 overflow-auto whitespace-pre-wrap bg-slate-950 p-2 font-mono text-xs">
            {out.content}
          </pre>
          <div className="flex gap-2">
            <button
              type="button"
              className={btnPrimary}
              onClick={() => {
                onUse(out.content)
                setOut(null)
              }}
            >
              Usa nell’editor
            </button>
            <button type="button" className={btnSecondary} onClick={() => setOut(null)}>
              Scarta
            </button>
          </div>
          <p className="text-slate-500 text-xs">Non viene salvato nulla finché non premi «Salva».</p>
        </div>
      )}
    </section>
  )
}

/** Pianificazione a domande: requisiti → domande → … → documento. */
function PlanPanel({
  repo,
  kind,
  onUse,
}: {
  repo: GitRepo
  kind: ClaudeKind
  onUse: (text: string) => void
}) {
  const toast = useToast()
  const [req, setReq] = useState('')
  const [qa, setQa] = useState<PlanQA[]>([])
  const [pending, setPending] = useState<PlanQA[]>([])
  const [round, setRound] = useState(0)
  const [doc, setDoc] = useState<{ content: string; notes: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const step = async (answered: PlanQA[], nextRound: number) => {
    setBusy(true)
    try {
      const r = await window.desktop.git.claude.plan(repo.id, {
        kind,
        requirements: req,
        qa: answered,
        round: nextRound,
      })
      setQa(answered)
      setRound(nextRound)
      if (r.kind === 'questions') {
        setPending(r.questions.map((question) => ({ question, answer: '' })))
        setDoc(null)
      } else {
        setPending([])
        setDoc({ content: r.content, notes: r.notes })
      }
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const reset = () => {
    setQa([])
    setPending([])
    setDoc(null)
    setRound(0)
  }

  return (
    <section aria-label="Pianifica con Claude" className="flex flex-col gap-2 border border-slate-800 p-3">
      <h4 className="flex items-center gap-1 font-semibold text-sm">
        <Sparkles size={14} /> Pianifica con Claude
      </h4>
      {round === 0 ? (
        <>
          <textarea
            aria-label="Requisiti"
            className={`${field} min-h-28`}
            placeholder="Cosa vuoi ottenere? Scrivi i requisiti come ti vengono: Claude ti farà domande finché il piano non ha dubbi."
            value={req}
            onChange={(e) => setReq(e.target.value)}
          />
          <ContextInfo repoId={repo.id} />
          <div>
            <button
              type="button"
              className={btnSecondary}
              disabled={busy || !req.trim()}
              onClick={() => void step([], 1)}
            >
              {busy ? 'Penso…' : 'Inizia'}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-slate-400 text-xs">
            Giro {round} di {MAX_PLAN_ROUNDS} · {qa.length} risposte date
          </p>
          {pending.length > 0 && (
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault()
                void step([...qa, ...pending], round + 1)
              }}
            >
              {pending.map((p, i) => (
                <label key={p.question} className="flex flex-col gap-1 text-sm">
                  {p.question}
                  <input
                    className={field}
                    value={p.answer}
                    onChange={(e) =>
                      setPending((list) =>
                        list.map((x, j) => (j === i ? { ...x, answer: e.target.value } : x)),
                      )
                    }
                    placeholder="Lascia vuoto per far decidere a Claude"
                  />
                </label>
              ))}
              <div className="flex gap-2">
                <button type="submit" className={btnPrimary} disabled={busy}>
                  {busy ? 'Penso…' : 'Continua'}
                </button>
                <button
                  type="button"
                  className={btnSecondary}
                  disabled={busy}
                  onClick={() => void step([...qa, ...pending], MAX_PLAN_ROUNDS)}
                >
                  Basta domande, scrivi il documento
                </button>
              </div>
            </form>
          )}
          {doc && (
            <div className="flex flex-col gap-2">
              {doc.notes && <p className="text-slate-300 text-xs">{doc.notes}</p>}
              <pre className="max-h-96 overflow-auto whitespace-pre-wrap bg-slate-950 p-2 font-mono text-xs">
                {doc.content}
              </pre>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={btnPrimary}
                  onClick={() => {
                    onUse(doc.content)
                    reset()
                  }}
                >
                  Usa nell’editor
                </button>
                <button type="button" className={btnSecondary} onClick={() => void step(qa, round + 1)}>
                  Rigenera
                </button>
              </div>
              <p className="text-slate-500 text-xs">Non viene salvato nulla finché non premi «Salva».</p>
            </div>
          )}
          <div>
            <button type="button" className={btnSecondary} disabled={busy} onClick={reset}>
              Ricomincia
            </button>
          </div>
        </>
      )}
    </section>
  )
}
