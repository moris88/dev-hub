import { filterRepos, type GitInfo, type GitRepo, type GitStatus, tagCounts } from '@shared/git'
import type { GithubRemote } from '@shared/github'
import { useAtomValue, useSetAtom } from 'jotai'
import {
  Archive,
  BookOpen,
  Bot,
  CircleDot,
  Code2,
  Download,
  ExternalLink,
  EyeOff,
  FileCode2,
  FilePen,
  FolderOpen,
  FolderPlus,
  GitBranch,
  GitPullRequest,
  GitPullRequestArrow,
  History,
  Link2,
  ListChecks,
  MoreHorizontal,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldOff,
  Sparkles,
  SquareTerminal,
  Tag,
  Terminal,
  Variable,
  Workflow,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { MenuButton } from '../../components/MenuButton'
import {
  askConfirm,
  Badge,
  btnPrimary,
  btnSecondary,
  chip,
  Empty,
  field,
  iconBtn,
  ListRow,
  listBox,
  PageHeader,
  Tabs,
  useToast,
} from '../../components/ui'
import {
  pendingClaudeDirAtom,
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
import { GithubGate } from './GithubGate'
import { HistoryTab } from './HistoryTab'
import { HooksModal } from './HooksModal'
import { IgnoreTab } from './IgnoreTab'
import { InitModal } from './InitModal'
import { IssuesTab } from './IssuesTab'
import { PackagesTab } from './PackagesTab'
import { PullRequestTab } from './PullRequestTab'
import { ReadmeModal } from './ReadmeModal'
import { RebaseTab } from './RebaseTab'
import { ReleaseTab } from './ReleaseTab'
import { RepoDetailsModal } from './RepoDetailsModal'
import { ReviewTab } from './ReviewTab'
import { StashTab } from './StashTab'
import { SyncBar } from './SyncBar'
import { useGitAiEngine } from './useGitAiEngine'

const LAST_REPO_KEY = 'devhub.git.repo'
type Tab =
  | 'changes'
  | 'history'
  | 'branches'
  | 'stash'
  | 'rebase'
  | 'release'
  | 'review'
  | 'packages'
  | 'env'
  | 'ignore'
  | 'actions'
  | 'audit'
  | 'pulls'
  | 'issues'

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
  const setPlanningDir = useSetAtom(pendingPlanningDirAtom)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [hooksOpen, setHooksOpen] = useState(false)
  const [cloneOpen, setCloneOpen] = useState(false)
  const [initOpen, setInitOpen] = useState(false)
  const [readmeOpen, setReadmeOpen] = useState(false)
  const [detailsFor, setDetailsFor] = useState<GitRepo | null>(null)
  const [query, setQuery] = useState('')
  const [tagFilter, setTagFilter] = useState<string | null>(null)
  const [remote, setRemote] = useState<GithubRemote | null>(null)
  const [info, setInfo] = useState<GitInfo | null>(null)
  const [repos, setRepos] = useState<GitRepo[] | null>(null)
  const [activeId, setActiveId] = useState<string | null>(readLast)
  const [tab, setTab] = useState<Tab>('changes')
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

  // Se la repo ricordata non esiste più si passa alla prima disponibile.
  useEffect(() => {
    if (repos?.length && !repos.some((r) => r.id === activeId)) select(repos[0]?.id ?? null)
  }, [repos, activeId, select])

  const scriptsOf = useAtomValue(pendingScriptsAtom)
  useEffect(() => {
    if (!scriptsOf || !repos?.some((r) => r.id === scriptsOf)) return
    select(scriptsOf)
    setTab('packages')
  }, [scriptsOf, repos, select])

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
      await window.desktop.git.repos.open(repo.id)
    })

  const choose = (repo: GitRepo) => {
    select(repo.id)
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
      await window.desktop.git.repos.update({ ...repo, aiBlocked: !repo.aiBlocked })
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
  const shown = filterRepos(repos ?? [], query, tagFilter)
  const hookCount = active
    ? Object.values(active.hooks).reduce((n, list) => n + list.filter((h) => h.enabled).length, 0)
    : 0

  return (
    <div className="flex h-full min-h-0 flex-col px-6 py-5">
      <PageHeader title="Git" text="Le tue repo locali: stato e cronologia dei commit.">
        <button
          type="button"
          className={btnSecondary}
          disabled={!remote}
          title={
            remote
              ? `Apri ${remote.owner}/${remote.repo} su GitHub`
              : 'La repo non ha un remote su GitHub.com'
          }
          onClick={() =>
            remote &&
            void run(() =>
              window.desktop.git.github.open(`https://github.com/${remote.owner}/${remote.repo}`),
            )
          }
        >
          <ExternalLink size={15} /> Apri GitHub
        </button>
        <button type="button" className={btnSecondary} onClick={() => setInitOpen(true)}>
          <FolderPlus size={15} /> Nuova repo
        </button>
        <button type="button" className={btnSecondary} onClick={() => setCloneOpen(true)}>
          <Download size={15} /> Clona
        </button>
        <button type="button" className={btnPrimary} onClick={() => void add()}>
          <Plus size={15} /> Aggiungi repo
        </button>
      </PageHeader>
      <div className="mt-4 grid min-h-0 flex-1 gap-5 md:grid-cols-[16rem_1fr]">
        <nav aria-label="Repo salvate" className="min-h-0 space-y-1 overflow-y-auto">
          {repos?.length === 0 && <Empty>Aggiungi la prima repo con «Aggiungi repo» o «Clona».</Empty>}
          {(repos?.length ?? 0) > 0 && (
            <div className="space-y-2 pb-1">
              <div className="relative">
                <Search
                  size={14}
                  className="-translate-y-1/2 pointer-events-none absolute top-1/2 left-2 text-slate-500"
                />
                <input
                  type="search"
                  aria-label="Cerca repository"
                  placeholder="Cerca per nome, percorso, tag…"
                  className={`${field} pl-7`}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              {tags.length > 0 && (
                <ul aria-label="Filtra per tag" className="flex flex-wrap gap-1">
                  {tags.map(({ tag, count }) => (
                    <li key={tag}>
                      <button
                        type="button"
                        aria-pressed={tagFilter?.toLowerCase() === tag.toLowerCase()}
                        className={chip(tagFilter?.toLowerCase() === tag.toLowerCase(), true)}
                        onClick={() =>
                          setTagFilter(tagFilter?.toLowerCase() === tag.toLowerCase() ? null : tag)
                        }
                      >
                        {tag} <span className="text-slate-500">{count}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {(repos?.length ?? 0) > 0 && shown.length === 0 && (
            <Empty>Nessuna repo corrisponde ai filtri.</Empty>
          )}
          <ul aria-label="Repository" className={listBox}>
            {shown.map((repo) => (
              <ListRow
                key={repo.id}
                active={repo.id === activeId}
                title={
                  <span className="flex items-center gap-2">
                    <span className="truncate font-medium">{repo.name}</span>
                    {repo.aiBlocked && (
                      <span title="Non inviata all'AI" role="img" aria-label="Non inviata all'AI">
                        <ShieldOff size={13} className="text-amber-300" />
                      </span>
                    )}
                  </span>
                }
                subtitle={
                  <>
                    <span className="block truncate" title={repo.path}>
                      {repo.path}
                    </span>
                    {repo.description && (
                      <span className="mt-0.5 line-clamp-2 block whitespace-normal text-slate-400">
                        {repo.description}
                      </span>
                    )}
                    {repo.tags.length > 0 && (
                      <span className="mt-1 flex flex-wrap gap-1">
                        {repo.tags.map((t) => (
                          <Badge key={t}>{t}</Badge>
                        ))}
                      </span>
                    )}
                  </>
                }
                onSelect={() => choose(repo)}
                actions={
                  <button
                    type="button"
                    className={iconBtn}
                    title="Descrizione e tag"
                    aria-label={`Descrizione e tag di ${repo.name}`}
                    onClick={() => setDetailsFor(repo)}
                  >
                    <Pencil size={14} />
                  </button>
                }
                onDelete={() => remove(repo)}
                deleteLabel={`Rimuovi ${repo.name} dall'elenco`}
              />
            ))}
          </ul>
        </nav>
        <section aria-label="Repo attiva" className="flex min-h-0 min-w-0 flex-col gap-4">
          {!active ? (
            <Empty>Scegli una repo dall'elenco.</Empty>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate font-semibold text-lg">{active.name}</h2>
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
                <div className="flex items-center gap-1">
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
              {!error && (
                <SyncBar repo={active} status={status} onChanged={refresh} onRepoChanged={loadRepos} />
              )}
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
                <>
                  <Tabs
                    inline
                    label="Sezioni della repo"
                    value={tab}
                    onChange={setTab}
                    tabs={[
                      {
                        id: 'changes',
                        icon: FilePen,
                        label: 'Modifiche',
                        badge: changes || undefined,
                        badgeLabel: `${changes} ${changes === 1 ? 'file modificato' : 'file modificati'}`,
                      },
                      { id: 'history', icon: History, label: 'Cronologia' },
                      { id: 'branches', icon: GitBranch, label: 'Rami' },
                      { id: 'stash', icon: Archive, label: 'Stash' },
                      { id: 'rebase', icon: GitPullRequestArrow, label: 'Rebase' },
                      { id: 'release', icon: Tag, label: 'Release' },
                      { id: 'review', icon: Sparkles, label: 'Revisione AI' },
                      { id: 'packages', icon: Package, label: 'Pacchetti' },
                      { id: 'env', icon: Variable, label: 'Environment' },
                      { id: 'ignore', icon: EyeOff, label: '.gitignore' },
                      { id: 'audit', icon: ShieldAlert, label: 'Vulnerabilità' },
                      { id: 'pulls', icon: GitPullRequest, label: 'Pull request' },
                      { id: 'issues', icon: CircleDot, label: 'Issue' },
                      { id: 'actions', icon: Workflow, label: 'Actions' },
                    ]}
                  />
                  <div className="min-h-0 flex-1 overflow-y-auto pb-10">
                    {tab === 'changes' ? (
                      status ? (
                        <ChangesTab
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
                      <HistoryTab
                        key={active.id}
                        repoId={active.id}
                        branches={branches}
                        onChanged={refresh}
                      />
                    ) : tab === 'branches' ? (
                      <BranchesTab key={active.id} repo={active} status={status} onChanged={refresh} />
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
                </>
              )}
            </>
          )}
        </section>
      </div>
      {initOpen && (
        <InitModal
          defaultDir={settings.git.cloneDir}
          onClose={() => setInitOpen(false)}
          onCreated={async (repo) => {
            await loadRepos()
            select(repo.id)
            await window.desktop.git.repos.open(repo.id)
          }}
        />
      )}
      {cloneOpen && (
        <CloneModal
          defaultDir={settings.git.cloneDir}
          onClose={() => setCloneOpen(false)}
          onCloned={async (repo) => {
            await loadRepos()
            select(repo.id)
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
              await window.desktop.git.repos.update({ ...detailsFor, description, tags: newTags })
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
    </div>
  )
}
