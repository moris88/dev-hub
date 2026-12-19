import type {
  FileChange,
  FileDiff,
  FileState,
  GitRepo,
  GitSettings,
  GitStatus,
  HookResult,
} from '@shared/git'
import { HOOK_STAGES, hooksNeedTrust } from '@shared/git'
import { MAX_SUBJECT_LENGTH, splitMessage, validateConventional } from '@shared/git-commit'
import type { CommitAiPreview, CommitSplit, CommitSuggestion } from '@shared/git-commit-prompt'
import type { SecretFinding } from '@shared/git-diff'
import { fixedCommitGroups } from '@shared/git-fixed-commits'
import { isIdentityError } from '@shared/git-identity'
import { ListChecks, ListPlus, Minus, Plus, Sparkles, Undo2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Checkbox } from '../../components/Checkbox'
import {
  askConfirm,
  BackToList,
  btnPrimary,
  btnSecondary,
  diffTone,
  Empty,
  field,
  iconBtn,
  ListRow,
  useToast,
} from '../../components/ui'
import { cancelRunWithOutput, runWithOutput, useHookRun } from '../../lib/hook-runs'
import { useDebouncedValue } from '../../lib/useDebouncedValue'
import { AiBusyOverlay } from './AiBusyOverlay'
import { AiSendDialog, AiSuggestionInfo } from './AiSuggest'
import { CommitTemplates } from './CommitTemplates'
import { EmojiPicker } from './EmojiPicker'
import { FixedCommitsInfo } from './FixedCommits'
import { HookErrorBox } from './HookErrorBox'
import { HookResults } from './HookOutput'
import { IdentityForm } from './IdentityForm'
import { PatchView } from './PatchView'
import { CommitProgress } from './PushProgress'
import { SecretFindings } from './SecretFindings'

const LETTER: Record<FileState, string> = {
  modified: 'M',
  added: 'A',
  deleted: 'D',
  renamed: 'R',
  copied: 'C',
  typechange: 'T',
  untracked: 'U',
}
const LABEL: Record<FileState, string> = {
  modified: 'Modificato',
  added: 'Aggiunto',
  deleted: 'Eliminato',
  renamed: 'Rinominato',
  copied: 'Copiato',
  typechange: 'Tipo cambiato',
  untracked: 'Non tracciato',
}
const TONE: Record<FileState, string> = {
  modified: 'text-amber-300',
  added: diffTone.addText,
  deleted: 'text-red-300',
  renamed: 'text-sky-300',
  copied: 'text-sky-300',
  typechange: 'text-amber-300',
  untracked: 'text-slate-400',
}

export const OPERATION_LABEL = {
  merge: 'merge',
  rebase: 'rebase',
  'cherry-pick': 'cherry-pick',
  revert: 'revert',
} as const

const cleanError = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

type Group = 'conflict' | 'staged' | 'worktree' | 'untracked'
interface Selection {
  group: Group
  path: string
}

interface RowProps {
  file: FileChange
  state: FileState | null
  selected: boolean
  busy: boolean
  onSelect: () => void
  actions: {
    label: string
    icon: typeof Plus
    danger?: boolean
    run: () => void
  }[]
}

function Row({ file, state, selected, busy, onSelect, actions }: RowProps) {
  const danger = actions.find((x) => x.danger)
  const normal = actions.filter((x) => !x.danger)
  return (
    <ListRow
      active={selected}
      leading={
        state ? (
          <span
            role="img"
            aria-label={LABEL[state]}
            title={LABEL[state]}
            className={`ml-3 w-4 shrink-0 text-center font-bold font-mono ${TONE[state]}`}
          >
            {LETTER[state]}
          </span>
        ) : (
          <span aria-hidden="true" className="ml-3 w-4 shrink-0 text-center font-bold font-mono text-red-400">
            !
          </span>
        )
      }
      title={
        <span className="font-mono" title={file.path}>
          {file.origPath && <span className="text-slate-500">{file.origPath} → </span>}
          {file.path}
        </span>
      }
      onSelect={onSelect}
      actions={normal.map(({ label, icon: Icon, run }) => (
        <button
          key={label}
          type="button"
          className={iconBtn}
          title={label}
          aria-label={`${label}: ${file.path}`}
          disabled={busy}
          onClick={run}
        >
          <Icon size={15} />
        </button>
      ))}
      onDelete={danger ? danger.run : undefined}
      deleteDisabled={busy}
      deleteLabel={danger ? `${danger.label}: ${file.path}` : undefined}
    />
  )
}

/** Colori di ogni lista di file: barra a sinistra, intestazione tinta e titolo. */
const GROUP_TONE = {
  conflict: {
    bar: 'border-l-red-400',
    head: 'bg-red-950/30',
    text: 'text-red-200',
  },
  staged: {
    bar: 'border-l-green-400',
    head: 'bg-green-950/25',
    text: 'text-green-200',
  },
  worktree: {
    bar: 'border-l-amber-400',
    head: 'bg-amber-950/25',
    text: 'text-amber-200',
  },
  untracked: {
    bar: 'border-l-sky-400',
    head: 'bg-sky-950/25',
    text: 'text-sky-200',
  },
} as const

function FileGroup({
  title,
  count,
  bulk,
  tone,
  children,
}: {
  title: string
  count: number
  bulk?: { label: string; run: () => void; disabled: boolean }
  tone: keyof typeof GROUP_TONE
  children: React.ReactNode
}) {
  return (
    <section aria-label={title} className={`border border-slate-800 border-l-4 ${GROUP_TONE[tone].bar}`}>
      <div
        className={`flex items-center justify-between border-slate-800 border-b px-3 py-1.5 ${GROUP_TONE[tone].head}`}
      >
        <h3 className={`font-semibold text-xs uppercase ${GROUP_TONE[tone].text}`}>
          {title} <span className="font-normal text-slate-500">({count})</span>
        </h3>
        {bulk && (
          <button
            type="button"
            className="text-sky-300 text-xs hover:underline disabled:opacity-40"
            disabled={bulk.disabled}
            onClick={bulk.run}
          >
            {bulk.label}
          </button>
        )}
      </div>
      <ul className="divide-y divide-slate-800/60">{children}</ul>
    </section>
  )
}

function DiffPane({
  repoId,
  selection,
  version,
  onDiscardHunk,
}: {
  repoId: string
  selection: Selection | null
  version: string
  onDiscardHunk?: (index: number) => void
}) {
  const [diff, setDiff] = useState<FileDiff | null>(null)
  const [error, setError] = useState('')
  const path = selection?.path
  const group = selection?.group
  // `version` cambia a ogni aggiornamento dello stato: il diff si rilegge se il file è stato toccato.
  // biome-ignore lint/correctness/useExhaustiveDependencies: version serve solo a ricaricare
  useEffect(() => {
    if (!path || !group || group === 'conflict') {
      setDiff(null)
      setError('')
      return
    }
    let live = true
    window.desktop.git
      .fileDiff(repoId, { path, kind: group })
      .then((d) => {
        if (live) {
          setDiff(d)
          setError('')
        }
      })
      .catch((e) => live && setError(cleanError(e)))
    return () => {
      live = false
    }
  }, [repoId, path, group, version])
  if (!selection) return <Empty>Scegli un file per vederne le differenze.</Empty>
  if (selection.group === 'conflict')
    return <Empty>File in conflitto: risolvilo nel tuo editor, poi mettilo in stage.</Empty>
  if (error)
    return (
      <p role="alert" className="text-red-300 text-sm">
        {error}
      </p>
    )
  if (!diff) return <p className="text-slate-500 text-sm">Carico le differenze…</p>
  return (
    <div className="space-y-2">
      <p className="truncate font-mono text-slate-400 text-xs">{selection.path}</p>
      {diff.binary ? (
        <Empty>File binario: nessuna anteprima.</Empty>
      ) : diff.patch.trim() ? (
        <PatchView patch={diff.patch} onDiscardHunk={onDiscardHunk} />
      ) : (
        <Empty>Nessuna differenza di contenuto (forse solo il nome o i permessi del file).</Empty>
      )}
      {diff.truncated && (
        <p className="text-amber-200 text-xs">Diff troppo grande: mostrata solo la prima parte.</p>
      )}
    </div>
  )
}

interface CommitBoxProps {
  repo: GitRepo
  settings: GitSettings
  stagedCount: number
  /** Percorsi in stage: servono per proporre i commit dei file non di codice. */
  stagedPaths: string[]
  message: string
  onMessage: (value: string) => void
  onDone: () => void
}

/** Stesso stile per i due pulsanti «Suggerisci»: stesso bordo, stesso hover, stesso stato disabilitato. */
const suggestButton =
  'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border border-slate-600 px-2.5 py-1.5 font-medium text-slate-200 text-xs hover:bg-slate-800 disabled:cursor-not-allowed disabled:text-slate-500'

function CommitBox({ repo, settings, stagedCount, stagedPaths, message, onMessage, onDone }: CommitBoxProps) {
  const toast = useToast()
  const commitScope = `${repo.id}:commit`
  const running = useHookRun(commitScope)
  const live = running?.live ?? {}
  const [busy, setBusy] = useState(false)
  const busyNow = busy || running !== undefined
  const [skip, setSkip] = useState(false)
  const [failure, setFailure] = useState<{
    message: string
    problems: string[]
    hooks: HookResult[]
    secrets?: SecretFinding[]
  } | null>(null)
  const [lastHooks, setLastHooks] = useState<HookResult[]>([])
  const [commitStep, setCommitStep] = useState<string | null>(null)
  const [aiBusy, setAiBusy] = useState(false)
  // Vero solo mentre l'AI analizza il diff: in quel caso la pagina resta bloccata.
  const [aiRunning, setAiRunning] = useState(false)
  const [pending, setPending] = useState<CommitAiPreview | null>(null)
  const [suggestion, setSuggestion] = useState<CommitSuggestion | null>(null)
  // Commit proposti per tipo di file, senza AI.
  const [fixed, setFixed] = useState<{ groups: CommitSplit[]; left: string[] } | null>(null)
  // Gruppo proposto dall'AI messo in stage con «Prepara il commit»: dopo il commit si toglie solo lui.
  const [prepared, setPrepared] = useState<CommitSplit | null>(null)
  const seenKey = `devhub.git.ai-ok.${repo.id}`

  const requestSuggestion = async (excludePaths: string[]) => {
    setAiBusy(true)
    setAiRunning(true)
    try {
      const result = await window.desktop.git.commitAi.suggest(repo.id, excludePaths)
      onMessage(result.message)
      // I file non di codice che l'AI non vede vanno in commit proposti per tipo, così non restano fuori.
      const aiFiles = new Set(result.split.flatMap((g) => g.files))
      const rest = fixedCommitGroups(
        stagedPaths.filter((p) => !aiFiles.has(p)),
        settings.commitLanguage,
      ).groups
      setSuggestion(result.split.length > 0 ? { ...result, split: [...result.split, ...rest] } : result)
      setFixed(null)
      setPrepared(null)
      setFailure(null)
      try {
        localStorage.setItem(seenKey, '1')
      } catch {
        /* storage non disponibile: il riepilogo verrà mostrato di nuovo */
      }
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setAiBusy(false)
      setAiRunning(false)
    }
  }

  const startSuggestion = async () => {
    setAiBusy(true)
    try {
      const preview = await window.desktop.git.commitAi.preview(repo.id, [])
      let seen = false
      try {
        seen = localStorage.getItem(seenKey) === '1'
      } catch {
        seen = false
      }
      if (!seen || preview.secrets.length > 0) setPending(preview)
      else {
        setAiBusy(false)
        await requestSuggestion([])
      }
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setAiBusy(false)
    }
  }

  const suggestFixed = () => {
    const result = fixedCommitGroups(stagedPaths, settings.commitLanguage)
    if (result.groups.length === 0) {
      toast('info', 'Nessun file non di codice in stage da raggruppare per tipo.')
      return
    }
    setSuggestion(null)
    setFixed(result)
  }

  const prepareGroup = async (group: CommitSplit) => {
    setAiBusy(true)
    try {
      await window.desktop.git.unstage(repo.id, null)
      await window.desktop.git.stage(repo.id, group.files)
      onMessage(group.message)
      setPrepared(group)
      onDone()
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setAiBusy(false)
    }
  }

  // Crea in fila tutti i commit proposti dall'AI: ognuno mette in stage solo i suoi file. Si ferma al primo errore.
  const commitAll = async (groups: CommitSplit[]) => {
    const bad = settings.verifyConventional ? groups.filter((g) => !validateConventional(g.message).ok) : []
    if (bad.length > 0) {
      toast('error', `Messaggi non validi: ${bad.map((g) => g.message.split('\n')[0]).join('; ')}`)
      return
    }
    if (!skip && hooksNeedTrust(repo)) {
      toast('info', 'Prima approva i comandi degli hook: fai un commit normale, poi riprova.')
      return
    }
    const ok = await askConfirm({
      title: `Creare ${groups.length} commit?`,
      text: 'Ogni gruppo viene messo in stage e committato in ordine. Se un commit fallisce ci si ferma lì, e i gruppi restanti restano da fare.',
      confirmLabel: `Crea ${groups.length} commit`,
    })
    if (!ok) return
    setFailure(null)
    setLastHooks([])
    setBusy(true)
    let done = 0
    // Ogni commit rilancia gli hook: si raccolgono tutti, con il numero del commit davanti.
    const allHooks: HookResult[] = []
    try {
      for (const [i, g] of groups.entries()) {
        setCommitStep(`Commit ${i + 1} di ${groups.length}: ${splitMessage(g.message).subject}`)
        await window.desktop.git.unstage(repo.id, null)
        await window.desktop.git.stage(repo.id, g.files)
        const outcome = await runWithOutput(commitScope, (runId) =>
          window.desktop.git.commit(repo.id, {
            message: g.message,
            skipHooks: skip,
            runId,
          }),
        )
        allHooks.push(
          ...outcome.hooks.map((h) => ({
            ...h,
            id: `${i}-${h.id}`,
            label: `[${i + 1}/${groups.length}] ${h.label || h.command}`,
          })),
        )
        setLastHooks(allHooks)
        if (!outcome.ok) {
          setFailure({
            message: outcome.message,
            problems: outcome.problems,
            hooks: allHooks,
            secrets: outcome.secrets,
          })
          break
        }
        done += 1
        setSuggestion((s) => (s ? { ...s, split: s.split.filter((x) => x !== g) } : s))
      }
    } catch (e) {
      setFailure({ message: cleanError(e), problems: [], hooks: [] })
    } finally {
      setBusy(false)
      setCommitStep(null)
    }
    if (done > 0) {
      toast('success', `${done} ${done === 1 ? 'commit creato' : 'commit creati'}.`)
      onMessage('')
      setPrepared(null)
      setFixed(null)
      setSkip(false)
      setSuggestion((s) => (s && s.split.length === 0 ? null : s))
    }
    onDone()
  }

  const subject = splitMessage(message).subject
  const textRef = useRef<HTMLTextAreaElement>(null)

  /** Inserisce l'emoji dove si trova il cursore (in fondo se la casella non è mai stata usata). */
  function insertEmoji(emoji: string) {
    const el = textRef.current
    const start = el?.selectionStart ?? message.length
    const end = el?.selectionEnd ?? message.length
    onMessage(`${message.slice(0, start)}${emoji} ${message.slice(end)}`)
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start + emoji.length + 1, start + emoji.length + 1)
    })
  }
  const check = settings.verifyConventional && message.trim() ? validateConventional(message) : null
  // La verifica mostrata parte dopo una breve pausa nella digitazione; Committa usa sempre `check`.
  const settledMessage = useDebouncedValue(message, 300)
  const checkPending = settings.verifyConventional && settledMessage !== message
  const shownCheck =
    settings.verifyConventional && settledMessage.trim() ? validateConventional(settledMessage) : null
  const canCommit = !busyNow && stagedCount > 0 && message.trim() !== '' && (!check || check.ok)

  const submit = async () => {
    setFailure(null)
    setLastHooks([])
    if (skip) {
      const ok = await askConfirm({
        title: 'Salta gli hook',
        text: 'I controlli pre-commit e commit-msg non verranno eseguiti. Procedere comunque?',
        confirmLabel: 'Committa senza hook',
        danger: true,
      })
      if (!ok) return
    }
    if (!skip && hooksNeedTrust(repo)) {
      const ok = await askConfirm({
        title: 'Approva i comandi degli hook',
        text: (
          <div className="space-y-2">
            <p>
              I comandi di questa repo non sono mai stati approvati (o sono cambiati). Verranno eseguiti sul
              tuo PC:
            </p>
            <ul className="space-y-1 font-mono text-xs">
              {HOOK_STAGES.flatMap((s) =>
                repo.hooks[s.id]
                  .filter((h) => h.enabled)
                  .map((h) => (
                    <li key={h.id} className="break-all border border-slate-700 bg-slate-950 px-2 py-1">
                      {s.label}: {h.command}
                    </li>
                  )),
              )}
            </ul>
          </div>
        ),
        confirmLabel: 'Approva ed esegui',
      })
      if (!ok) return
      try {
        await window.desktop.git.hooks.trust(repo.id)
      } catch (e) {
        toast('error', cleanError(e))
        return
      }
    }
    setBusy(true)
    try {
      const outcome = await runWithOutput(commitScope, (runId) =>
        window.desktop.git.commit(repo.id, { message, skipHooks: skip, runId }),
      )
      if (outcome.ok) {
        toast('success', `Commit ${outcome.hash.slice(0, 7)} creato: ${outcome.subject}`)
        setLastHooks(outcome.hooks)
        onMessage('')
        const rest = prepared ? (suggestion?.split ?? []).filter((g) => g !== prepared) : []
        setSuggestion(suggestion && rest.length ? { ...suggestion, split: rest } : null)
        setPrepared(null)
        setSkip(false)
      } else
        setFailure({
          message: outcome.message,
          problems: outcome.problems,
          hooks: outcome.hooks,
          secrets: outcome.secrets,
        })
      onDone()
    } catch (e) {
      setFailure({ message: cleanError(e), problems: [], hooks: [] })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Commit" className="space-y-3 border border-slate-800 p-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <span className="whitespace-nowrap font-medium text-slate-300 text-sm">Messaggio del commit</span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-busy={aiBusy}
            className={suggestButton}
            disabled={busyNow || aiBusy || stagedCount === 0 || repo.aiBlocked}
            title={
              repo.aiBlocked
                ? 'Questa repo è segnata «Non inviare all’AI»'
                : stagedCount === 0
                  ? 'Metti in stage almeno un file'
                  : 'Propone un messaggio leggendo il diff in stage'
            }
            onClick={() => void startSuggestion()}
          >
            <Sparkles size={13} className={aiBusy ? 'animate-pulse' : ''} />
            {aiBusy ? 'Analizzo il diff…' : 'Suggerisci con AI'}
          </button>
          <button
            type="button"
            className={suggestButton}
            disabled={busyNow || aiBusy || stagedCount === 0}
            title="Propone un commit per tipo di file (documenti, configurazione, dipendenze, dati), con messaggi fissi e senza AI"
            onClick={suggestFixed}
          >
            <ListChecks size={13} aria-hidden="true" />
            Suggerisci senza AI
          </button>
        </div>
      </div>
      <label className="block font-medium text-slate-300 text-sm">
        <span className="sr-only">Messaggio del commit</span>
        <textarea
          ref={textRef}
          rows={4}
          className={`${field} max-h-80 resize-none font-mono [field-sizing:content]`}
          placeholder={'feat(ambito): descrizione breve\n\nCorpo facoltativo, dopo una riga vuota'}
          value={message}
          onChange={(e) => onMessage(e.target.value)}
        />
      </label>
      <CommitTemplates
        current={message}
        disabled={busyNow}
        stagedPaths={stagedPaths}
        onPick={(text) => {
          onMessage(text)
          textRef.current?.focus()
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-2">
          <span className={subject.length > MAX_SUBJECT_LENGTH ? 'text-red-300' : 'text-slate-500'}>
            Prima riga: {subject.length}/{MAX_SUBJECT_LENGTH}
          </span>
          <EmojiPicker onPick={insertEmoji} disabled={busyNow} />
        </span>
        {settings.verifyConventional ? (
          <span className="flex items-center gap-1.5 text-slate-500">
            {checkPending && <span aria-hidden="true" className="size-1.5 animate-pulse bg-sky-300" />}
            {checkPending ? 'Verifica in corso…' : 'Conventional Commits verificate'}
          </span>
        ) : (
          <span className="text-amber-200">Verifica dei messaggi disattivata (Impostazioni → Git)</span>
        )}
      </div>
      {suggestion && (
        <AiSuggestionInfo
          suggestion={suggestion}
          busy={busyNow || aiBusy}
          onUseGroup={(g) => void prepareGroup(g)}
          onCommitAll={(groups) => void commitAll(groups)}
          onDismiss={() => setSuggestion(null)}
        />
      )}
      {fixed && (
        <FixedCommitsInfo
          groups={fixed.groups}
          left={fixed.left}
          busy={busyNow || aiBusy}
          onCommitAll={(groups) => void commitAll(groups)}
          onDismiss={() => setFixed(null)}
        />
      )}
      {pending && (
        <AiSendDialog
          repoId={repo.id}
          preview={pending}
          onRecheck={async () => {
            try {
              setPending(await window.desktop.git.commitAi.preview(repo.id, []))
            } catch (e) {
              toast('error', cleanError(e))
            }
          }}
          onCancel={() => setPending(null)}
          onConfirm={() => {
            const secretFiles = [...new Set(pending.secrets.map((s) => s.path))]
            setPending(null)
            void requestSuggestion(secretFiles)
          }}
        />
      )}
      {shownCheck && (
        <div key={settledMessage} className="animate-check-in">
          {shownCheck.ok ? (
            <p role="status" className="text-green-300 text-xs">
              Messaggio conforme alle Conventional Commits.
            </p>
          ) : (
            <ul role="status" className="list-disc space-y-0.5 pl-5 text-amber-200 text-xs">
              {shownCheck.problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-slate-400 text-xs">
          <Checkbox checked={skip} onChange={(v) => setSkip(v)} />
          Salta gli hook
        </label>
        <button type="button" className={btnPrimary} disabled={!canCommit} onClick={() => void submit()}>
          {busyNow ? 'Commit in corso…' : `Committa ${stagedCount ? `(${stagedCount} file)` : ''}`}
        </button>
      </div>
      {stagedCount === 0 && (
        <p className="text-slate-500 text-xs">Metti in stage almeno un file per poter committare.</p>
      )}
      {aiRunning && <AiBusyOverlay />}
      {busyNow && !skip && (
        <CommitProgress
          repo={repo}
          live={live}
          step={commitStep ?? undefined}
          onCancel={() => cancelRunWithOutput(commitScope)}
        />
      )}
      {failure && (
        <HookErrorBox
          message={failure.message}
          problems={failure.problems}
          hooks={failure.hooks}
          onClose={() => {
            setFailure(null)
            setLastHooks([])
          }}
        />
      )}
      {failure?.secrets && failure.secrets.length > 0 && (
        <SecretFindings
          repoId={repo.id}
          secrets={failure.secrets}
          onAllowed={() => {
            setFailure(null)
            toast('info', 'Falso positivo registrato: riprova il commit.')
          }}
        />
      )}
      {failure && isIdentityError(failure.message) && (
        <IdentityForm repoId={repo.id} onSaved={() => void submit()} />
      )}
      {!failure && lastHooks.length > 0 && <HookResults results={lastHooks} />}
    </section>
  )
}

/** Modifiche della repo: stage/unstage per file, diff e commit con hook. */
export function ChangesTab({
  repo,
  status,
  settings,
  message,
  onMessage,
  onChanged,
}: {
  repo: GitRepo
  status: GitStatus
  settings: GitSettings
  message: string
  onMessage: (value: string) => void
  onChanged: () => void | Promise<void>
}) {
  const toast = useToast()
  const [selection, setSelection] = useState<Selection | null>(null)
  // Dopo il clic sul nome del file il diff va a tutta larghezza; «Torna alle modifiche» riapre la lista.
  const [wide, setWide] = useState(false)
  // Ripristinare un blocco non cambia la lista dei file: questo contatore ricarica comunque il diff.
  const [diffRev, setDiffRev] = useState(0)
  const [busy, setBusy] = useState(false)

  const conflicts = status.files.filter((f) => f.conflict)
  const staged = status.files.filter((f) => !f.conflict && f.index)
  const unstaged = status.files.filter((f) => !f.conflict && f.worktree && f.worktree !== 'untracked')
  const untracked = status.files.filter((f) => f.worktree === 'untracked')

  // Se il file selezionato non è più in quel gruppo (es. dopo lo stage) si passa all'altro gruppo.
  useEffect(() => {
    if (!selection) return
    const has = (group: Group, list: FileChange[]) =>
      selection.group === group && list.some((f) => f.path === selection.path)
    if (
      has('conflict', conflicts) ||
      has('staged', staged) ||
      has('worktree', unstaged) ||
      has('untracked', untracked)
    )
      return
    const moved = staged.find((f) => f.path === selection.path)
      ? 'staged'
      : unstaged.find((f) => f.path === selection.path)
        ? 'worktree'
        : untracked.find((f) => f.path === selection.path)
          ? 'untracked'
          : null
    setSelection(moved ? { group: moved, path: selection.path } : null)
  }, [selection, conflicts, staged, unstaged, untracked])

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    try {
      await fn()
      await onChanged()
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  const stage = (paths: string[] | null) => act(() => window.desktop.git.stage(repo.id, paths))
  const unstage = (paths: string[] | null) => act(() => window.desktop.git.unstage(repo.id, paths))
  // modificati e non tracciati insieme; con dei conflitti si indicano i file, per non darli per risolti
  const pending = [...unstaged, ...untracked]
  const stageAll = () => void stage(conflicts.length > 0 ? pending.map((f) => f.path) : null)
  const discard = (file: FileChange) =>
    void askConfirm({
      title: 'Scarta le modifiche',
      text:
        file.worktree === 'untracked'
          ? `Eliminare il file non tracciato «${file.path}»? Non si può annullare.`
          : `Scartare le modifiche non in stage di «${file.path}»? Non si può annullare.`,
      confirmLabel: 'Scarta',
      danger: true,
    }).then((ok) => {
      if (ok) void act(() => window.desktop.git.discard(repo.id, [file.path]))
    })

  const discardHunk = (path: string, index: number) =>
    void askConfirm({
      title: 'Ripristina questo blocco',
      text: `Le righe di questo blocco di «${path}» tornano come nell’ultima versione in stage o nel commit. Non si può annullare.`,
      confirmLabel: 'Ripristina',
      danger: true,
    }).then((ok) => {
      if (ok)
        void act(async () => {
          await window.desktop.git.discardHunk(repo.id, path, index)
          setDiffRev((r) => r + 1)
        })
    })

  const select = (group: Group, file: FileChange) => {
    setSelection({ group, path: file.path })
    setWide(true)
  }
  const isSel = (group: Group, file: FileChange) => selection?.group === group && selection.path === file.path
  const version = status.files.map((f) => `${f.path}:${f.index}:${f.worktree}`).join('|')

  if (wide && selection)
    return (
      <div className="min-w-0 space-y-3">
        <BackToList label="Torna alle modifiche" onClick={() => setWide(false)} />
        <DiffPane
          repoId={repo.id}
          selection={selection}
          version={`${version}:${diffRev}`}
          onDiscardHunk={
            selection.group === 'worktree' ? (index) => discardHunk(selection.path, index) : undefined
          }
        />
      </div>
    )
  return (
    <div className="min-w-0 space-y-4">
      <div className="space-y-4">
        {status.operation && (
          <p
            role="status"
            className="border-amber-400 border-l-2 bg-amber-950/30 px-4 py-3 text-amber-100 text-sm"
          >
            C’è un <b>{OPERATION_LABEL[status.operation]}</b> in corso: portalo a termine (o annullalo) dal
            terminale.
          </p>
        )}
        <CommitBox
          repo={repo}
          settings={settings}
          stagedCount={staged.length}
          stagedPaths={staged.map((f) => f.path)}
          message={message}
          onMessage={onMessage}
          onDone={() => void onChanged()}
        />
        {pending.length > 0 && (
          <button type="button" className={`${btnSecondary} w-full`} disabled={busy} onClick={stageAll}>
            <ListPlus size={15} /> Inserisci tutto in stage ({pending.length})
          </button>
        )}
        {status.files.length === 0 ? (
          <Empty>Nessuna modifica: l’albero di lavoro è pulito.</Empty>
        ) : (
          <>
            {conflicts.length > 0 && (
              <FileGroup title="Conflitti" count={conflicts.length} tone="conflict">
                {conflicts.map((f) => (
                  <Row
                    key={f.path}
                    file={f}
                    state={null}
                    selected={isSel('conflict', f)}
                    busy={busy}
                    onSelect={() => select('conflict', f)}
                    actions={[]}
                  />
                ))}
              </FileGroup>
            )}
            {staged.length > 0 && (
              <FileGroup
                title="In stage"
                count={staged.length}
                tone="staged"
                bulk={{
                  label: 'Togli tutto dallo stage',
                  disabled: busy,
                  run: () => void unstage(null),
                }}
              >
                {staged.map((f) => (
                  <Row
                    key={f.path}
                    file={f}
                    state={f.index}
                    selected={isSel('staged', f)}
                    busy={busy}
                    onSelect={() => select('staged', f)}
                    actions={[
                      {
                        label: 'Togli dallo stage',
                        icon: Minus,
                        run: () => void unstage([f.path]),
                      },
                    ]}
                  />
                ))}
              </FileGroup>
            )}
            {unstaged.length > 0 && (
              <FileGroup
                title="Modificati"
                count={unstaged.length}
                tone="worktree"
                bulk={{
                  label: 'Metti tutto in stage',
                  disabled: busy,
                  run: () => void stage(unstaged.map((f) => f.path)),
                }}
              >
                {unstaged.map((f) => (
                  <Row
                    key={f.path}
                    file={f}
                    state={f.worktree}
                    selected={isSel('worktree', f)}
                    busy={busy}
                    onSelect={() => select('worktree', f)}
                    actions={[
                      {
                        label: 'Metti in stage',
                        icon: Plus,
                        run: () => void stage([f.path]),
                      },
                      {
                        label: 'Scarta le modifiche',
                        icon: Undo2,
                        danger: true,
                        run: () => discard(f),
                      },
                    ]}
                  />
                ))}
              </FileGroup>
            )}
            {untracked.length > 0 && (
              <FileGroup
                title="Non tracciati"
                count={untracked.length}
                tone="untracked"
                bulk={{
                  label: 'Metti tutto in stage',
                  disabled: busy,
                  run: () => void stage(untracked.map((f) => f.path)),
                }}
              >
                {untracked.map((f) => (
                  <Row
                    key={f.path}
                    file={f}
                    state="untracked"
                    selected={isSel('untracked', f)}
                    busy={busy}
                    onSelect={() => select('untracked', f)}
                    actions={[
                      {
                        label: 'Metti in stage',
                        icon: Plus,
                        run: () => void stage([f.path]),
                      },
                      {
                        label: 'Elimina il file',
                        icon: Undo2,
                        danger: true,
                        run: () => discard(f),
                      },
                    ]}
                  />
                ))}
              </FileGroup>
            )}
          </>
        )}
        {status.truncated && (
          <p className="text-slate-500 text-xs">Elenco tagliato: ci sono più di 5000 file modificati.</p>
        )}
      </div>
    </div>
  )
}
