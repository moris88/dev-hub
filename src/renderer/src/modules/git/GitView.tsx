import { type GitInfo, type GitRepo, type GitStatus, repoForFolder } from '@shared/git'
import { type GitSection, isGitSection } from '@shared/git-sections'
import type { GithubRemote } from '@shared/github'
import { folderName, sameFolder } from '@shared/work-folder'
import { useAtomValue, useSetAtom } from 'jotai'
import {
  Ban,
  BookOpen,
  Bot,
  Code2,
  ExternalLink,
  FileCode2,
  FileDiff,
  FolderOpen,
  GitBranch,
  Link2,
  ListChecks,
  MoreHorizontal,
  Plus,
  RefreshCw,
  ShieldOff,
  SquareTerminal,
  Terminal,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { ActiveFolder } from '../../components/ActiveFolder'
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
import { pendingScriptsAtom, settingsAtom, viewAtom } from '../../store/atoms'
import { workFolderAtom } from '../../store/workFolder'
import { ActionsTab } from './ActionsTab'
import { AddOriginModal } from './AddOriginModal'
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
import { PatchApplyModal } from './PatchApplyModal'
import { PullRequestTab } from './PullRequestTab'
import { PushBlockModal } from './PushBlockModal'
import { ReadmeModal } from './ReadmeModal'
import { RebaseTab } from './RebaseTab'
import { ReleaseTab } from './ReleaseTab'
import { RepoSections } from './RepoSections'
import { ReviewTab } from './ReviewTab'
import { StashTab } from './StashTab'
import { SyncMenu, SyncStatus, useSync } from './SyncBar'

const LAST_REPO_KEY = 'devhub.git.repo'
const TAB_KEY = 'devhub.git.tab'

/** Sezioni che hanno bisogno di un remoto (GitHub, release pubblicata, CI): senza origin si disabilitano. */
const REMOTE_SECTIONS: GitSection[] = ['release', 'pulls', 'issues', 'actions']

/** Ultima cartella di lavoro gestita da Git (sopravvive allo smontaggio della vista). */
let lastSeenWorkFolder: string | null = null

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
  // La cartella di lavoro è la repo mostrata da Git all'arrivo di una scelta fatta altrove.
  const workFolder = useAtomValue(workFolderAtom)
  const setWorkFolder = useSetAtom(workFolderAtom)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [hooksOpen, setHooksOpen] = useState(false)
  const [pushBlockOpen, setPushBlockOpen] = useState(false)
  const [newOpen, setNewOpen] = useState(false)
  const [cloneUrl, setCloneUrl] = useState<string | null>(null)
  const [ghOpen, setGhOpen] = useState(false)
  const [initOpen, setInitOpen] = useState(false)
  const [readmeOpen, setReadmeOpen] = useState(false)
  const [patchOpen, setPatchOpen] = useState(false)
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
  // la cartella di lavoro è una repo git? (null = ancora da verificare o nessuna cartella)
  const [folderIsRepo, setFolderIsRepo] = useState<boolean | null>(null)
  // la repo attiva ha un remoto «origin»? (null = ancora da verificare)
  const [hasRemote, setHasRemote] = useState<boolean | null>(null)
  const [originOpen, setOriginOpen] = useState(false)
  const noGit = folderIsRepo === false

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

  // Cambiata la cartella di lavoro (barra laterale, IDE, Claude): apre la repo che la contiene, se è tra quelle salvate.
  // Il ricordo sta fuori dal componente: se la cartella è cambiata mentre Git non era montato, al ritorno si applica.
  useEffect(() => {
    if (!repos || lastSeenWorkFolder === workFolder) return
    lastSeenWorkFolder = workFolder
    const repo = repoForFolder(repos, workFolder)
    if (repo) select(repo.id)
    else toast('info', 'Questa cartella non è in una repo salvata: aggiungila con «Aggiungi repository».')
  }, [workFolder, repos, toast, select])

  /** Dopo clone o creazione la nuova repo diventa la cartella di lavoro, dopo conferma se ce n'è già una diversa. */
  const adoptWorkFolder = async (dir: string) => {
    if (sameFolder(workFolder, dir)) return
    const confirmed =
      !workFolder ||
      (await askConfirm({
        title: 'Sostituire la cartella di lavoro?',
        text: `Ora è «${folderName(workFolder)}». Con la nuova repo diventa «${folderName(dir)}»: IDE, Claude, Terminale e Planning lavoreranno lì.`,
        confirmLabel: 'Sostituisci',
        danger: true,
      }))
    if (confirmed) {
      setWorkFolder(dir)
      return
    }
    // annullato (Annulla o X): Git torna sulla repo della cartella di lavoro attuale
    const current = repoForFolder(await window.desktop.git.repos.list().catch(() => []), workFolder)
    if (current) select(current.id)
  }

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
      await window.desktop.git.repos.open(repo.id)
      // la repo aggiunta diventa la cartella di lavoro, dopo conferma se ce n'è già una diversa
      void adoptWorkFolder(repo.path)
    })

  const relink = (repo: GitRepo) =>
    run(async () => {
      if (await window.desktop.git.repos.relink(repo.id)) {
        await loadRepos()
        await refresh()
      }
    })

  // Ogni cambio di cartella di lavoro: se non è una repo git, le funzioni Git restano oscurate.
  const probeWork = useCallback(async () => {
    if (!workFolder) {
      setFolderIsRepo(null)
      return
    }
    try {
      setFolderIsRepo((await window.desktop.git.repos.folderProbe(workFolder)).isRepo)
    } catch {
      setFolderIsRepo(null)
    }
  }, [workFolder])
  useEffect(() => {
    void probeWork()
  }, [probeWork])

  // La repo attiva ha un remoto? Se no, la vista propone «Collega remoto».
  useEffect(() => {
    setHasRemote(null)
    if (!activeId) return
    let live = true
    window.desktop.git.repos
      .hasOrigin(activeId)
      .then((v) => live && setHasRemote(v))
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [activeId])

  /** Inizializza la cartella di lavoro con `git init`, poi chiede se collegare un remoto. */
  const initHere = async () => {
    if (!workFolder) return
    try {
      const repo = await window.desktop.git.repos.folderInit(workFolder)
      // lista e selezione insieme: se la selezione arriva prima della lista, l'effetto di ripiego sceglie la repo precedente
      setRepos(await window.desktop.git.repos.list())
      select(repo.id)
      await probeWork()
      toast('success', `Git inizializzato in «${folderName(repo.path)}».`)
    } catch (e) {
      toast('error', cleanError(e))
      return
    }
    const wantsRemote = await askConfirm({
      title: 'Collegare una repo remota?',
      text: 'Vuoi collegare questa repo a un remoto («origin», per esempio su GitHub)? Puoi farlo anche più tardi con «Collega remoto».',
      confirmLabel: 'Collega remoto',
    })
    if (wantsRemote) setOriginOpen(true)
  }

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
      <div className="mt-4">
        <ActiveFolder folder={workFolder} />
      </div>
      {noGit && (
        <div
          role="status"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 border border-slate-800 p-4"
        >
          <p className="text-slate-300 text-sm">
            La cartella di lavoro non è una repo git. Inizializzala qui per usare le funzioni Git.
          </p>
          <button type="button" className={btnPrimary} onClick={() => void initHere()}>
            <GitBranch size={15} /> Inizializza qui git
          </button>
        </div>
      )}
      <div
        inert={noGit}
        aria-disabled={noGit || undefined}
        className={`flex min-h-0 flex-1 flex-col ${noGit ? 'pointer-events-none opacity-40' : ''}`}
      >
        {noGit ? null : !active ? (
          <div className="mt-4">
            <Empty>
              Nessuna repo: aggiungine una con «Aggiungi repository» o «Nuova repo». Diventa la cartella di
              lavoro.
            </Empty>
          </div>
        ) : (
          <section aria-label="Repo attiva" className="mt-4 flex min-h-0 min-w-0 flex-1 flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-start gap-2">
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
              </div>
              <div className="flex items-center gap-1">
                {active && hasRemote === false && (
                  <button type="button" className={btnSecondary} onClick={() => setOriginOpen(true)}>
                    <Link2 size={14} /> Collega remoto
                  </button>
                )}
                {!error && <SyncMenu sync={sync} noRemote={hasRemote === false} />}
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
                            setWorkFolder(active.path)
                            setView('ide')
                          },
                        },
                        {
                          label: 'Claude Code',
                          icon: Bot,
                          hint: 'Avvia Claude Code nella repo',
                          onSelect: () => {
                            setWorkFolder(active.path)
                            setView('claude')
                          },
                        },
                        {
                          label: 'Terminale in Dev Hub',
                          icon: SquareTerminal,
                          hint: 'Apri una shell nella repo',
                          onSelect: () => {
                            setWorkFolder(active.path)
                            setView('terminal')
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
                          label: 'Applica patch…',
                          icon: FileDiff,
                          hint: 'Applica un file di patch (.patch o .diff) alla repo',
                          onSelect: () => setPatchOpen(true),
                        },
                        {
                          label: 'Planning',
                          icon: ListChecks,
                          hint: 'Pianifica un lavoro su questa repo',
                          onSelect: () => {
                            setWorkFolder(active.path)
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
                <RepoSections
                  value={tab}
                  onChange={chooseTab}
                  changes={changes}
                  offline={hasRemote === false ? REMOTE_SECTIONS : []}
                />
                <div className="min-h-0 min-w-0 overflow-y-auto pb-10">
                  {hasRemote === false && REMOTE_SECTIONS.includes(tab) ? (
                    <Empty>
                      Questa sezione richiede un remoto: collega un «origin» con «Collega remoto».
                    </Empty>
                  ) : tab === 'changes' ? (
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
      </div>
      {originOpen && activeId && (
        <AddOriginModal
          repoId={activeId}
          onClose={() => setOriginOpen(false)}
          onDone={() => setHasRemote(true)}
        />
      )}
      {initOpen && (
        <InitModal
          defaultDir={settings.git.cloneDir}
          onClose={() => setInitOpen(false)}
          onCreated={async (repo) => {
            await loadRepos()
            select(repo.id)
            await window.desktop.git.repos.open(repo.id)
            // la domanda compare dopo la chiusura della finestra di clone o creazione
            void adoptWorkFolder(repo.path)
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
            await window.desktop.git.repos.open(repo.id)
            // la domanda compare dopo la chiusura della finestra di clone o creazione
            void adoptWorkFolder(repo.path)
          }}
        />
      )}
      {patchOpen && active && (
        <PatchApplyModal
          repoId={active.id}
          onClose={() => setPatchOpen(false)}
          onApplied={() => void refresh()}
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
