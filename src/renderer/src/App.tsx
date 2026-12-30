import { newId, nowIso } from '@shared/factories'
import type { AppState } from '@shared/ipc'
import { DEFAULT_SHORTCUTS, shortcutLabel } from '@shared/shortcuts'
import {
  isToolNavId,
  SIDEBAR_FIXED_BOTTOM,
  SIDEBAR_FIXED_TOP,
  sidebarOrder,
  toolIdOf,
  toolNavId,
} from '@shared/sidebar'
import { formatClock, isRunning } from '@shared/time'
import { isToolSection } from '@shared/tools-sections'
import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import { Bot, PanelLeftClose, PanelLeftOpen, Search, Settings, Square, Timer } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import appIcon from './assets/icon.png'
import { GlobalSearch } from './components/GlobalSearch'
import { InAppLinks } from './components/InAppLinks'
import { Mascot } from './components/Mascot'
import { MascotBubble } from './components/MascotBubble'
import { QuickMenu } from './components/QuickMenu'
import { RunningAlarms } from './components/RunningAlarms'
import { RunningMocks } from './components/RunningMocks'
import { RunningTerminals } from './components/RunningTerminals'
import { SeasonMark } from './components/SeasonMark'
import { SidebarMusicControls } from './components/SidebarMusicControls'
import { StartupScreen } from './components/StartupScreen'
import { btnPrimary, btnSecondary, DialogHost, navItem, Toaster } from './components/ui'
import { useActiveAlarmCount } from './components/useActiveAlarmCount'
import { useEmailUnseenCount } from './components/useEmailUnseenCount'
import { useGitChangeCount } from './components/useGitChangeCount'
import { useNextEvent } from './components/useNextEvent'
import { useNotesDueToday } from './components/useNotesDueToday'
import { useTerminalTabCount } from './components/useTerminalTabCount'
import { WorkFolderButton } from './components/WorkFolderButton'
import { type NavItem, useNavItems } from './lib/nav'
import { useIntroDone } from './lib/startup'
import { useCloseChoice } from './lib/useCloseChoice'
import { useMascotActivity } from './lib/useMascotActivity'
import { useMascotMusic } from './lib/useMascotMusic'
import { useMascotTalk } from './lib/useMascotTalk'
import { useMusicCommands } from './lib/useMusicCommands'
import { useMusicPublish } from './lib/useMusicPublish'
import { useNow } from './lib/useNow'
import { useRecordingCommands } from './lib/useRecordingCommands'
import { useSeason } from './lib/useSeason'
import { useTerminalsPublish } from './lib/useTerminalsPublish'
import { AlarmsView } from './modules/alarms/AlarmsView'
import { BackupView } from './modules/backup/BackupView'
import { BoardView } from './modules/board/BoardView'
import { BrowserView } from './modules/browser/BrowserView'
import { ChatView } from './modules/chat/ChatView'
import { ClaudeView } from './modules/claude/ClaudeView'
import { Dashboard } from './modules/dashboard/Dashboard'
import { DiagramsView } from './modules/diagrams/DiagramsView'
import { DocsSection } from './modules/docs/DocsSection'
import { EmailHub } from './modules/email/EmailHub'
import { EstimatorView } from './modules/estimator/EstimatorView'
import { GitView } from './modules/git/GitView'
import { HelpView } from './modules/help/HelpView'
import { IdeView } from './modules/ide/IdeView'
import { MailAutoRefresh } from './modules/mail/MailAutoRefresh'
import { MeetingsView } from './modules/meetings/MeetingsView'
import { NotesView } from './modules/notes/NotesView'
import { PlannerView } from './modules/planner/PlannerView'
import { PlanningView } from './modules/planning/PlanningView'
import { SettingsView } from './modules/settings/SettingsView'
import { TerminalView } from './modules/terminal/TerminalView'
import { ToolsView } from './modules/tools/ToolsView'
import { useTrashCount } from './modules/trash/TrashView'
import { WorkView } from './modules/work/WorkView'
import {
  emailTabAtom,
  focusAttachmentAtom,
  focusDocAtom,
  focusEmailAtom,
  focusPromptAtom,
  focusRequestAtom,
  focusSnippetAtom,
  focusTaskAtom,
  loadedAtom,
  pendingAskAtom,
  pendingScriptsAtom,
  pendingToolAtom,
  quickTasksAtom,
  searchOpenAtom,
  settingsAtom,
  settingsCategoryAtom,
  tasksAtom,
  toastsAtom,
  type View,
  viewAtom,
} from './store/atoms'
import { BrowserSync, browserSiteAtom, browserTabsAtom } from './store/browser'
import { DataSync } from './store/DataSync'
import { DiagramsSync } from './store/diagrams'
import { mascotActivityAtom } from './store/mascot'
import { sidebarPrefsAtom } from './store/sidebar'
import { activeToolAtom } from './store/toolsNav'
import { useWork } from './store/work'

/** Voci fissate in fondo alla sidebar, sopra il timer: restano sempre a portata anche con molte sezioni. */
const NAV_BOTTOM: { id: View; label: string; icon: typeof Settings }[] = [
  { id: 'chat', label: 'Chat AI', icon: Bot },
]

export function App() {
  const [state, setState] = useState<AppState | null>(null)
  const [error, setError] = useState('')
  const introDone = useIntroDone()

  const refresh = useCallback(
    () =>
      window.desktop.app
        .getState()
        .then(setState)
        .catch((e) => setError(String(e))),
    [],
  )
  useEffect(() => {
    void refresh()
    return window.desktop.onDataDirChanged(() => void refresh())
  }, [refresh])

  const choose = async (dir: string | null) => {
    try {
      const target = dir ?? (await window.desktop.app.pickDirectory())
      if (target) setState(await window.desktop.app.setDataDir(target))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  if (!state) return <StartupScreen busy={introDone} error={error || undefined} />

  if (!state.dataDir || !state.dataDirOk) {
    return (
      <div className="drag-region flex h-full items-center justify-center p-6">
        <div className="no-drag max-w-lg space-y-4">
          <h1 className="font-semibold text-2xl text-white">Dove vuoi salvare i dati?</h1>
          <p className="text-slate-400 text-sm">
            {state.dataDir && !state.dataDirOk
              ? `La cartella ${state.dataDir} non è più disponibile. Sceglierne un'altra (o ricollegare quella vecchia).`
              : 'Dev Hub salva progetti, task, note e calendario come file JSON in una cartella a tua scelta.'}
          </p>
          {error && (
            <p role="alert" className="text-red-300 text-sm">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnPrimary} onClick={() => void choose(state.suggestedDir)}>
              Usa {state.suggestedDir}
            </button>
            <button type="button" className={btnSecondary} onClick={() => void choose(null)}>
              Scegli un'altra cartella…
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <DataSync>
      <MailAutoRefresh />
      <DiagramsSync />
      <BrowserSync />
      <InAppLinks />
      <Shell dataDir={state.dataDir} version={state.version} buildDate={state.buildDate} />
    </DataSync>
  )
}

function Shell({ dataDir, version, buildDate }: { dataDir: string; version: string; buildDate: string }) {
  useMusicCommands()
  useMusicPublish()
  useTerminalsPublish()
  useCloseChoice()
  const loaded = useAtomValue(loadedAtom)
  const [view, setView] = useAtom(viewAtom)
  const openMeetings = useCallback(() => setView('meetings'), [setView])
  useRecordingCommands(openMeetings)
  const sidebarPrefs = useAtomValue(sidebarPrefsAtom)
  const nav = useNavItems()
  const [browserSite, setBrowserSite] = useAtom(browserSiteAtom)
  const activeTool = useAtomValue(activeToolAtom)
  // Uno strumento spostato in sidebar ha la sua voce: Strumenti non è selezionato quando è aperto lui.
  const toolInSidebarOpen =
    view === 'tools' && (sidebarPrefs.toolsInSidebar ?? []).includes(toolNavId(activeTool))
  const isCurrent = (n: { id: string; view: View; siteId: string | null }) => {
    if (isToolNavId(n.id)) return view === 'tools' && n.id === toolNavId(activeTool)
    if (n.id === 'tools') return view === 'tools' && !toolInSidebarOpen
    return view === n.view && (n.view !== 'browser' || browserSite === n.siteId)
  }
  const setSettingsCategory = useSetAtom(settingsCategoryAtom)
  const setPendingTool = useSetAtom(pendingToolAtom)
  const setPendingScripts = useSetAtom(pendingScriptsAtom)
  // Allegati e Cestino stanno dentro Impostazioni: chi li apre (cattura, menu dell'icona) finisce lì.
  useEffect(() => {
    if (view !== 'attachments' && view !== 'trash') return
    setSettingsCategory(view)
    setView('settings')
  }, [view, setView, setSettingsCategory])
  // Snippets, Prompt, API e SQL stanno dentro Strumenti: chi le apre finisce lì, sulla sottosezione.
  useEffect(() => {
    if (!isToolSection(view)) return
    setPendingTool(view)
    setView('tools')
  }, [view, setView, setPendingTool])
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('devhub.sidebar.collapsed') === '1'
    } catch {
      return false
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem('devhub.sidebar.collapsed', collapsed ? '1' : '0')
    } catch {
      // senza localStorage la barra resta com'è in questa sessione
    }
  }, [collapsed])
  const toggleCollapsed = useCallback(() => setCollapsed((c) => !c), [])
  const season = useSeason()
  const appSettings = useAtomValue(settingsAtom)
  const mascot = appSettings.mascot
  const searchKey = shortcutLabel(appSettings.shortcuts?.search ?? DEFAULT_SHORTCUTS.search)
  const mascotPose = useAtomValue(mascotActivityAtom)
  useMascotTalk(mascot.talk)
  useMascotMusic(mascot.talk)
  useMascotActivity(mascot.motion)
  const [toasts, setToasts] = useAtom(toastsAtom)
  const setSearchOpen = useSetAtom(searchOpenAtom)
  const trashCount = useTrashCount()
  const gitChanges = useGitChangeCount()
  const terminalTabs = useTerminalTabCount()
  const emailUnseen = useEmailUnseenCount()
  const alarmCount = useActiveAlarmCount()
  const notesDue = useNotesDueToday()
  // Solo le schede libere: quelle dei siti fissati non compaiono nella barra schede della sezione Browser.
  const openTabs = useAtomValue(browserTabsAtom).filter((tab) => tab.siteId === null).length
  const nextEvent = useNextEvent()
  const [convertNoteId, setConvertNoteId] = useState<string | null>(null)
  const setFocusSnippet = useSetAtom(focusSnippetAtom)
  const setFocusPrompt = useSetAtom(focusPromptAtom)
  const setFocusRequest = useSetAtom(focusRequestAtom)
  const setFocusEmail = useSetAtom(focusEmailAtom)
  const setQuickTasks = useSetAtom(quickTasksAtom)
  const setEmailTab = useSetAtom(emailTabAtom)
  const setFocusDoc = useSetAtom(focusDocAtom)
  const setFocusAttachment = useSetAtom(focusAttachmentAtom)
  const setPendingAsk = useSetAtom(pendingAskAtom)
  const dismiss = useCallback((id: string) => setToasts((all) => all.filter((t) => t.id !== id)), [setToasts])

  // Dalla cattura rapida: apre la sezione sul nuovo elemento, o l'assistente con la domanda.
  useEffect(
    () =>
      window.desktop.onQuickOpen((t) => {
        if (t.id) {
          if (t.view === 'code') setFocusSnippet(t.id)
          else if (t.view === 'prompts') setFocusPrompt(t.id)
          else if (t.view === 'api') setFocusRequest(t.id)
          else if (t.view === 'email') {
            // Una bozza nuova (cattura rapida, menu) va nella scheda Bozze AI, non in Posta.
            setEmailTab('bozze')
            setFocusEmail(t.id)
          } else if (t.view === 'docs') setFocusDoc(t.id)
          else if (t.view === 'attachments') setFocusAttachment(t.id)
        }
        if (t.view === 'chat' && t.text) setPendingAsk(t.text)
        // Dal menu «Impostazioni» della barra: si apre la sottosezione scelta.
        if (t.settingsCategory) setSettingsCategory(t.settingsCategory)
        // Dal menu del robottino: il terminale torna nella sua sottosezione o nella sua repo.
        if (t.tool) setPendingTool(t.tool)
        if (t.repoId) setPendingScripts(t.repoId)
        if (t.quickTask) {
          const quick = t.quickTask
          const now = nowIso()
          setQuickTasks((all) => [
            {
              id: newId(),
              title: quick.title,
              description: quick.description,
              createdAt: now,
              updatedAt: now,
            },
            ...all,
          ])
        }
        setView(t.view)
      }),
    [
      setView,
      setSettingsCategory,
      setPendingTool,
      setPendingScripts,
      setFocusSnippet,
      setFocusPrompt,
      setFocusRequest,
      setFocusEmail,
      setEmailTab,
      setFocusDoc,
      setFocusAttachment,
      setPendingAsk,
      setQuickTasks,
    ],
  )

  // Dal post-it sul desktop: apri la conversione in task.
  useEffect(
    () =>
      window.desktop.onConvertNote((id) => {
        setView('notes')
        setConvertNoteId(id)
      }),
    [setView],
  )

  /** Contatore di una voce: accanto al testo a barra aperta, sull'icona a barra chiusa (come in Impostazioni). */
  const counterBadge = (value: number | string, title: string) => (
    <span
      key={value}
      className={`badge-pop bg-slate-700 text-slate-300 ${collapsed ? 'absolute -top-0.5 -right-0.5 px-1 text-[10px]' : 'ml-auto shrink-0 whitespace-nowrap px-1.5 text-xs'}`}
      title={title}
    >
      {value}
    </span>
  )
  /** Titolo del contatore schede: singolare o plurale. */
  const openTabsLabel = openTabs === 1 ? 'scheda aperta' : 'schede aperte'
  /** Minuti al prossimo evento di oggi, come nella barra in alto: «ora» se è adesso. */
  const nextEventLabel = nextEvent ? (nextEvent.minutes === 0 ? 'ora' : `${nextEvent.minutes} m`) : ''

  /** Una voce della sidebar: stesso aspetto in ogni gruppo (fissi in alto, spostabili, fissi in fondo). */
  const renderNavItem = (n: NavItem, i: number) => (
    <li key={n.id}>
      <button
        type="button"
        title={n.label}
        aria-label={collapsed ? n.label : undefined}
        aria-current={isCurrent(n) ? 'page' : undefined}
        onClick={() => {
          if (n.view === 'browser') setBrowserSite(n.siteId)
          if (isToolNavId(n.id)) setPendingTool(toolIdOf(n.id))
          setView(n.view)
        }}
        className={`${navItem(isCurrent(n))} relative ${collapsed ? 'justify-center border-r-2 border-r-transparent px-0' : ''}`}
      >
        <n.icon
          size={collapsed ? 24 : 16}
          className={`shrink-0 ${season?.id === 'natale' ? 'season-lights' : ''}`}
          style={season?.id === 'natale' ? { animationDelay: `${(i * 0.35).toFixed(2)}s` } : undefined}
        />
        {!collapsed && <span className="truncate">{n.label}</span>}
        {n.id === 'git' && gitChanges > 0 && counterBadge(gitChanges, `${gitChanges} file modificati`)}
        {collapsed && n.id === 'git' && gitChanges > 0 && (
          <span className="sr-only">{gitChanges} file modificati</span>
        )}
        {n.id === 'terminal' &&
          terminalTabs > 0 &&
          counterBadge(terminalTabs, `${terminalTabs} terminali aperti`)}
        {collapsed && n.id === 'terminal' && terminalTabs > 0 && (
          <span className="sr-only">{terminalTabs} terminali aperti</span>
        )}
        {n.id === 'email' && emailUnseen > 0 && counterBadge(emailUnseen, `${emailUnseen} email non lette`)}
        {collapsed && n.id === 'email' && emailUnseen > 0 && (
          <span className="sr-only">{emailUnseen} email non lette</span>
        )}
        {n.id === 'notes' && notesDue > 0 && counterBadge(notesDue, `${notesDue} note in scadenza oggi`)}
        {collapsed && n.id === 'notes' && notesDue > 0 && (
          <span className="sr-only">{notesDue} note in scadenza oggi</span>
        )}
        {n.id === 'alarms' && alarmCount > 0 && counterBadge(alarmCount, `${alarmCount} sveglie accese`)}
        {collapsed && n.id === 'alarms' && alarmCount > 0 && (
          <span className="sr-only">{alarmCount} sveglie accese</span>
        )}
        {n.id === 'browser' && openTabs > 0 && counterBadge(openTabs, `${openTabs} ${openTabsLabel}`)}
        {n.id === 'planner' &&
          nextEvent &&
          counterBadge(nextEventLabel, `Prossimo evento tra ${nextEventLabel}: ${nextEvent.title}`)}
        {collapsed && n.id === 'planner' && nextEvent && (
          <span className="sr-only">
            Prossimo evento tra {nextEventLabel}: {nextEvent.title}
          </span>
        )}
        {collapsed && n.id === 'browser' && openTabs > 0 && (
          <span className="sr-only">
            {openTabs} {openTabsLabel}
          </span>
        )}
      </button>
    </li>
  )
  // Impostazioni non è in elenco: sta come icona accanto ad Assistente AI (vedi sotto).
  const ordered = sidebarOrder(sidebarPrefs, nav.ids)
    .map((id) => nav.byId[id])
    .filter((n): n is NavItem => n !== undefined && n.id !== 'settings')
  const topItems = ordered.filter((n) => SIDEBAR_FIXED_TOP.includes(n.id))
  const bottomItems = ordered.filter((n) => SIDEBAR_FIXED_BOTTOM.includes(n.id))
  const movableItems = ordered.filter(
    (n) => !SIDEBAR_FIXED_TOP.includes(n.id) && !SIDEBAR_FIXED_BOTTOM.includes(n.id),
  )

  return (
    <div className="flex h-full">
      <nav
        aria-label="Sezioni"
        className={`flex shrink-0 flex-col border-slate-800 border-r bg-slate-950 transition-[width] duration-200 ${collapsed ? 'w-16' : 'w-52'}`}
      >
        <div className="drag-region h-8 shrink-0" />
        <div
          className={`flex items-center gap-2 pb-2 font-semibold text-slate-100 ${collapsed ? 'justify-center px-2' : 'justify-between px-4'}`}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <img src={appIcon} alt="" width={28} height={28} className="shrink-0" />
            {!collapsed && <span className="truncate">Dev Hub</span>}
            {!collapsed && <SeasonMark />}
          </div>
          {!collapsed && (
            <button
              type="button"
              onClick={toggleCollapsed}
              title="Comprimi la barra laterale"
              aria-label="Comprimi la barra laterale"
              className="shrink-0 p-1 text-slate-500 hover:text-slate-200"
            >
              <PanelLeftClose size={16} />
            </button>
          )}
        </div>
        {collapsed && (
          <button
            type="button"
            onClick={toggleCollapsed}
            title="Espandi la barra laterale"
            aria-label="Espandi la barra laterale"
            className="mx-auto mb-2 p-1 text-slate-500 hover:text-slate-200"
          >
            <PanelLeftOpen size={20} />
          </button>
        )}
        <WorkFolderButton collapsed={collapsed} />
        <div className="relative mx-2 mb-3 flex gap-1.5">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            title={`Cerca (${searchKey})`}
            aria-label="Cerca"
            className={`flex min-w-0 items-center gap-2 whitespace-nowrap border border-slate-800 text-left text-slate-500 text-sm hover:border-slate-600 hover:text-slate-300 ${collapsed ? 'w-full justify-center px-0 py-1.5' : 'flex-1 px-2.5 py-1.5'}`}
          >
            <Search size={14} className="shrink-0" />
            {!collapsed && (
              <>
                <span className="truncate">Cerca…</span>
                <kbd className="ml-auto text-[10px] text-slate-600">{searchKey}</kbd>
              </>
            )}
          </button>
          {!collapsed && <QuickMenu />}
        </div>
        <SidebarMusicControls collapsed={collapsed} />
        {topItems.length > 0 && (
          <ul
            aria-label="Sezioni fisse in alto"
            className="mb-1 shrink-0 space-y-0.5 border-slate-800 border-b pb-1 px-2.5"
          >
            {topItems.map((n, i) => renderNavItem(n, i))}
          </ul>
        )}
        <ul className="list-stagger min-h-0 flex-1 space-y-0.5 overflow-y-auto scrollbar-gutter-both">
          {movableItems.map((n, i) => renderNavItem(n, i))}
        </ul>
        {bottomItems.length > 0 && (
          <ul
            aria-label="Sezioni fisse in fondo"
            className="shrink-0 space-y-0.5 border-slate-800 border-t py-1 px-2.5"
          >
            {bottomItems.map((n, i) => renderNavItem(n, i))}
          </ul>
        )}
        <div
          className={`mt-1 shrink-0 border-slate-800 border-t px-2 pt-2 ${collapsed ? 'space-y-0.5' : 'flex items-center gap-1'}`}
        >
          {NAV_BOTTOM.map((n) => (
            <button
              key={n.id}
              type="button"
              title={n.label}
              aria-label={collapsed ? n.label : undefined}
              aria-current={view === n.id ? 'page' : undefined}
              onClick={() => setView(n.id)}
              className={`${navItem(view === n.id)} ${collapsed ? 'justify-center border-r-2 border-r-transparent px-0' : 'flex-1'}`}
            >
              {n.id === 'chat' ? (
                <Mascot
                  size={collapsed ? 24 : 16}
                  animated={mascot.motion}
                  activity={mascotPose}
                  anchor="sidebar"
                />
              ) : (
                <n.icon size={collapsed ? 24 : 16} className="shrink-0" />
              )}
              {!collapsed && <span className="truncate">{n.label}</span>}
            </button>
          ))}
          <button
            type="button"
            title="Impostazioni"
            aria-label="Impostazioni"
            aria-current={view === 'settings' ? 'page' : undefined}
            onClick={() => setView('settings')}
            className={`relative ${view === 'settings' ? 'flex items-center gap-2.5 text-left text-sm nav-active border-emerald-400 bg-slate-800 text-white' : 'flex items-center gap-2.5 text-left text-sm border-transparent text-white hover:bg-slate-900'} px-3 py-2 ${collapsed ? 'w-full justify-center border-l-2 border-r-2 border-r-transparent px-0' : 'justify-end'}`}
          >
            <Settings size={collapsed ? 24 : 18} />
            {trashCount > 0 && (
              <span
                key={trashCount}
                className="badge-pop absolute -top-0.5 -right-0.5 bg-slate-700 px-1 text-[10px] text-slate-300"
              >
                {trashCount}
              </span>
            )}
          </button>
        </div>
        <RunningTerminals compact={collapsed} />
        <RunningMocks compact={collapsed} />
        <RunningAlarms compact={collapsed} />
        <TimerWidget compact={collapsed} />
      </nav>
      <main className="flex min-w-0 flex-1 flex-col">
        <div className="drag-region h-8 shrink-0" />
        <div key={view} className="view-enter min-h-0 flex-1">
          {!loaded ? (
            <div className="p-6 text-slate-400">Caricamento dati…</div>
          ) : view === 'dashboard' ? (
            <Dashboard />
          ) : view === 'board' ? (
            <BoardView />
          ) : view === 'estimates' ? (
            <EstimatorView />
          ) : view === 'work' ? (
            <WorkView />
          ) : view === 'planner' ? (
            <PlannerView />
          ) : view === 'alarms' ? (
            <AlarmsView />
          ) : view === 'meetings' ? (
            <MeetingsView />
          ) : view === 'diagrams' ? (
            <DiagramsView />
          ) : view === 'notes' ? (
            <NotesView convertNoteId={convertNoteId} onConvertHandled={() => setConvertNoteId(null)} />
          ) : view === 'chat' ? (
            <ChatView />
          ) : view === 'tools' ? (
            <ToolsView />
          ) : view === 'email' ? (
            <EmailHub />
          ) : view === 'docs' ? (
            <DocsSection />
          ) : view === 'git' ? (
            <GitView />
          ) : view === 'planning' ? (
            <PlanningView />
          ) : view === 'claude' ? (
            <ClaudeView />
          ) : view === 'ide' ? (
            <IdeView />
          ) : view === 'terminal' ? (
            <TerminalView />
          ) : view === 'browser' ? (
            <BrowserView />
          ) : view === 'backup' ? (
            <BackupView />
          ) : view === 'help' ? (
            <HelpView />
          ) : (
            <SettingsView dataDir={dataDir} version={version} buildDate={buildDate} />
          )}
        </div>
      </main>
      <GlobalSearch />
      <Toaster toasts={toasts} dismiss={dismiss} />
      <DialogHost />
      <MascotBubble />
    </div>
  )
}

/** Cronometro in corso: titolo del task, tempo trascorso e stop. */
function TimerWidget({ compact = false }: { compact?: boolean }) {
  const tasks = useAtomValue(tasksAtom)
  const work = useWork()
  const setView = useSetAtom(viewAtom)
  const setFocus = useSetAtom(focusTaskAtom)
  const running = tasks.find((t) => !t.deletedAt && isRunning(t))
  const now = useNow(1000, Boolean(running))
  if (!running) return null
  if (compact)
    return (
      <div className="flex shrink-0 flex-col items-center border-slate-800 border-t py-2">
        <button
          type="button"
          aria-label={`Cronometro su ${running.title}`}
          title={`${running.title} — ${formatClock(now.getTime() - Math.min(...running.timeEntries.filter((e) => !e.end).map((e) => new Date(e.start).getTime())))}`}
          className="relative p-2 text-emerald-300 hover:bg-slate-800 hover:text-white"
          onClick={() => {
            setFocus(running.id)
            setView('work')
          }}
        >
          <Timer size={24} />
        </button>
      </div>
    )
  const start = Math.min(...running.timeEntries.filter((e) => !e.end).map((e) => new Date(e.start).getTime()))
  return (
    <div role="status" className="m-2 border border-emerald-500/40 bg-emerald-950/30 p-3 text-sm">
      <button
        type="button"
        className="block w-full truncate text-left text-slate-200 hover:text-white"
        title={running.title}
        onClick={() => {
          setFocus(running.id)
          setView('work')
        }}
      >
        {running.title}
      </button>
      <div className="mt-1 flex items-center justify-between">
        <span className="font-mono text-emerald-300 tabular-nums">{formatClock(now.getTime() - start)}</span>
        <button
          type="button"
          className="inline-flex items-center gap-1 text-slate-300 text-xs hover:text-white"
          onClick={() => work.stopTimer()}
        >
          <Square size={12} /> Ferma
        </button>
      </div>
    </div>
  )
}
