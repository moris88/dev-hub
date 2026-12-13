import { type ClaudeCodeState, NO_FOLDER_MESSAGE } from '@shared/claude-code'
import { type GitRepo, repoForFolder } from '@shared/git'
import { USER_SCOPE } from '@shared/git-claude'
import { useAtomValue, useSetAtom } from 'jotai'
import {
  Code,
  Files,
  FolderGit2,
  History,
  Loader2,
  RotateCcw,
  Settings2,
  SquareTerminal,
  Terminal,
  X,
} from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { ActiveFolder } from '../../components/ActiveFolder'
import { TerminalPane } from '../../components/TerminalPane'
import { askConfirm, Badge, btnPrimary, btnSecondary, Empty, PageHeader, Tabs } from '../../components/ui'
import { createTerminalController } from '../../lib/terminal-session'
import { viewAtom } from '../../store/atoms'
import { workFolderAtom } from '../../store/workFolder'
import { ClaudeTab } from '../git/ClaudeTab'
import { OpenInGit } from '../ide/OpenInGit'
import { ClaudeHistory } from './ClaudeHistory'

const terminal = createTerminalController({
  shiftEnterNewline: true,
  info: {
    place: { view: 'claude' },
    label: (cwd) => ({ title: 'Claude Code', detail: cwd }),
  },
})

/** Impostazioni Claude della repo che contiene la cartella scelta nella scheda Claude Code. */
function RepoSettings({ folder }: { folder: string }) {
  const setView = useSetAtom(viewAtom)
  const [repos, setRepos] = useState<GitRepo[]>([])
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    window.desktop.git.repos
      .list()
      .then((list) => setRepos(Array.isArray(list) ? list : []))
      .catch(() => undefined)
      .finally(() => setLoaded(true))
  }, [])
  if (!folder) return <Empty>Scegli la cartella di lavoro nella barra laterale.</Empty>
  if (!loaded) return <p className="text-slate-500 text-sm">Carico le repo…</p>
  const repo = repoForFolder(repos, folder)
  if (!repo)
    return (
      <Empty>
        La cartella <span className="font-mono">{folder}</span> non è tra le repo della sezione Git:
        aggiungila lì per gestirne le impostazioni.{' '}
        <button type="button" className="text-emerald-300 hover:underline" onClick={() => setView('git')}>
          Vai a Git
        </button>
      </Empty>
    )
  return (
    <div className="flex min-h-0 flex-col gap-3">
      <p className="text-slate-400 text-sm">
        Repo <span className="font-medium text-slate-200">{repo.name}</span>, dalla cartella di lavoro.
      </p>
      <ClaudeTab key={repo.id} scopeId={repo.id} layout="repo" repo={repo} />
    </div>
  )
}

/** Sezione Claude: Claude Code nel terminale dell'app, nella cartella scelta. Senza cartella non parte. */
export function ClaudeView() {
  // La cartella è la cartella di lavoro della barra laterale: qui non si sceglie.
  const folder = useAtomValue(workFolderAtom)
  const setWorkFolder = useSetAtom(workFolderAtom)
  const setView = useSetAtom(viewAtom)
  const [state, setState] = useState<ClaudeCodeState | null>(null)
  const [tab, setTab] = useState<'terminale' | 'configurazione' | 'repo'>('terminale')
  const [configTab, setConfigTab] = useState<'files' | 'history'>('files')
  const session = terminal.useState()
  const open = session.status !== 'idle'
  const starting = session.status === 'starting'
  const dir = folder.trim()

  const check = useCallback(async () => {
    setState(null)
    try {
      setState(await window.desktop.claudeCode.state())
    } catch {
      setState({ installed: false, version: '' })
    }
  }, [])
  useEffect(() => {
    void check()
  }, [check])

  const confirmEnd = useCallback(
    async (action: string) =>
      session.status !== 'running' ||
      (await askConfirm({
        title: `${action} Claude Code?`,
        text: 'La sessione in corso verrà chiusa.',
        confirmLabel: action,
        danger: true,
      })),
    [session.status],
  )

  const start = async (e: FormEvent) => {
    e.preventDefault()
    if (!dir || !state?.installed || starting) return
    if (await confirmEnd('Riavviare')) await terminal.start('claude', dir)
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto px-6 pt-5 pb-10">
      <PageHeader
        title="Claude"
        text="Claude Code dentro Dev Hub, nella cartella che scegli. Resta aperto anche cambiando sezione."
      >
        <button
          type="button"
          className={btnSecondary}
          onClick={() => {
            // stessa cartella dell'IDE = si torna lì com'era; altrimenti l'IDE apre questa
            const target = (open && session.cwd) || dir
            if (target) setWorkFolder(target)
            setView('ide')
          }}
        >
          <Code size={15} /> Apri nell'IDE
        </button>
        {(open && session.cwd) || dir ? <OpenInGit dir={(open && session.cwd) || dir} /> : null}
      </PageHeader>
      <Tabs
        label="Sezione Claude"
        tabs={[
          { id: 'terminale', icon: SquareTerminal, label: 'Claude Code' },
          {
            id: 'configurazione',
            icon: Settings2,
            label: 'Configurazione generale',
          },
          { id: 'repo', icon: FolderGit2, label: 'Impostazioni repo' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'repo' ? (
        <RepoSettings folder={dir} />
      ) : tab === 'configurazione' ? (
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          <Tabs
            inline
            label="Configurazione generale"
            tabs={[
              { id: 'files', icon: Files, label: 'File' },
              { id: 'history', icon: History, label: 'Memoria e sessioni' },
            ]}
            value={configTab}
            onChange={setConfigTab}
          />
          {configTab === 'history' ? (
            <ClaudeHistory />
          ) : (
            <>
              <p className="text-slate-400 text-sm">
                File di Claude Code validi per tutte le repo, in <span className="font-mono">~/.claude</span>:
                CLAUDE.md, impostazioni, skill, regole, comandi e agenti. Quelli di una singola repo si
                gestiscono nella scheda «Impostazioni repo».
              </p>
              <ClaudeTab scopeId={USER_SCOPE} layout="user" repo={null} />
            </>
          )}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            {!state ? (
              <p className="text-slate-500">Cerco Claude Code…</p>
            ) : state.installed ? (
              <>
                <span className="text-slate-300">Claude Code installato</span>
                {state.version && <Badge>v{state.version}</Badge>}
              </>
            ) : (
              <>
                <p role="alert" className="text-amber-300">
                  Non trovo il comando «claude». Installa Claude Code, poi riavvia Dev Hub o riprova.
                </p>
                <button type="button" className={btnSecondary} onClick={() => void check()}>
                  Riprova
                </button>
              </>
            )}
            {open && <span className="min-w-0 truncate text-slate-500">Aperto in {session.cwd}</span>}
          </div>
          <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => void start(e)}>
            <ActiveFolder folder={dir} />
            <button type="submit" className={btnPrimary} disabled={!dir || !state?.installed || starting}>
              {starting ? (
                <Loader2 size={15} className="animate-spin" />
              ) : open ? (
                <RotateCcw size={15} />
              ) : (
                <Terminal size={15} />
              )}{' '}
              {open ? 'Riavvia Claude Code' : 'Avvia Claude Code'}
            </button>
            <button
              type="button"
              className={btnSecondary}
              disabled={!open}
              onClick={() => void confirmEnd('Chiudere').then((ok) => ok && terminal.close())}
            >
              <X size={15} /> Chiudi
            </button>
          </form>
          {!dir && <p className="text-slate-500 text-sm">{NO_FOLDER_MESSAGE}</p>}
          {session.error && (
            <p role="alert" className="text-amber-300 text-sm">
              {session.error}
            </p>
          )}
          <TerminalPane terminal={terminal} empty="Claude Code non è in esecuzione." />
        </>
      )}
    </div>
  )
}
