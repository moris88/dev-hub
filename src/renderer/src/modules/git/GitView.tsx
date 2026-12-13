import { type GitInfo, type GitRepo, type GitStatus, repoForFolder, tagCounts } from '@shared/git'
import { type GitSection, isGitSection } from '@shared/git-sections'
import type { GithubRemote } from '@shared/github'
import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import {
  ArrowLeft,
  Ban,
  BookOpen,
  Bot,
  ChevronDown,
  Code2,
  ExternalLink,
  FileCode2,
  FolderOpen,
  GitBranch,
  Link2,
  ListChecks,
  MoreHorizontal,
  Plus,
  RefreshCw,
  ShieldOff,
  Sparkles,
  SquareTerminal,
  Terminal,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { MenuButton } from '../../components/MenuButton'
import {
  askConfirm,
  Badge,
  btnPrimary,
  btnSecondary,
  Empty,
  iconBtn,
  PageHeader,
  useToast,
} from '../../components/ui'
import {
  pendingClaudeDirAtom,
  pendingGitDirAtom,
  pendingIdeDirAtom,
  pendingPlanningDirAtom,
  pendingScriptsAtom,
  settingsAtom,
  viewAtom,
} from '../../store/atoms'
import { ActionsTab } from './ActionsTab'
import { AuditTab } from './AuditTab'
import { BranchesTab } from './BranchesTab'
import { ChangesTab } from './ChangesTab'
import { CloneModal } from './CloneModal'
import { EnvTab } from './EnvTab'
import { GithubCreateModal } from './GithubCreate'
import { GithubGate } from './GithubGate'
import { HistoryTab } from './HistoryTab'
import { HooksModal } from './HooksModal'
import { IgnoreTab } from './IgnoreTab'
import { InitModal } from './InitModal'
import { IssuesTab } from './IssuesTab'
import { LocalMergeTab } from './LocalMergeTab'
import { NewRepoModal } from './NewRepoModal'
import { PackagesTab } from './PackagesTab'
import { PullRequestTab } from './PullRequestTab'
import { PushBlockModal } from './PushBlockModal'
import { ReadmeModal } from './ReadmeModal'
import { RebaseTab } from './RebaseTab'
import { ReleaseTab } from './ReleaseTab'
import { RepoDetailsModal } from './RepoDetailsModal'
import { RepoList } from './RepoList'
import { RepoSections } from './RepoSections'
import { ReviewTab } from './ReviewTab'
import { StashTab } from './StashTab'
import { SyncMenu, SyncStatus, useSync } from './SyncBar'
import { useGitAiEngine } from './useGitAiEngine'

const LAST_REPO_KEY = 'devhub.git.repo'
const TAB_KEY = 'devhub.git.tab'

function readTab(): GitSection {
  try {
    const v = localStorage.getItem(TAB_KEY)
    return isGitSection(v) ? v : 'changes'
  } catch {
    return 'changes'
  }
}

const cleanError = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

function readLast(): string | null {
  try {
    return localStorage.getItem(LAST_REPO_KEY)
  } catch {
    return null
  }
}

export function GitView() {
  const toast = useToast()
  const settings = useAtomValue(settingsAtom)
  const setView = useSetAtom(viewAtom)
  const setClaudeDir = useSetAtom(pendingClaudeDirAtom)
  const [aiEngine, setAiEngine] = useGitAiEngine()
  const setIdeDir = useSetAtom(pendingIdeDirAtom)
  const [pendingGit, setPendingGit] = useAtom(pendingGitDirAtom)
  const setPlanningDir = useSetAtom(pendingPlanningDirAtom)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [hooksOpen, setHooksOpen] = useState(false)
  const [pushBlockOpen, setPushBlockOpen] = useState(false)
  const [newOpen, setNewOpen] = useState(false)
  const [cloneUrl, setCloneUrl] = useState<string | null>(null)
  const [ghOpen, setGhOpen] = useState(false)
  const [listOpen, setListOpen] = useState(() => readLast() === null)
  const [initOpen, setInitOpen] = useState(false)
  const [readmeOpen, setReadmeOpen] = useState(false)
  const [detailsFor, setDetailsFor] = useState<GitRepo | null>(null)
  const [remote, setRemote] = useState<GithubRemote | null>(null)
  const [info, setInfo] = useState<GitInfo | null>(null)
  const [repos, setRepos] = useState<GitRepo[] | null>(null)
  const [activeId, setActiveId] = useState<string | null>(readLast)
  const [tab, setTab] = useState<GitSection>(readTab)
  const chooseTab = useCallback((next: GitSection) => {
    setTab(next)
    try {
      localStorage.setItem(TAB_KEY, next)
    } catch {
      // la sezione ricordata è solo una comodità
    }
  }, [])
  const [status, setStatus] = useState<GitStatus | null>(null)
  const [branches, setBranches] = useState<string[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const active = repos?.find((r) => r.id === activeId) ?? null

  const loadRepos = useCallback(async () => {
    try {
      setRepos(await window.desktop.git.repos.list())
    } catch (e) {
      setRepos([])
      toast('error', cleanError(e))
    }
  }, [toast])

  useEffect(() => {
    void window.desktop.git
      .info()
      .then(setInfo)
      .catch(() => undefined)
    void loadRepos()
  }, [loadRepos])

  const select = useCallback((id: string | null) => {
    setActiveId(id)
    try {
      if (id) localStorage.setItem(LAST_REPO_KEY, id)
    } catch {
      // la repo ricordata è solo una comodità
    }
  }, [])

  // Da IDE o Claude: apre la repo che contiene la cartella, se è tra quelle salvate.
  useEffect(() => {
    if (!pendingGit || !repos) return
    const repo = repoForFolder(repos, pendingGit)
    setPendingGit(null)
    if (repo) select(repo.id)
    else toast('info', 'Questa cartella non è in una repo salvata: aggiungila con «Aggiungi repository».')
  }, [pendingGit, repos, setPendingGit, toast, select])

  // Se la repo ricordata non esiste più si passa alla prima disponibile.
  useEffect(() => {
    if (repos?.length && !repos.some((r) => r.id === activeId)) select(repos[0]?.id ?? null)
  }, [repos, activeId, select])

  const scriptsOf = useAtomValue(pendingScriptsAtom)
  useEffect(() => {
    if (!scriptsOf || !repos?.some((r) => r.id === scriptsOf)) return
    select(scriptsOf)
    chooseTab('packages')
  }, [scriptsOf, repos, select, chooseTab])

  const refresh = useCallback(async () => {
    if (!activeId || !repos?.some((r) => r.id === activeId)) return
    setLoading(true)
    setError('')
    try {
      const [s, b] = await Promise.all([
        window.desktop.git.status(activeId),
        window.desktop.git.branches(activeId),
      ])
      setStatus(s)
      setBranches(b)
    } catch (e) {
      setStatus(null)
      setBranches([])
      setError(cleanError(e))
    } finally {
      setLoading(false)
    }
  }, [activeId, repos])

  const sync = useSync({
    repo: active,
    status,
    onChanged: refresh,
    onRepoChanged: loadRepos,
  })

  useEffect(() => {
    setStatus(null)
    void refresh()
  }, [refresh])

  // Aggiorna tornando sull'app (si lavora spesso dal terminale o dall'editor).
  useEffect(() => {
    const onFocus = () => void refresh()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [refresh])

  const run = async (action: () => Promise<unknown>) => {
    try {
      await action()
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  const add = () =>
    run(async () => {
      const repo = await window.desktop.git.repos.add()
      if (!repo) return
      await loadRepos()
      select(repo.id)
      setListOpen(false)
      await window.desktop.git.repos.open(repo.id)
    })

  const choose = (repo: GitRepo) => {
    select(repo.id)
    setListOpen(false)
    void run(async () => {
      await window.desktop.git.repos.open(repo.id)
      await loadRepos()
    })
  }

  const remove = (repo: GitRepo) =>
    void askConfirm({
      title: 'Rimuovi repo',
      text: `Togliere «${repo.name}» dall'elenco? La cartella e i suoi file non vengono toccati.`,
      confirmLabel: 'Rimuovi',
      danger: true,
    }).then((ok) => {
      if (ok)
        void run(async () => {
          await window.desktop.git.repos.remove(repo.id)
          await loadRepos()
        })
    })

  const relink = (repo: GitRepo) =>
    run(async () => {
      if (await window.desktop.git.repos.relink(repo.id)) {
        await loadRepos()
        await refresh()
      }
    })

  // il remote GitHub della repo attiva decide se «Apri GitHub» è attivo
  useEffect(() => {
    setRemote(null)
    if (!activeId) return
    let live = true
    window.desktop.git.github
      .state(activeId)
      .then((s) => live && setRemote(s.remote))
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [activeId])

  const toggleBlock = (repo: GitRepo) =>
    run(async () => {
      await window.desktop.git.repos.update({
        ...repo,
        aiBlocked: !repo.aiBlocked,
      })
      await loadRepos()
    })

  if (info && (!info.available || !info.supported))
    return (
      <div className="px-6 py-5">
        <PageHeader title="Git" />
        <div className="mt-6">
          <Empty>{info.problem}</Empty>
        </div>
      </div>
    )

  const changes = status?.files.length ?? 0
  const tags = tagCounts(repos ?? [])
  const hookCount = active
    ? Object.values(active.hooks).reduce((n, list) => n + list.filter((h) => h.enabled).length, 0)
    : 0

  return (
    <div className="flex h-full min-h-0 flex-col px-6 py-5">
      <PageHeader title="Git" text="Le tue repo locali: stato, cronologia e lavoro con GitHub.">
        <button type="button" className={btnSecondary} onClick={() => void add()}>
          <FolderOpen size={15} /> Aggiungi repository
        </button>
        <button type="button" className={btnPrimary} onClick={() => setNewOpen(true)}>
          <Plus size={15} /> Nuova repo
        </button>
      </PageHeader>
      {listOpen || !active ? (
        <div className="mt-4 flex min-h-0 flex-1 flex-col">
          <RepoList
            repos={repos}
            activeId={activeId}
            onOpen={choose}
            onEdit={setDetailsFor}
            onRemove={remove}
          />
        </div>
      ) : (
        <section aria-label="Repo attiva" className="mt-4 flex min-h-0 min-w-0 flex-1 flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-start gap-2">
              <button
                type="button"
                className={`${iconBtn} mt-0.5`}
                title="Tutte le repo"
                aria-label="Torna all'elenco delle repo"
                onClick={() => setListOpen(true)}
              >
                <ArrowLeft size={16} />
              </button>
              <div className="min-w-0">
                {(repos?.length ?? 0) > 1 ? (
                  <div className="relative inline-flex max-w-full items-center">
                    <select
                      aria-label="Cambia repo"
                      title="Cambia repo"
                      className="max-w-full cursor-pointer appearance-none truncate border border-transparent bg-transparent py-0.5 pr-7 pl-1 font-semibold text-lg hover:border-slate-700 hover:bg-panel focus:border-emerald-500 focus:outline-none"
                      value={active.id}
                      onChange={(e) => {
                        const next = repos?.find((r) => r.id === e.target.value)
                        if (next) choose(next)
                      }}
                    >
                      {repos?.map((r) => (
                        <option key={r.id} value={r.id} className="bg-panel font-normal text-sm">
                          {r.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      size={16}
                      className="pointer-events-none absolute right-1.5 text-slate-400"
                    />
                  </div>
                ) : (
                  <h2 className="truncate font-semibold text-lg">{active.name}</h2>
                )}
                <p className="flex flex-wrap items-center gap-2 text-slate-400 text-sm">
                  <GitBranch size={14} />
                  <span className="font-mono">
                    {status
                      ? (status.branch ?? `HEAD staccato${status.head ? ` (${status.head})` : ''}`)
                      : '…'}
                  </span>
                  {active.aiBlocked && (
                    <Badge>
                      <ShieldOff size={12} className="mr-1 inline" />
                      AI bloccata
                    </Badge>
                  )}
                  {status?.upstream && (
                    <Badge>
                      {status.upstream}: ↑{status.ahead} ↓{status.behind}
                    </Badge>
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {!error && <SyncMenu sync={sync} />}
              <MenuButton
                label="Apri in…"
                icon={ExternalLink}
                groups={[
                  {
                    title: 'In Dev Hub',
                    items: [
                      {
                        label: 'IDE',
                        icon: FileCode2,
                        hint: 'Esplora e correggi i file',
                        onSelect: () => {
                          setIdeDir(active.path)
                          setView('ide')
                        },
                      },
                      {
                        label: 'Claude Code',
                        icon: Bot,
                        hint: 'Avvia Claude Code nella repo',
                        onSelect: () => {
                          setClaudeDir(active.path)
                          setView('claude')
                        },
                      },
                    ],
                  },
                  {
                    title: 'Fuori da Dev Hub',
                    items: [
                      {
                        label: 'VS Code',
                        icon: Code2,
                        onSelect: () => void run(() => window.desktop.git.repos.openVscode(active.id)),
                      },
                      {
                        label: 'Terminale',
                        icon: SquareTerminal,
                        onSelect: () => void run(() => window.desktop.git.repos.openTerminal(active.id)),
                      },
                      {
                        label: 'GitHub',
                        icon: ExternalLink,
                        hint: remote
                          ? `${remote.owner}/${remote.repo}`
                          : 'La repo non ha un remote su GitHub.com',
                        disabled: !remote,
                        onSelect: () =>
                          remote &&
                          void run(() =>
                            window.desktop.git.github.open(
                              `https://github.com/${remote.owner}/${remote.repo}`,
                            ),
                          ),
                      },
                      {
                        label: 'Esplora file',
                        icon: FolderOpen,
                        onSelect: () => void run(() => window.desktop.git.repos.reveal(active.id)),
                      },
                    ],
                  },
                ]}
              />
              <MenuButton
                label="Altro"
                icon={MoreHorizontal}
                groups={[
                  {
                    items: [
                      {
                        label: 'README',
                        icon: BookOpen,
                        hint: 'Leggi il README della repo',
                        onSelect: () => setReadmeOpen(true),
                      },
                      {
                        label: 'Planning',
                        icon: ListChecks,
                        hint: 'Pianifica un lavoro su questa repo',
                        onSelect: () => {
                          setPlanningDir(active.path)
                          setView('planning')
                        },
                      },
                    ],
                  },
                  {
                    title: 'Impostazioni della repo',
                    items: [
                      {
                        label: 'Hook',
                        icon: Terminal,
                        hint: 'Comandi prima di commit e push',
                        extra: hookCount > 0 ? <Badge>{hookCount}</Badge> : undefined,
                        onSelect: () => setHooksOpen(true),
                      },
                      {
                        label: 'Push bloccati',
                        icon: Ban,
                        hint: 'Rami su cui non si può fare il push diretto',
                        extra:
                          active.pushBlockedBranches.length > 0 ? (
                            <Badge>{active.pushBlockedBranches.length}</Badge>
                          ) : undefined,
                        onSelect: () => setPushBlockOpen(true),
                      },
                      {
                        label: active.aiBlocked ? 'Sblocca AI' : 'Blocca AI',
                        icon: ShieldOff,
                        hint: active.aiBlocked
                          ? "Ora nessun dato della repo va all'AI"
                          : "Nessun dato della repo verrà inviato all'AI",
                        onSelect: () => void toggleBlock(active),
                      },
                      {
                        label: 'Usa Claude Code',
                        icon: Sparkles,
                        hint:
                          aiEngine === 'claude-code'
                            ? 'Le funzioni AI di Git usano Claude Code (solo testo)'
                            : 'Spento: le funzioni AI di Git usano l’API',
                        checked: aiEngine === 'claude-code',
                        disabled: active.aiBlocked,
                        onSelect: () => setAiEngine(aiEngine === 'claude-code' ? 'api' : 'claude-code'),
                      },
                    ],
                  },
                ]}
              />
              <button
                type="button"
                className={iconBtn}
                title="Aggiorna"
                aria-label="Aggiorna"
                disabled={loading}
                onClick={() => void refresh()}
              >
                <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
              </button>
            </div>
          </div>
          {!error && <SyncStatus sync={sync} />}
          {error ? (
            <div role="alert" className="space-y-3 border border-red-500/40 bg-red-950/20 p-4 text-sm">
              <p className="text-red-200">{error}</p>
              {/non esiste più/.test(error) && (
                <button type="button" className={btnSecondary} onClick={() => void relink(active)}>
                  <Link2 size={14} /> Ricollega
                </button>
              )}
            </div>
          ) : (
            <div className="grid min-h-0 flex-1 gap-5 md:grid-cols-[13rem_minmax(0,1fr)]">
              <RepoSections value={tab} onChange={chooseTab} changes={changes} />
              <div className="min-h-0 min-w-0 overflow-y-auto pb-10">
                {tab === 'changes' ? (
                  status ? (
                    <ChangesTab
                      key={active.id}
                      repo={active}
                      status={status}
                      settings={settings.git}
                      message={drafts[active.id] ?? ''}
                      onMessage={(value) => setDrafts((d) => ({ ...d, [active.id]: value }))}
                      onChanged={refresh}
                    />
                  ) : (
                    <p className="text-slate-500 text-sm">Leggo lo stato…</p>
                  )
                ) : tab === 'history' ? (
                  <HistoryTab key={active.id} repoId={active.id} branches={branches} onChanged={refresh} />
                ) : tab === 'branches' ? (
                  <BranchesTab key={active.id} repo={active} status={status} onChanged={refresh} />
                ) : tab === 'merge' ? (
                  <LocalMergeTab key={active.id} repo={active} status={status} onChanged={refresh} />
                ) : tab === 'stash' ? (
                  <StashTab key={active.id} repoId={active.id} status={status} onChanged={refresh} />
                ) : tab === 'release' ? (
                  <ReleaseTab key={active.id} repo={active} onChanged={refresh} />
                ) : tab === 'rebase' ? (
                  <RebaseTab key={active.id} repo={active} branches={branches} onChanged={refresh} />
                ) : tab === 'review' ? (
                  <ReviewTab key={active.id} repo={active} branches={branches} />
                ) : tab === 'env' ? (
                  <EnvTab key={active.id} repoId={active.id} onChanged={refresh} />
                ) : tab === 'ignore' ? (
                  <IgnoreTab key={active.id} repoId={active.id} onChanged={refresh} />
                ) : tab === 'packages' ? (
                  <PackagesTab key={active.id} repo={active} onChanged={refresh} />
                ) : tab === 'actions' ? (
                  <ActionsTab
                    key={active.id}
                    repoId={active.id}
                    branch={status?.branch ?? ''}
                    branches={branches}
                    onChanged={refresh}
                  />
                ) : tab === 'audit' ? (
                  <AuditTab key={active.id} repo={active} onChanged={refresh} />
                ) : (
                  <GithubGate key={`${active.id}-${tab}`} repoId={active.id}>
                    {() =>
                      tab === 'pulls' ? (
                        <PullRequestTab repoId={active.id} branches={branches} />
                      ) : (
                        <IssuesTab repoId={active.id} />
                      )
                    }
                  </GithubGate>
                )}
              </div>
            </div>
          )}
        </section>
      )}
      {initOpen && (
        <InitModal
          defaultDir={settings.git.cloneDir}
          onClose={() => setInitOpen(false)}
          onCreated={async (repo) => {
            await loadRepos()
            select(repo.id)
            setListOpen(false)
            await window.desktop.git.repos.open(repo.id)
          }}
        />
      )}
      {newOpen && (
        <NewRepoModal
          onClose={() => setNewOpen(false)}
          onChoose={(choice) => {
            setNewOpen(false)
            if (choice === 'clone') setCloneUrl('')
            else if (choice === 'local') setInitOpen(true)
            else setGhOpen(true)
          }}
        />
      )}
      {ghOpen && (
        <GithubCreateModal
          onClose={() => setGhOpen(false)}
          onClone={(url) => {
            setGhOpen(false)
            setCloneUrl(url)
          }}
        />
      )}
      {cloneUrl !== null && (
        <CloneModal
          defaultDir={settings.git.cloneDir}
          initialUrl={cloneUrl}
          onClose={() => setCloneUrl(null)}
          onCloned={async (repo) => {
            await loadRepos()
            select(repo.id)
            setListOpen(false)
            await window.desktop.git.repos.open(repo.id)
          }}
        />
      )}
      {detailsFor && (
        <RepoDetailsModal
          repo={detailsFor}
          known={tags.map((t) => t.tag)}
          onClose={() => setDetailsFor(null)}
          onSave={async (description, newTags) => {
            await run(async () => {
              await window.desktop.git.repos.update({
                ...detailsFor,
                description,
                tags: newTags,
              })
              await loadRepos()
              setDetailsFor(null)
            })
          }}
        />
      )}
      {readmeOpen && active && (
        <ReadmeModal repoId={active.id} repoName={active.name} onClose={() => setReadmeOpen(false)} />
      )}
      {hooksOpen && active && (
        <HooksModal repo={active} onClose={() => setHooksOpen(false)} onSaved={() => void loadRepos()} />
      )}
      {pushBlockOpen && active && (
        <PushBlockModal
          repo={active}
          onClose={() => setPushBlockOpen(false)}
          onSaved={() => void loadRepos()}
        />
      )}
    </div>
  )
}
