import type { GitRepo } from '@shared/git'
import {
  CLAUDE_KINDS,
  type ClaudeFileData,
  type ClaudeFileInfo,
  type ClaudeKind,
  type ClaudeLayout,
  kindsFor,
  validateClaudeContent,
  validateClaudeName,
} from '@shared/git-claude'
import { FilePlus2, FolderOpen, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { askConfirm, Badge, btnPrimary, btnSecondary, field, useToast } from '../../components/ui'
import { GeneratePanel } from './ClaudeAiPanels'
import { ClaudeGuide } from './ClaudeGuide'
import { cleanError } from './HistoryTab'
import { McpForm } from './McpForm'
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
  const isMcp = sel?.kind === 'mcp'
  const hasForm = isSettings || (isMcp && !!repo)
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
        {(['claude'] as const).map((g) => (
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
        <button
          type="button"
          className="flex items-center gap-1.5 text-left text-emerald-300 text-xs hover:underline"
          title="Apri in Esplora file"
          onClick={async () => {
            try {
              if (layout === 'user') await window.desktop.git.claude.revealUser()
              else if (repo) await window.desktop.git.repos.reveal(repo.id)
            } catch (e) {
              toast('error', cleanError(e))
            }
          }}
        >
          <FolderOpen size={14} />
          <span className="min-w-0 break-all">{layout === 'user' ? '~/.claude' : (repo?.path ?? '')}</span>
        </button>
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
              <ClaudeGuide kind={sel.kind} layout={layout} />
              {data.template && (
                <p className="mt-1 text-amber-200 text-xs">Il file non esiste ancora: questo è un modello.</p>
              )}
            </div>
            {hasForm && (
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
            {isMcp && repo && view === 'form' ? (
              <McpForm key={`${data.path}-${rev}`} text={text} onText={setText} repoId={repo.id} />
            ) : isSettings && view === 'form' ? (
              <SettingsFormPanel
                key={`${data.path}-${rev}`}
                text={text}
                onText={setText}
                shared={sel.kind === 'settings'}
                scopeId={scopeId}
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
            {(repo || layout === 'user') && (
              <GeneratePanel
                key={`${sel.kind}-${sel.name}`}
                scopeId={scopeId}
                repo={repo}
                kind={sel.kind}
                name={sel.name}
                onUse={replaceText}
              />
            )}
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
