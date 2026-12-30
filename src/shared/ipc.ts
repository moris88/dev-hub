import type { AiEngine } from './ai-engine'
import type { UsageData } from './ai-usage'
import type { Alarm } from './alarms'
import type { ApiResponse } from './api'
import type { MockServerState } from './api-mock'
import type {
  ArchiveProgress,
  CompressRequest,
  CompressResult,
  ExtractRequest,
  ExtractResult,
  FolderEntry,
} from './archive'
import type { BarModuleId, BarSettings } from './bar'
import type { TodayEvent } from './bar-events'
import type { BarCaptureKind, BarMusicSnapshot, BarNotice, BarSection, NotifyRoute } from './bar-popovers'
import type { BarSectionView } from './bar-sections'
import type { BarTerminal } from './bar-terminals'
import type { BrowserBounds, BrowserSite, BrowserTabState, TabAction } from './browser'
import type { BrowserAiRequest, BrowserAiResult, BrowserPagePreview } from './browser-ai'
import type { HistoryEntry } from './browser-history'
import type { MediaPermission } from './browser-permissions'
import type { CaptureMode, CaptureRect, CaptureScreen } from './capture'
import type { ChatPicks, ChatSources, ChatState, ChatSummary } from './chat'
import type { ClaudeCodeState } from './claude-code'
import type {
  ClaudeMemoryFile,
  ClaudeProjectInfo,
  ClaudeSessionInfo,
  ClaudeSessionView,
} from './claude-history'
import type { McpAiResult } from './claude-mcp'
import type { PermissionsAiResult } from './claude-permissions-ai'
import type { ClientAnalysisRecord } from './client-analysis'
import type { ClipHistory } from './clipboard-history'
import type { ContactBulkInput, ContactImportResult, ContactSaveInput } from './contacts'
import type { Diagram } from './diagram'
import type { DiagramAiInput, DiagramDraft } from './diagram-ai'
import type { DocAiRequest, DocAiResult } from './doc-ai'
import type { ComposeAction, DockerAction, DockerKind, DockerState } from './docker'
import type { GenerateInput, ReviewInput, ReviseInput, SubjectInput, TitleInput } from './email/prompts'
import type {
  CloneRequest,
  CommitDetail,
  CommitInput,
  CommitOutcome,
  FileDiff,
  FileDiffRequest,
  GitHooks,
  GitInfo,
  GitLogPage,
  GitOutputEvent,
  GitRepo,
  GitStatus,
  HookRun,
  HookStage,
  InitRequest,
  InitResult,
  LogQuery,
  RepoReadme,
} from './git'
import type {
  ActionsJob,
  ActionsRun,
  ActionsWorkflow,
  DispatchRequest,
  JobLog,
  RunControl,
  RunsQuery,
} from './git-actions'
import type {
  Diagnosis,
  ExplainInput,
  ExplainPreview,
  JobDiagnosisRecord,
  WorkflowAiInput,
  WorkflowDraft,
} from './git-actions-ai'
import type { AuditReport } from './git-audit'
import type {
  BranchCreateInput,
  BranchInfo,
  MergeInput,
  MergeOutcome,
  MergePreview,
  PullInput,
  PushInput,
  StashEntry,
  StashOutcome,
  StashPushInput,
  SwitchInput,
  SwitchOutcome,
  SyncOutcome,
} from './git-branch'
import type {
  ClaudeContextPreview,
  ClaudeFileData,
  ClaudeFileInfo,
  ClaudeGenerated,
  ClaudeKind,
  ClaudeSaveResult,
  HookScript,
} from './git-claude'
import type { CommitAiPreview, CommitSuggestion } from './git-commit-prompt'
import type { EnvFileInfo } from './git-env'
import type { IgnoreCheck, IgnoreInfo } from './git-ignore'
import type { LocalMergeInput, LocalMergeOutcome, LocalMergePreview } from './git-local-merge'
import type { OutdatedPackage, PackagesOutdated } from './git-outdated'
import type { PackageAction, PackageScript, PackagesInfo, PackagesRunResult } from './git-packages'
import type { PatchFile, PatchPreview } from './git-patch'
import type {
  ParsedRebasePlan,
  RebaseAiPreview,
  RebaseList,
  RebaseOntoInput,
  RebaseOntoPreview,
  RebaseOutcome,
  RebaseRange,
  RebaseStartInput,
  RebaseState,
} from './git-rebase'
import type {
  AiVersion,
  ChangelogPreview,
  ReleaseAiPreview,
  ReleaseContext,
  ReleaseNotes,
  ReleaseStepInput,
  ReleaseStepResult,
  TagCreateInput,
  TagCreateResult,
  TagInfo,
} from './git-release'
import type { ReviewOptions, ReviewPreview, ReviewResult, ReviewScope } from './git-review'
import type { UpdateAssessment } from './git-update-ai'
import type {
  GithubComment,
  GithubIssue,
  GithubMeta,
  GithubPage,
  GithubPull,
  GithubRelease,
  GithubRemote,
  GithubRepoInfo,
  GithubTokenStatus,
  IssueCreateInput,
  IssueDraft,
  IssueFilter,
  PrDraft,
  PrPreview,
  PullCreateInput,
  PullCreateResult,
  ReleaseInput,
  ReleaseUpdateInput,
} from './github'
import type { GithubCreatedRepo, GithubRepoCreateInput } from './github-create'
import type { GcalCalendarInput, GcalState, GcalSyncResult } from './google-calendar'
import type { IdeEntry } from './ide'
import type { IdeAiRequest, IdeEdit } from './ide-ai'
import type { IdeReview } from './ide-review'
import type { FileMatches, SearchOptions } from './ide-search'
import type { LlamaDownloadSource, LlamaProgress, LlamaStatus } from './llama-server'
import type {
  MailAccountInput,
  MailReplyContext,
  MailReplyDraft,
  MailReplyInput,
  MailSendInput,
  MailTestResult,
  ReportKind,
} from './mail'
import type { MascotBubble } from './mascot'
import type { RecordingCommand, RecordingSnapshot } from './meeting-recording'
import type { ClientAlias, MeetingActionStatus, MeetingRef, ProjectMeetings } from './meetings'
import type { ClaudeModel } from './models'
import type { MusicCommand, MusicLibrary } from './music'
import type { NodeInstallOutput, NodeInstallResult } from './node-packages'
import type {
  NodeManagerId,
  NodeTool,
  NodeToolStatus,
  NodeUpdatable,
  NodeVersionAction,
  NodeVersionsState,
} from './node-versions'
import type { ApiDocNote, ApiDocsAiOp } from './openapi'
import type { RetroReport } from './planner/retro-stats'
import type { CalendarEvent } from './planner/scheduler'
import type { RequirementsCheck } from './planning/requirements-check'
import type {
  ApprovedScript,
  ApproveResult,
  CheckRun,
  ClosingInfo,
  ContextDoc,
  DocName,
  ExecutionInfo,
  GenerateRequest,
  GenerateResult,
  InstallResult,
  PlanningFolderInfo,
  PlanningFolderOverview,
  PlanningProgress,
  PlanningSession,
  Requirements,
  RestoreResult,
  Scenario,
  ScriptsInfo,
  StepId,
  TaskDiff,
  TaskOutcome,
} from './planning/types'
import type { PrReviewComment, PrReviewDetail, ReviewSubmitInput } from './pr-review'
import type {
  PromptCheckResult,
  PromptContextResult,
  PromptContextSource,
  PromptRunResult,
  PromptStep,
} from './prompt-ai'
import type { RemoteFile, RemoteStartInput, RemoteState } from './remote'
import type { RepoDoc } from './repo-docs'
import type { SettingsCategory } from './settings-categories'
import type { SlideAiRequest, SlideAiResult } from './slide-ai'
import type { SlideComment, SlideCommentInput, SlideSessionState } from './slides'
import type { SqlConnection, SqlCsvFile, SqlQuery, SqlResult, SqlSchemaTable } from './sql'
import type { StoredFile } from './stored-files'
import type { TaskEstimateInput, TaskEstimateResult } from './task-estimate'
import type { TaskTextInput } from './task-text'
import type { TerminalData, TerminalExit, TerminalShell, TerminalStartInput } from './terminal'
import type { CountdownTimer } from './timers'
import type { ToolsAiKind, ToolsAiResult } from './tools-ai'
import type { EngineProgress, EngineStatus } from './transcribe'
import type {
  ApiCollection,
  ApiEnvironment,
  ApiMock,
  ApiRequest,
  ApiSavedResponse,
  Attachment,
  CollectionMap,
  CollectionName,
  Contact,
  DataSnapshot,
  Doc,
  DocFolder,
  EmailDraft,
  Estimate,
  EstimateInput,
  EstimateResult,
  MailAccount,
  Note,
  Priority,
  Prompt,
  PromptKind,
  PublicSettings,
  SettingsPatch,
  Snippet,
  WeekPlannerData,
} from './types'

/** Nomi dei canali IPC: unica fonte di verità per main, preload e renderer. */
export const IPC = {
  app: {
    getState: 'app:get-state',
    pickDirectory: 'app:pick-directory',
    setDataDir: 'app:set-data-dir',
    openDataDir: 'app:open-data-dir',
    deleteDataDir: 'app:delete-data-dir',
    setTitleBar: 'app:set-title-bar',
    windowControl: 'app:window-control',
    closeChoice: 'app:close-choice',
    notify: 'app:notify',
  },
  data: {
    loadAll: 'data:load-all',
    writeCollection: 'data:write-collection',
    saveSettings: 'data:save-settings',
    saveWeek: 'data:save-week',
    deleteWeek: 'data:delete-week',
  },
  notes: { list: 'notes:list', save: 'notes:save', remove: 'notes:remove' },
  ai: {
    status: 'ai:status',
    estimate: 'ai:estimate',
    refineEstimate: 'ai:refine-estimate',
    noteToTask: 'ai:note-to-task',
    planWeek: 'ai:plan-week',
    retrospective: 'ai:retrospective',
    testKey: 'ai:test-key',
    models: 'ai:models',
    usage: 'ai:usage',
    usageReset: 'ai:usage-reset',
    tools: 'ai:tools',
    estimateTask: 'ai:estimate-task',
    rewriteTaskText: 'ai:rewrite-task-text',
    summarizeAnalysis: 'ai:summarize-analysis',
    engine: 'ai:engine',
    setEngine: 'ai:set-engine',
  },
  llama: {
    status: 'llama:status',
    installBinary: 'llama:install-binary',
    listModels: 'llama:list-models',
    downloadModel: 'llama:download-model',
    setModel: 'llama:set-model',
    start: 'llama:start',
    stop: 'llama:stop',
  },
  backup: { exportZip: 'backup:export-zip', importZip: 'backup:import-zip' },
  attachments: {
    pick: 'attachments:pick',
    addData: 'attachments:add-data',
    read: 'attachments:read',
    open: 'attachments:open',
    remove: 'attachments:remove',
    removeTask: 'attachments:remove-task',
    listAll: 'attachments:list-all',
    reveal: 'attachments:reveal',
    copy: 'attachments:copy',
  },
  files: { saveText: 'files:save-text', openText: 'files:open-text' },
  transcribe: {
    recordingStart: 'transcribe:recording-start',
    recordingAppend: 'transcribe:recording-append',
    recordingCancel: 'transcribe:recording-cancel',
    recordingStop: 'transcribe:recording-stop',
    recordingDiscard: 'transcribe:recording-discard',
    recordingTranscribe: 'transcribe:recording-transcribe',
    transcriptAudio: 'transcribe:transcript-audio',
    engineStatus: 'transcribe:engine-status',
    engineInstall: 'transcribe:engine-install',
  },
  meetings: {
    list: 'meetings:list',
    saveAliases: 'meetings:save-aliases',
    addManual: 'meetings:add-manual',
    remove: 'meetings:remove',
    addTranscript: 'meetings:add-transcript',
    setSummaryOn: 'meetings:set-summary-on',
    resummarize: 'meetings:resummarize',
    removeTranscript: 'meetings:remove-transcript',
    addAction: 'meetings:add-action',
    setActionStatus: 'meetings:set-action-status',
    resolveWarning: 'meetings:resolve-warning',
    addWarning: 'meetings:add-warning',
    findWarnings: 'meetings:find-warnings',
    updateWarning: 'meetings:update-warning',
    removeWarning: 'meetings:remove-warning',
    updateAction: 'meetings:update-action',
    removeAction: 'meetings:remove-action',
  },
  contacts: {
    save: 'contacts:save',
    remove: 'contacts:remove',
    import: 'contacts:import',
    bulk: 'contacts:bulk',
  },
  mail: {
    test: 'mail:test',
    accountSave: 'mail:account-save',
    accountRemove: 'mail:account-remove',
    fetch: 'mail:fetch',
    report: 'mail:report',
    trash: 'mail:trash',
    seen: 'mail:seen',
    send: 'mail:send',
    replyContext: 'mail:reply-context',
    replyDraft: 'mail:reply-draft',
    summarize: 'mail:summarize',
    purge: 'mail:purge',
    downloadAttachment: 'mail:download-attachment',
    saveAttachmentAs: 'mail:save-attachment-as',
    notify: 'mail:notify',
  },
  prompts: {
    list: 'prompts:list',
    save: 'prompts:save',
    remove: 'prompts:remove',
    generate: 'prompts:generate',
    answer: 'prompts:answer',
    run: 'prompts:run',
    improve: 'prompts:improve',
    check: 'prompts:check',
    regenerate: 'prompts:regenerate',
    context: 'prompts:context',
  },
  snippets: {
    list: 'snippets:list',
    save: 'snippets:save',
    remove: 'snippets:remove',
    run: 'snippets:run',
    stop: 'snippets:stop',
  },
  archive: {
    pickFolder: 'archive:pick-folder',
    pickZip: 'archive:pick-zip',
    pickSaveZip: 'archive:pick-save-zip',
    pickRelative: 'archive:pick-relative',
    listFolder: 'archive:list-folder',
    compress: 'archive:compress',
    extract: 'archive:extract',
  },
  git: {
    info: 'git:info',
    reposList: 'git:repos-list',
    reposAdd: 'git:repos-add',
    reposClone: 'git:repos-clone',
    reposInit: 'git:repos-init',
    folderProbe: 'git:folder-probe',
    folderInit: 'git:folder-init',
    hasOrigin: 'git:has-origin',
    addOrigin: 'git:add-origin',
    globalIdentity: 'git:global-identity',
    identityGet: 'git:identity-get',
    identitySet: 'git:identity-set',
    reposRelink: 'git:repos-relink',
    reposUpdate: 'git:repos-update',
    secretsAllow: 'git:secrets-allow',
    secretsClear: 'git:secrets-clear',
    reposRemove: 'git:repos-remove',
    reposOpen: 'git:repos-open',
    reposReveal: 'git:repos-reveal',
    reposReadme: 'git:repos-readme',
    reposTerminal: 'git:repos-terminal',
    reposVscode: 'git:repos-vscode',
    ideVscode: 'ide:vscode',
    ideReveal: 'ide:reveal',
    status: 'git:status',
    log: 'git:log',
    show: 'git:show',
    branches: 'git:branches',
    fileDiff: 'git:file-diff',
    stage: 'git:stage',
    unstage: 'git:unstage',
    discard: 'git:discard',
    discardHunk: 'git:discard-hunk',
    commit: 'git:commit',
    cancelRun: 'git:cancel-run',
    commitAiPreview: 'git:commit-ai-preview',
    commitAiSuggest: 'git:commit-ai-suggest',
    reviewPreview: 'git:review-preview',
    reviewRun: 'git:review-run',
    workflowFiles: 'git:workflow-files',
    workflowRead: 'git:workflow-read',
    workflowSave: 'git:workflow-save',
    workflowGenerate: 'git:workflow-generate',
    jobExplainPreview: 'git:job-explain-preview',
    jobExplain: 'git:job-explain',
    jobDiagnosis: 'git:job-diagnosis',
    envList: 'git:env-list',
    envRead: 'git:env-read',
    envSave: 'git:env-save',
    envIgnore: 'git:env-ignore',
    ignoreInfo: 'git:ignore-info',
    ignoreSave: 'git:ignore-save',
    ignoreUntrack: 'git:ignore-untrack',
    ignoreCheck: 'git:ignore-check',
    packagesInfo: 'git:packages-info',
    packagesSave: 'git:packages-save',
    packagesRun: 'git:packages-run',
    packagesStop: 'git:packages-stop',
    packagesScript: 'git:packages-script',
    packagesOutdated: 'git:packages-outdated',
    packagesUpdateAi: 'git:packages-update-ai',
    patchPick: 'git:patch-pick',
    patchPreview: 'git:patch-preview',
    patchApply: 'git:patch-apply',
    auditRun: 'git:audit-run',
    auditFix: 'git:audit-fix',
    auditMigrate: 'git:audit-migrate',
    claudeList: 'git:claude-list',
    claudeRead: 'git:claude-read',
    claudeSave: 'git:claude-save',
    claudeDelete: 'git:claude-delete',
    claudePreview: 'git:claude-preview',
    claudeGenerate: 'git:claude-generate',
    claudePermissionsAi: 'git:claude-permissions-ai',
    claudeHookScripts: 'git:claude-hook-scripts',
    claudeRevealUser: 'git:claude-reveal-user',
    claudeMcpAi: 'git:claude-mcp-ai',
    tagList: 'git:tag-list',
    tagCreate: 'git:tag-create',
    tagDelete: 'git:tag-delete',
    tagPush: 'git:tag-push',
    releaseContext: 'git:release-context',
    releaseAiPreview: 'git:release-ai-preview',
    releaseNotes: 'git:release-notes',
    releaseChangelog: 'git:release-changelog',
    releaseAiVersion: 'git:release-ai-version',
    releaseStep: 'git:release-step',
    rebaseList: 'git:rebase-list',
    rebaseAiPreview: 'git:rebase-ai-preview',
    rebasePropose: 'git:rebase-propose',
    rebaseStart: 'git:rebase-start',
    rebaseOntoPreview: 'git:rebase-onto-preview',
    rebaseOnto: 'git:rebase-onto',
    rebaseState: 'git:rebase-state',
    rebaseContinue: 'git:rebase-continue',
    rebaseSkip: 'git:rebase-skip',
    rebaseAbort: 'git:rebase-abort',
    rebaseOpenFile: 'git:rebase-open-file',
    ghState: 'github:state',
    ghTokenStatus: 'github:token-status',
    ghTokenSave: 'github:token-save',
    ghTokenClear: 'github:token-clear',
    ghOpen: 'github:open',
    ghRepoCreate: 'github:repo-create',
    ghRepoInfo: 'github:repo-info',
    ghMeta: 'github:meta',
    ghPulls: 'github:pulls',
    ghPullReview: 'github:pull-review',
    ghPullReviewSubmit: 'github:pull-review-submit',
    ghPullReply: 'github:pull-reply',
    ghPrPreview: 'github:pr-preview',
    ghPrDraft: 'github:pr-draft',
    ghPrForBranch: 'github:pr-for-branch',
    ghPrAssignees: 'github:pr-assignees',
    ghPrCreate: 'github:pr-create',
    ghIssues: 'github:issues',
    ghIssue: 'github:issue',
    ghIssueCreate: 'github:issue-create',
    ghIssueState: 'github:issue-state',
    ghIssueComment: 'github:issue-comment',
    ghIssueDraft: 'github:issue-draft',
    ghReleases: 'github:releases',
    ghWorkflows: 'github:workflows',
    ghRuns: 'github:runs',
    ghJobs: 'github:jobs',
    ghJobLog: 'github:job-log',
    ghRunControl: 'github:run-control',
    ghDispatch: 'github:dispatch',
    ghReleaseCreate: 'github:release-create',
    ghReleaseUpdate: 'github:release-update',
    ghReleaseDelete: 'github:release-delete',
    ghReleaseNotes: 'github:release-notes',
    ghReleaseRewrite: 'github:release-rewrite',
    cherryPick: 'git:cherry-pick',
    revert: 'git:revert',
    fetch: 'git:fetch',
    pull: 'git:pull',
    push: 'git:push',
    branchList: 'git:branch-list',
    branchCreate: 'git:branch-create',
    branchSwitch: 'git:branch-switch',
    branchRename: 'git:branch-rename',
    branchMergePreview: 'git:branch-merge-preview',
    branchMerge: 'git:branch-merge',
    branchMergeAbort: 'git:branch-merge-abort',
    localMergePreview: 'git:local-merge-preview',
    localMerge: 'git:local-merge',
    branchDelete: 'git:branch-delete',
    branchDeleteRemote: 'git:branch-delete-remote',
    stashList: 'git:stash-list',
    stashPush: 'git:stash-push',
    stashApply: 'git:stash-apply',
    stashPop: 'git:stash-pop',
    stashDrop: 'git:stash-drop',
    stashShow: 'git:stash-show',
    stashBranch: 'git:stash-branch',
    hooksSave: 'git:hooks-save',
    hooksTrust: 'git:hooks-trust',
    hooksTest: 'git:hooks-test',
  },
  sql: {
    connectionsList: 'sql:connections-list',
    connectionsSave: 'sql:connections-save',
    connectionsRemove: 'sql:connections-remove',
    queriesList: 'sql:queries-list',
    queriesSave: 'sql:queries-save',
    queriesRemove: 'sql:queries-remove',
    csvList: 'sql:csv-list',
    csvAdd: 'sql:csv-add',
    csvSave: 'sql:csv-save',
    csvRemove: 'sql:csv-remove',
    pickDbFile: 'sql:pick-db-file',
    run: 'sql:run',
    runJson: 'sql:run-json',
    schema: 'sql:schema',
    test: 'sql:test',
  },
  requests: {
    list: 'requests:list',
    save: 'requests:save',
    remove: 'requests:remove',
    send: 'requests:send',
    cancel: 'requests:cancel',
  },
  apiCollections: {
    list: 'api-collections:list',
    save: 'api-collections:save',
    remove: 'api-collections:remove',
  },
  apiDocs: {
    ai: 'api-docs:ai',
  },
  apiResponses: {
    list: 'api-responses:list',
  },
  apiMocks: {
    list: 'api-mocks:list',
    save: 'api-mocks:save',
    remove: 'api-mocks:remove',
  },
  apiMockServer: {
    state: 'api-mock-server:state',
    start: 'api-mock-server:start',
    stop: 'api-mock-server:stop',
    clearLog: 'api-mock-server:clear-log',
  },
  apiEnvironments: {
    list: 'api-environments:list',
    save: 'api-environments:save',
    remove: 'api-environments:remove',
  },
  browser: {
    sites: 'browser:sites',
    saveSite: 'browser:save-site',
    removeSite: 'browser:remove-site',
    tabs: 'browser:tabs',
    open: 'browser:open',
    show: 'browser:show',
    navigate: 'browser:navigate',
    control: 'browser:control',
    close: 'browser:close',
    clearData: 'browser:clear-data',
    bookmarks: 'browser:bookmarks',
    saveBookmark: 'browser:save-bookmark',
    removeBookmark: 'browser:remove-bookmark',
    history: 'browser:history',
    removeHistory: 'browser:remove-history',
    clearHistory: 'browser:clear-history',
    aiPreview: 'browser:ai-preview',
    ai: 'browser:ai',
    aiSave: 'browser:ai-save',
    mediaPermissions: 'browser:media-permissions',
    removeMediaPermission: 'browser:remove-media-permission',
  },
  gcal: {
    state: 'gcal:state',
    events: 'gcal:events',
    setOptions: 'gcal:set-options',
    saveCalendar: 'gcal:save-calendar',
    removeCalendar: 'gcal:remove-calendar',
    sync: 'gcal:sync',
  },
  alarms: {
    list: 'alarms:list',
    save: 'alarms:save',
    remove: 'alarms:remove',
    test: 'alarms:test',
  },
  remote: {
    state: 'remote:state',
    start: 'remote:start',
    stop: 'remote:stop',
    revoke: 'remote:revoke',
    files: 'remote:files',
    readText: 'remote:read-text',
    addFiles: 'remote:add-files',
    removeFile: 'remote:remove-file',
    openFolder: 'remote:open-folder',
  },
  music: { pickFolder: 'music:pick-folder', list: 'music:list' },
  timers: { list: 'timers:list', save: 'timers:save', remove: 'timers:remove' },
  bar: { state: 'bar:state', run: 'bar:run', displays: 'bar:displays' },
  barEvents: {
    today: 'bar-events:today',
    act: 'bar-events:act',
    close: 'bar-events:close',
    openSection: 'bar-events:open-section',
    notifyRoute: 'bar-events:notify-route',
    setNotifyRoute: 'bar-events:set-notify-route',
    fit: 'bar-events:fit',
    musicState: 'bar-events:music-state',
    publishMusic: 'bar-events:publish-music',
    recordingState: 'bar-events:recording-state',
    publishRecording: 'bar-events:publish-recording',
    recordingCommand: 'bar-events:recording-command',
    notices: 'bar-events:notices',
    capture: 'bar-events:capture',
    more: 'bar-events:more',
    moreItems: 'bar-events:more-items',
    openSettings: 'bar-events:open-settings',
    publishTerminals: 'bar-events:publish-terminals',
    terminalsState: 'bar-events:terminals-state',
    openTerminal: 'bar-events:open-terminal',
  },
  clipboardHistory: {
    list: 'clipboard-history:list',
    copy: 'clipboard-history:copy',
    remove: 'clipboard-history:remove',
    pin: 'clipboard-history:pin',
    clear: 'clipboard-history:clear',
    prefs: 'clipboard-history:prefs',
  },
  analyses: {
    list: 'analyses:list',
    save: 'analyses:save',
    remove: 'analyses:remove',
  },
  retroReports: {
    list: 'retroReports:list',
    save: 'retroReports:save',
    remove: 'retroReports:remove',
  },
  diagrams: {
    list: 'diagrams:list',
    save: 'diagrams:save',
    remove: 'diagrams:remove',
    ai: 'diagrams:ai',
  },
  emails: {
    list: 'emails:list',
    save: 'emails:save',
    remove: 'emails:remove',
    ai: 'emails:ai',
  },
  documents: {
    list: 'documents:list',
    save: 'documents:save',
    remove: 'documents:remove',
    folderSave: 'documents:folder-save',
    folderRemove: 'documents:folder-remove',
    pickFiles: 'documents:pick-files',
    exportToFolder: 'documents:export-to-folder',
    exportPdf: 'documents:export-pdf',
    ai: 'documents:ai',
  },
  chat: {
    list: 'chat:list',
    load: 'chat:load',
    create: 'chat:create',
    send: 'chat:send',
    remove: 'chat:remove',
    setSources: 'chat:set-sources',
    attach: 'chat:attach',
    detach: 'chat:detach',
  },
  colorPicker: {
    pick: 'colorpicker:pick',
    shot: 'colorpicker:shot',
    done: 'colorpicker:done',
  },
  capture: {
    screens: 'capture:screens',
    take: 'capture:take',
    shot: 'capture:shot',
    done: 'capture:done',
  },
  sticky: {
    open: 'sticky:open',
    toggleCollapse: 'sticky:toggle-collapse',
    isCollapsed: 'sticky:is-collapsed',
    convertToTask: 'sticky:convert-to-task',
  },
  updates: {
    check: 'updates:check',
  },
  quick: {
    saveNote: 'quick:save-note',
    saveTask: 'quick:save-task',
    close: 'quick:close',
    open: 'quick:open',
    create: 'quick:create',
    ask: 'quick:ask',
    run: 'quick:run',
  },
  docker: {
    state: 'docker:state',
    run: 'docker:run',
    logs: 'docker:logs',
    composeFile: 'docker:compose-file',
    compose: 'docker:compose',
    image: 'docker:image',
    runImage: 'docker:run-image',
    exec: 'docker:exec',
    fileRead: 'docker:file-read',
    fileSave: 'docker:file-save',
    fileAi: 'docker:file-ai',
  },
  nodeVersions: {
    state: 'node-versions:state',
    available: 'node-versions:available',
    run: 'node-versions:run',
    refreshPath: 'node-versions:refresh-path',
    installTools: 'node-versions:install-tools',
    toolStatus: 'node-versions:tool-status',
    updateTool: 'node-versions:update-tool',
  },
  terminal: {
    shells: 'terminal:shells',
    start: 'terminal:start',
    write: 'terminal:write',
    resize: 'terminal:resize',
    stop: 'terminal:stop',
  },
  planning: {
    inspect: 'planning:inspect',
    overview: 'planning:overview',
    reveal: 'planning:reveal',
    archived: 'planning:archived',
    deleteArchived: 'planning:delete-archived',
    rootDocs: 'planning:root-docs',
    attach: 'planning:attach',
    detach: 'planning:detach',
    recap: 'planning:recap',
    context: 'planning:context',
    discard: 'planning:discard',
    wipe: 'planning:wipe',
    checkRequirements: 'planning:check-requirements',
    start: 'planning:start',
    requirements: 'planning:requirements',
    advance: 'planning:advance',
    back: 'planning:back',
    pause: 'planning:pause',
    archive: 'planning:archive',
    generate: 'planning:generate',
    cancel: 'planning:cancel',
    draft: 'planning:draft',
    answers: 'planning:answers',
    adopt: 'planning:adopt',
    approve: 'planning:approve',
    execInfo: 'planning:exec-info',
    execStart: 'planning:exec-start',
    execPauseEach: 'planning:exec-pause-each',
    execRun: 'planning:exec-run',
    execMark: 'planning:exec-mark',
    execRestore: 'planning:exec-restore',
    execDiff: 'planning:exec-diff',
    execReload: 'planning:exec-reload',
    bugs: 'planning:bugs',
    scripts: 'planning:scripts',
    checksSet: 'planning:checks-set',
    checksRun: 'planning:checks-run',
    taskFix: 'planning:task-fix',
    install: 'planning:install',
    installReject: 'planning:install-reject',
    closingInfo: 'planning:closing-info',
    validate: 'planning:validate',
    problem: 'planning:problem',
    docSkip: 'planning:doc-skip',
    finish: 'planning:finish',
  },
  ide: {
    pickFolder: 'ide:pick-folder',
    list: 'ide:list',
    create: 'ide:create',
    rename: 'ide:rename',
    copy: 'ide:copy',
    trash: 'ide:trash',
    delete: 'ide:delete',
    read: 'ide:read',
    save: 'ide:save',
    scripts: 'ide:scripts',
    ai: 'ide:ai',
    search: 'ide:search',
    replace: 'ide:replace',
    review: 'ide:review',
    aiCancel: 'ide:ai-cancel',
    claudeState: 'ide:claude-state',
    script: 'ide:script',
  },
  repoDocs: {
    list: 'repo-docs:list',
  },
  slides: {
    start: 'slides:start',
    state: 'slides:state',
    go: 'slides:go',
    end: 'slides:end',
    openComments: 'slides:open-comments',
    ai: 'slides:ai',
    commentList: 'slides:comments-list',
    commentSave: 'slides:comments-save',
    commentResolve: 'slides:comments-resolve',
    commentRemove: 'slides:comments-remove',
  },
  claudeCode: {
    state: 'claude-code:state',
    projects: 'claude-code:projects',
    memory: 'claude-code:memory',
    sessions: 'claude-code:sessions',
    session: 'claude-code:session',
    deleteSession: 'claude-code:delete-session',
  },
  assist: { init: 'assist:init', run: 'assist:run' },
  textToCode: { sql: 'text-to-code:sql', code: 'text-to-code:code' },
  ports: { list: 'ports:list', kill: 'ports:kill' },
  contextMenu: {
    pick: 'context-menu:pick',
    close: 'context-menu:close',
    fit: 'context-menu:fit',
  },
  nodePackages: {
    install: 'node-packages:install',
    modulesList: 'node-packages:modules-list',
    modulesSize: 'node-packages:modules-size',
    modulesRemove: 'node-packages:modules-remove',
    stop: 'node-packages:stop',
  },
  events: {
    planningProgress: 'events:planning-progress',
    notesChanged: 'events:notes-changed',
    closeRequest: 'events:close-request',
    windowMaximized: 'events:window-maximized',
    snippetOutput: 'events:snippet-output',
    nodeInstallOutput: 'events:node-install-output',
    transcribeProgress: 'events:transcribe-progress',
    terminalData: 'events:terminal-data',
    terminalExit: 'events:terminal-exit',
    mascotBubble: 'events:mascot-bubble',
    gitOutput: 'events:git-output',
    archiveProgress: 'events:archive-progress',
    dataDirChanged: 'events:data-dir-changed',
    slidesSync: 'events:slides-sync',
    aiEngineChanged: 'events:ai-engine-changed',
    llamaProgress: 'events:llama-progress',
    clipboardChanged: 'events:clipboard-changed',
    convertNote: 'events:convert-note',
    quickOpen: 'events:quick-open',
    /** Un menu della barra si riapre: il contenuto rilegge i dati freschi. */
    barPopoverOpen: 'events:bar-popover-open',
    /** Elenco dei terminali aperti, per la barra (icona beige e menu del robottino). */
    barTerminals: 'events:bar-terminals',
    /** Brano in riproduzione, per l'icona della musica nella barra (animazione mentre suona). */
    barMusic: 'events:bar-music',
    alarmsChanged: 'events:alarms-changed',
    contextMenu: 'events:context-menu',
    gcalChanged: 'events:gcal-changed',
    remoteChanged: 'events:remote-changed',
    musicCommand: 'events:music-command',
    recordingChanged: 'events:recording-changed',
    recordingCommand: 'events:recording-command',
    browserTab: 'events:browser-tab',
    browserOpened: 'events:browser-opened',
  },
} as const

/** Elemento creato dalla finestra di cattura rapida. */
export interface QuickCreateInput {
  kind: 'code' | 'api' | 'email' | 'doc'
  text: string
  /** Solo per `api`: metodo HTTP (il testo è l'URL). */
  method?: string
}

/** Dove porta la cattura rapida nella finestra principale. */
export interface QuickOpenTarget {
  /** Una sezione del catalogo (`bar-sections.ts`): stessa lista del menu «Tutte le sezioni». */
  view: BarSectionView
  /** Sottosezione da aprire dentro Impostazioni (view = settings). */
  settingsCategory?: SettingsCategory
  /** Sottosezione di Strumenti da aprire (view = tools). */
  tool?: string
  /** Repo Git da aprire (view = git), con il suo terminale di script. */
  repoId?: string
  /** Id dell'elemento appena creato. */
  id?: string
  /** Domanda da inviare all'assistente (view = chat). */
  text?: string
  /** Task al volo da aggiungere all'elenco in memoria (view = work). */
  quickTask?: { title: string; description: string }
}

/** File Markdown scelto dall'utente per l'importazione. */
export interface ImportedFile {
  name: string
  content: string
}

export interface DocumentsExportResult {
  folder: string
  count: number
}

export interface AppState {
  /** Cartella dati scelta dall'utente; null al primo avvio. */
  dataDir: string | null
  /** false se la cartella salvata non esiste più o non è scrivibile. */
  dataDirOk: boolean
  /** Cartella proposta al primo avvio (Documenti\DevHub). */
  suggestedDir: string
  version: string
  /** Data (ISO) in cui è stata fatta la build; vuota se non disponibile. */
  buildDate: string
}

export interface RefineEstimateInput {
  /** Stima attuale da modificare. */
  result: EstimateResult
  /** Cosa cambiare, in linguaggio naturale. */
  instruction: string
  /** Requisiti originali, per non perdere il contesto. */
  requirements: string
  techStack: string
}

export interface NoteToTaskInput {
  title: string
  content: string
  /** Progetti disponibili, per far scegliere all'AI quello più adatto (facoltativo). */
  projects: { id: string; name: string }[]
}

export interface NoteToTaskResult {
  title: string
  description: string
  priority: Priority
  tags: string[]
  estimateMinutes: number | null
  projectId: string | null
}

export interface RetrospectiveInput {
  weekLabel: string
  events: {
    title: string
    type: string
    start: string
    end: string
    declined: boolean
  }[]
  alerts: string[]
  notes: string
}

export interface PlanWeekInput {
  /** Oggi, come YYYY-MM-DD. */
  today: string
  slots: {
    id: string
    label: string
    start: string
    end: string
    minutes: number
    projectId: string
    projectName: string
    priority: string
  }[]
  tasks: {
    id: string
    title: string
    projectId: string
    priority: string
    status: string
    dueDate: string | null
    estimateMinutes: number | null
    tags: string[]
  }[]
}

export interface PlanWeekResult {
  assignments: { slotId: string; taskId: string; reason: string }[]
  summary: string
}

export interface UpdateCheckResult {
  ok: boolean
  message: string
}

export interface BackupResult {
  ok: boolean
  /** Vuoto se l'utente ha annullato. */
  message: string
}

export type EmailAiRequest =
  | { kind: 'generate'; input: GenerateInput }
  | { kind: 'revise'; input: ReviseInput }
  | { kind: 'subject'; input: SubjectInput }
  | { kind: 'title'; input: TitleInput }
  | { kind: 'review'; input: ReviewInput }

export interface EmailAiResult {
  text: string
  /** Quanti dati personali sono stati oscurati prima dell'invio, per tipo (es. { EMAIL: 2 }). */
  redactions: Record<string, number>
}

/** Un pezzo di output di uno snippet in esecuzione. */
export interface SnippetOutputEvent {
  runId: string
  stream: 'stdout' | 'stderr'
  text: string
}

export interface SnippetRunResult {
  /** Codice di uscita di Node; null se è stato interrotto. */
  exitCode: number | null
  timedOut: boolean
  stopped: boolean
  /** L'output ha superato il limite e lo snippet è stato fermato. */
  truncated: boolean
  durationMs: number
  /** Errore di avvio (Node non partito). */
  error?: string
}

/** Contratto dell'API esposta al renderer come `window.desktop`. */
export interface DesktopApi {
  app: {
    getState(): Promise<AppState>
    pickDirectory(): Promise<string | null>
    setDataDir(dir: string): Promise<AppState>
    openDataDir(): Promise<void>
    /** Elimina per sempre la cartella dati e torna alla scelta della cartella. */
    deleteDataDir(): Promise<AppState>
    /** Colore di sfondo della finestra (tema chiaro/scuro). */
    setTitleBar(color: string, symbols: string): Promise<void>
    /** Pulsanti della barra in alto: minimizza, massimizza/ripristina, chiudi (passa dalla richiesta di chiusura). */
    windowControl(action: 'minimize' | 'maximize' | 'close'): Promise<void>
    /** Risposta alla X: il dialogo dell'app ha scelto cosa fare. */
    closeChoice(answer: import('./close-choice').CloseAnswer): Promise<void>
    /** Notifica informativa dell'app: di sistema o nel fumetto del robottino, secondo le impostazioni. */
    notify(title: string, body: string): Promise<void>
  }
  data: {
    loadAll(): Promise<DataSnapshot>
    writeCollection<K extends CollectionName>(name: K, items: CollectionMap[K][]): Promise<void>
    saveSettings(patch: SettingsPatch): Promise<PublicSettings>
    saveWeek(key: string, week: WeekPlannerData): Promise<void>
    deleteWeek(key: string): Promise<void>
  }
  notes: {
    list(): Promise<Note[]>
    save(note: Note): Promise<Note>
    remove(id: string): Promise<void>
  }
  ai: {
    status(): Promise<{ hasKey: boolean; model: string }>
    /** Motore AI predefinito (Impostazioni): API Anthropic o Claude Code. */
    engine(): Promise<AiEngine>
    setEngine(engine: AiEngine): Promise<AiEngine>
    /** Strumenti → AWS/Regex: genera l'espressione da una descrizione. */
    tools(kind: ToolsAiKind, prompt: string): Promise<ToolsAiResult>
    testKey(): Promise<{ ok: boolean; message: string }>
    /** Modelli disponibili per la chiave (API `GET /v1/models`): errore se manca la chiave o non c'è rete. */
    models(): Promise<ClaudeModel[]>
    /** Token consumati dalle chiamate AI, per giorno, modello e funzione. */
    usage(): Promise<UsageData>
    resetUsage(): Promise<void>
    estimate(input: EstimateInput): Promise<{ result: EstimateResult; model: string }>
    /** Stima di un singolo task (dal modulo, anche non salvato) con progetto e stima collegata. */
    estimateTask(input: TaskEstimateInput): Promise<TaskEstimateResult>
    /** Riscrive titolo, descrizione o un sottotask del task (testo del modulo, anche non salvato). */
    rewriteTaskText(input: TaskTextInput): Promise<string>
    /** Riscrive l'analisi con il cliente (Markdown) in requisiti leggibili per la stima. */
    summarizeAnalysis(markdown: string): Promise<string>
    /** Modifica una stima già generata seguendo un'istruzione; restituisce la stima intera aggiornata. */
    refineEstimate(input: RefineEstimateInput): Promise<{ result: EstimateResult; model: string }>
    noteToTask(input: NoteToTaskInput): Promise<NoteToTaskResult>
    retrospective(input: RetrospectiveInput): Promise<string>
    /** Propone quale task fissare su quali slot della settimana. */
    planWeek(input: PlanWeekInput): Promise<PlanWeekResult>
    /** Propone modifiche agli slot di progetto della settimana a partire da una richiesta scritta. */
  }
  backup: {
    /** Chiede dove salvare e crea uno ZIP con tutti i JSON dell'app. */
    exportZip(): Promise<BackupResult>
    /** Chiede uno ZIP, sostituisce tutti i JSON dell'app (con copia di sicurezza) e ricarica i dati. */
    importZip(): Promise<BackupResult>
  }
  attachments: {
    /** Apre la scelta file e copia i file scelti tra gli allegati del task. */
    pick(taskId: string): Promise<Attachment[]>
    /** Salva un file già letto (trascinato o incollato). */
    addData(taskId: string, name: string, data: Uint8Array): Promise<Attachment>
    read(taskId: string, attachmentId: string): Promise<Uint8Array>
    /** Apre il file con l'app predefinita di Windows. */
    open(taskId: string, attachmentId: string): Promise<void>
    remove(taskId: string, attachmentId: string): Promise<void>
    /** Tutti i file della cartella dati, per la sezione Allegati. */
    listAll(): Promise<StoredFile[]>
    /** Mostra il file nella cartella del sistema. */
    reveal(ownerId: string, attachmentId: string): Promise<void>
    copy(fromId: string, toId: string, attachmentIds: string[]): Promise<Attachment[]>
    removeTask(taskId: string): Promise<void>
  }
  files: {
    saveText(defaultName: string, content: string, filterName: string, ext: string): Promise<boolean>
    openText(filterName: string, exts: string[]): Promise<{ name: string; content: string } | null>
  }
  transcribe: {
    /** Apre una registrazione (microfono + audio di sistema su Windows); ritorna il suo id. */
    recordingStart(): Promise<string>
    recordingAppend(id: string, pcm: Uint8Array): Promise<void>
    recordingCancel(id: string): Promise<void>
    /** Ferma la registrazione e la tiene in attesa: non parte nessuna trascrizione. */
    recordingStop(id: string): Promise<{ pendingId: string; durationMs: number }>
    /** Scarta una registrazione in attesa, senza trascriverla. */
    recordingDiscard(pendingId: string): Promise<void>
    /** Trascrive una registrazione in attesa (solo su click di «Trascrivi») e la salva nella riunione. */
    recordingTranscribe(
      pendingId: string,
      key: string,
      meeting: MeetingRef,
      summaryOn: boolean,
    ): Promise<ProjectMeetings>
    /** Audio di una trascrizione salvata, per il lettore; null se non ne ha. */
    transcriptAudio(key: string, meetingId: string, transcriptId: string): Promise<Uint8Array | null>
    engineStatus(): Promise<EngineStatus>
    /** Scarica motore e modello (solo dopo conferma dell'utente nella UI). */
    engineInstall(): Promise<void>
    /** Avanzamento del download durante `engineInstall`. Ritorna la funzione per smettere di ascoltare. */
    onEngineProgress(listener: (progress: EngineProgress) => void): () => void
  }
  /** Motore integrato llama-server: binario, modelli e processo locale. */
  llama: {
    status(): Promise<LlamaStatus>
    /** Scarica e verifica il binario di llama.cpp (solo dopo conferma nella UI). */
    installBinary(): Promise<void>
    /** Modelli GGUF presenti nella cartella dell'app. */
    listModels(): Promise<string[]>
    /** Scarica un modello dal catalogo o da un URL https .gguf. Ritorna il file e il SHA-256. */
    downloadModel(source: LlamaDownloadSource): Promise<{ fileName: string; sha256: string }>
    setModel(fileName: string): Promise<void>
    start(): Promise<number>
    stop(): Promise<void>
    /** Avanzamento di installBinary e downloadModel. Ritorna la funzione per smettere di ascoltare. */
    onProgress(listener: (progress: LlamaProgress) => void): () => void
  }
  meetings: {
    list(): Promise<ProjectMeetings[]>
    saveAliases(key: string, aliases: ClientAlias[]): Promise<ProjectMeetings>
    addManual(key: string, input: { title: string; date: string }): Promise<ProjectMeetings>
    remove(key: string, meetingId: string): Promise<ProjectMeetings>
    /** Legge il PDF nel renderer e lo manda al main: il testo non passa mai dal renderer. */
    addTranscript(
      key: string,
      meeting: MeetingRef,
      fileName: string,
      data: Uint8Array,
      summaryOn: boolean,
    ): Promise<ProjectMeetings>
    setSummaryOn(key: string, meetingId: string, transcriptId: string, on: boolean): Promise<ProjectMeetings>
    resummarize(key: string, meetingId: string, transcriptId: string): Promise<ProjectMeetings>
    removeTranscript(key: string, meetingId: string, transcriptId: string): Promise<ProjectMeetings>
    addAction(
      key: string,
      meeting: MeetingRef,
      input: { text: string; owner: string; due: string },
    ): Promise<ProjectMeetings>
    setActionStatus(
      key: string,
      meetingId: string,
      transcriptId: string,
      actionId: string,
      patch: { status: MeetingActionStatus; taskId: string | null },
    ): Promise<ProjectMeetings>
    updateAction(key: string, meetingId: string, actionId: string, text: string): Promise<ProjectMeetings>
    removeAction(key: string, meetingId: string, actionId: string): Promise<ProjectMeetings>
    addWarning(key: string, transcriptId: string, text: string): Promise<ProjectMeetings>
    findWarnings(key: string, meetingId: string, transcriptId: string): Promise<ProjectMeetings>
    updateWarning(key: string, warningId: string, text: string): Promise<ProjectMeetings>
    removeWarning(key: string, warningId: string): Promise<ProjectMeetings>
    resolveWarning(
      key: string,
      warningId: string,
      patch: { resolved: boolean; comment: string },
    ): Promise<ProjectMeetings>
  }
  contacts: {
    save(input: ContactSaveInput): Promise<Contact>
    remove(id: string): Promise<void>
    importFile(fileName: string, text: string): Promise<ContactImportResult>
    /** Applica un'operazione alla selezione; restituisce quanti contatti sono cambiati. */
    bulk(input: ContactBulkInput): Promise<number>
  }
  mail: {
    /** Prova posta in arrivo e in uscita con i dati del form, senza salvare. */
    test(input: MailAccountInput & { password: string }): Promise<MailTestResult>
    /** Crea o aggiorna una casella; la password (se data) si cifra, altrimenti resta quella salvata. */
    accountSave(input: MailAccountInput & { password: string | null }): Promise<MailAccount>
    accountRemove(id: string): Promise<void>
    /** Scarica le ultime email della posta in arrivo, in sola lettura. */
    fetch(accountId: string): Promise<{ added: number; checked: number; removed: number }>
    /** Apre la finestra di scelta e importa i file .eml selezionati. */
    /** Crea un task, una nota o un documento dall'email e la collega, con gli allegati; `missing` = file non scaricati. */
    report(
      messageId: string,
      kind: ReportKind,
      edited?: { title: string; content: string },
    ): Promise<{ kind: ReportKind; id: string; missing: string[] }>
    trash(messageId: string, trashed: boolean): Promise<void>
    /** Segna un'email in arrivo come vista. */
    seen(messageId: string): Promise<void>
    /** Invia dalla casella scelta: va chiamata solo dopo la conferma dell'utente. */
    send(input: MailSendInput): Promise<{ messageId: string }>
    /** Cosa partirebbe verso l'AI per una risposta (con o senza oscuramento), prima di inviare. */
    replyContext(input: MailReplyInput): Promise<MailReplyContext>
    /** Bozza di risposta dall'AI: non invia nulla. */
    replyDraft(input: MailReplyInput): Promise<MailReplyDraft>
    /** Riassume con l'AI la conversazione dell'email (dati personali oscurati) e crea un documento. */
    summarize(messageId: string): Promise<{ id: string; count: number }>
    /** Elimina per sempre un'email già nel cestino dell'app. */
    purge(messageId: string): Promise<void>
    /** Scarica un allegato dell'email sul server e lo salva tra gli allegati dell'app; ritorna l'id. */
    downloadAttachment(messageId: string, index: number): Promise<string>
    /** Salva un allegato dell'email in un file scelto dall'utente; false se annulla. */
    saveAttachmentAs(messageId: string, index: number): Promise<boolean>
    /** Mostra una notifica di Windows sulla posta (nuove email). */
    notify(body: string): Promise<void>
  }
  prompts: {
    list(): Promise<Prompt[]>
    save(prompt: Prompt): Promise<Prompt>
    remove(id: string): Promise<void>
    /** Primo passo del generatore: domande di chiarimento oppure il prompt. */
    generate(input: { kind: PromptKind; goal: string }): Promise<PromptStep>
    /** Con le risposte alle domande, il prompt finale. */
    answer(input: {
      kind: PromptKind
      goal: string
      questions: string[]
      answers: string[]
    }): Promise<PromptStep>
    /** Prova sul posto con il modello delle impostazioni: non salva nulla. */
    run(input: { text: string }): Promise<PromptRunResult>
    improve(input: { text: string; feedback: string }): Promise<{ text: string; variables: string[] }>
    /** Controllo con AI: voto e consigli, non cambia nulla. */
    check(input: { kind: PromptKind; text: string }): Promise<PromptCheckResult>
    /** Riscrittura da capo, con i consigli del controllo se ci sono: proposta da applicare. */
    regenerate(input: {
      kind: PromptKind
      text: string
      advice: string[]
    }): Promise<{ text: string; variables: string[] }>
    /** Testo di un proprio dato (oscurato) o diff di una repo, da inserire in una variabile. */
    context(input: {
      source: PromptContextSource
      text?: string
      repoId?: string
    }): Promise<PromptContextResult>
  }
  snippets: {
    list(): Promise<Snippet[]>
    save(snippet: Snippet): Promise<Snippet>
    /** Eliminazione definitiva (dal cestino). */
    remove(id: string): Promise<void>
    /** Esegue il codice con Node; l'output arriva in diretta da `onOutput`, il risultato alla fine. */
    /** `timeoutSec`: uno di `SNIPPET_TIMEOUTS` (0 = nessun limite); altrimenti 30 s. */
    run(runId: string, code: string, timeoutSec?: number): Promise<SnippetRunResult>
    stop(runId: string): Promise<void>
    onOutput(listener: (event: SnippetOutputEvent) => void): () => void
  }
  archive: {
    pickFolder(title: string): Promise<string | null>
    pickZip(): Promise<string | null>
    pickSaveZip(defaultName: string, folder?: string): Promise<string | null>
    listFolder(dir: string): Promise<FolderEntry[]>
    /** Sceglie file o cartelle dentro `sourceDir` e ne restituisce il percorso relativo (con /). */
    pickRelative(sourceDir: string, kind: 'file' | 'folder'): Promise<string[]>
    /** Crea lo ZIP cifrato; la password generata è restituita una sola volta. */
    compress(request: CompressRequest): Promise<CompressResult>
    extract(request: ExtractRequest): Promise<ExtractResult>
    onProgress(listener: (info: ArchiveProgress) => void): () => void
  }
  git: {
    info(): Promise<GitInfo>
    /** Motore delle funzioni AI di Git: API o Claude Code (solo testo, nessuno strumento). */
    repos: {
      list(): Promise<GitRepo[]>
      /** Apre la scelta della cartella; null se annullata. */
      add(): Promise<GitRepo | null>
      /** Clona da un indirizzo in `parentDir/name` e salva la repo; l'avanzamento arriva da `onGitOutput`. */
      clone(request: CloneRequest): Promise<GitRepo>
      /** Crea la cartella, esegue `git init` e imposta autore e origin della sola repo. */
      init(request: InitRequest): Promise<InitResult>
      /** La cartella è una repo git (anche sottocartella)? */
      folderProbe(dir: string): Promise<{ folder: string; isRepo: boolean }>
      /** `git init` nella cartella di lavoro e la salva nell'elenco. */
      folderInit(dir: string): Promise<GitRepo>
      /** La repo ha un remoto «origin»? */
      hasOrigin(id: string): Promise<boolean>
      /** Collega il remoto «origin» alla repo (nessun invio). */
      addOrigin(id: string, url: string): Promise<void>
      /** Nome ed email globali di git, se impostati. */
      globalIdentity(): Promise<{ name: string; email: string }>
      /** Nome ed email di git visti dalla repo: globali e solo della repo. */
      identity(id: string): Promise<import('./git-identity').RepoIdentity>
      /** Imposta nome ed email per tutte le repo (`global`) o solo per questa (`local`). */
      setIdentity(
        id: string,
        input: import('./git-identity').IdentityInput,
      ): Promise<import('./git-identity').RepoIdentity>
      relink(id: string): Promise<GitRepo | null>
      update(repo: GitRepo): Promise<GitRepo>
      /** Segna righe sospette come falsi positivi (impronte delle segnalazioni). */
      allowSecrets(id: string, marks: string[]): Promise<GitRepo>
      clearAllowedSecrets(id: string): Promise<GitRepo>
      remove(id: string): Promise<void>
      /** Segna la repo come ultima usata. */
      open(id: string): Promise<GitRepo>
      /** Apre la cartella nell'Esplora risorse. */
      reveal(id: string): Promise<void>
      /** README della radice della repo, null se non c'è. */
      readme(id: string): Promise<RepoReadme | null>
      /** Apre un terminale nella cartella della repo. */
      openTerminal(id: string): Promise<void>
      /** Apre la cartella della repo in VS Code. */
      openVscode(id: string): Promise<void>
      /** Apre una cartella qualsiasi (IDE) in VS Code. */
      openVscodeFolder(dir: string): Promise<void>
      /** Mostra in Esplora file una cartella qualsiasi (IDE, Claude, Terminale). */
      revealFolder(dir: string): Promise<void>
    }
    status(id: string): Promise<GitStatus>
    log(id: string, query: LogQuery): Promise<GitLogPage>
    show(id: string, hash: string): Promise<CommitDetail>
    branches(id: string): Promise<string[]>
    fileDiff(id: string, request: FileDiffRequest): Promise<FileDiff>
    /** Mette in stage i file indicati; `null` = tutti. */
    stage(id: string, paths: string[] | null): Promise<void>
    /** Toglie dallo stage i file indicati; `null` = tutti. */
    unstage(id: string, paths: string[] | null): Promise<void>
    /** Scarta le modifiche non in stage (elimina i file non tracciati): irreversibile. */
    discard(id: string, paths: string[]): Promise<void>
    /** Scarta un solo blocco (per indice) delle modifiche non in stage di un file. */
    discardHunk(id: string, path: string, index: number): Promise<void>
    /** Sceglie un file di patch nella finestra e lo legge; null se annullato. */
    patchPick(): Promise<{ name: string; text: string } | null>
    /** Anteprima di una patch: file cambiati e se si applica. Non modifica nulla. */
    patchPreview(id: string, text: string, stage: boolean): Promise<PatchPreview>
    /** Applica la patch alla repo; con `stage` anche in stage. */
    patchApply(id: string, text: string, stage: boolean): Promise<PatchFile[]>
    commit(id: string, input: CommitInput): Promise<CommitOutcome>
    /** Interrompe un'operazione (commit, push, hook) con il suo `runId`: ferma i comandi in corso. */
    cancelRun(runId: string): Promise<void>
    commitOps: {
      cherryPick(id: string, hash: string): Promise<{ message: string; conflicts: boolean }>
      revert(id: string, hash: string): Promise<{ message: string; conflicts: boolean }>
    }
    sync: {
      fetch(id: string, runId: string): Promise<SyncOutcome>
      pull(id: string, input: PullInput): Promise<SyncOutcome>
      push(id: string, input: PushInput): Promise<SyncOutcome>
    }
    branch: {
      list(id: string): Promise<BranchInfo[]>
      create(id: string, input: BranchCreateInput): Promise<string>
      switch(id: string, input: SwitchInput): Promise<SwitchOutcome>
      rename(id: string, from: string, to: string): Promise<void>
      mergePreview(id: string, source: string): Promise<MergePreview>
      merge(id: string, input: MergeInput): Promise<MergeOutcome>
      mergeAbort(id: string): Promise<void>
      /** Merge locale guidato: anteprima senza toccare nulla. */
      localMergePreview(id: string, source: string, target: string): Promise<LocalMergePreview>
      /** Passa alla destinazione, unisce, e a scelta pubblica, elimina il ramo e torna indietro. */
      localMerge(id: string, input: LocalMergeInput): Promise<LocalMergeOutcome>
      remove(id: string, name: string, force: boolean): Promise<void>
      removeRemote(id: string, remote: string, name: string, runId: string): Promise<void>
    }
    stash: {
      list(id: string): Promise<StashEntry[]>
      push(id: string, input: StashPushInput): Promise<string>
      apply(id: string, index: number): Promise<StashOutcome>
      pop(id: string, index: number): Promise<StashOutcome>
      drop(id: string, index: number): Promise<void>
      show(id: string, index: number): Promise<{ patch: string; truncated: boolean }>
      branch(id: string, index: number, name: string): Promise<void>
    }
    commitAi: {
      /** Cosa verrebbe inviato all'AI (file inclusi/esclusi, segreti sospetti, stima token). */
      preview(id: string, excludePaths: string[]): Promise<CommitAiPreview>
      /** Messaggio di commit proposto per le modifiche in stage. */
      suggest(id: string, excludePaths: string[]): Promise<CommitSuggestion>
    }
    github: {
      /** Senza rete: remote GitHub della repo e stato del token. */
      state(id: string): Promise<{ remote: GithubRemote | null; token: GithubTokenStatus }>
      token: {
        status(): Promise<GithubTokenStatus>
        /** Verifica il token con GitHub e lo salva cifrato. */
        save(token: string): Promise<GithubTokenStatus>
        clear(): Promise<GithubTokenStatus>
      }
      /** Apre nel browser una pagina di github.com. */
      open(url: string): Promise<void>
      /** Crea una repo vuota nell'account del token (nessuna cartella toccata). */
      createRepo(input: GithubRepoCreateInput): Promise<GithubCreatedRepo>
      repoInfo(id: string): Promise<GithubRepoInfo>
      meta(id: string): Promise<GithubMeta>
      pulls: {
        list(id: string, state: 'open' | 'closed' | 'all', page: number): Promise<GithubPage<GithubPull>>
        preview(id: string, base: string, excludePaths: string[]): Promise<PrPreview>
        draft(id: string, base: string, excludePaths: string[]): Promise<PrDraft>
        create(id: string, input: PullCreateInput): Promise<PullCreateResult>
        /** La PR aperta del ramo corrente, o null. Non scrive nulla. */
        forBranch(id: string): Promise<GithubPull | null>
        /** Sostituisce gli assegnatari di una PR con quelli scelti tra i collaboratori. */
        setAssignees(id: string, number: number, assignees: string[]): Promise<void>
        /** Dettaglio per la review: file con diff e commenti sulle righe. */
        review(id: string, number: number): Promise<PrReviewDetail>
        /** Invia la review (commenti in sospeso + commenta / approva / richiedi modifiche). */
        submitReview(id: string, input: ReviewSubmitInput, headSha: string): Promise<void>
        /** Risponde a una conversazione di commenti. */
        reply(id: string, number: number, commentId: number, body: string): Promise<PrReviewComment>
      }
      issues: {
        list(id: string, filter: IssueFilter): Promise<GithubPage<GithubIssue>>
        get(id: string, number: number): Promise<{ issue: GithubIssue; comments: GithubComment[] }>
        create(id: string, input: IssueCreateInput): Promise<GithubIssue>
        setState(
          id: string,
          number: number,
          state: 'open' | 'completed' | 'not_planned',
        ): Promise<GithubIssue>
        comment(id: string, number: number, body: string): Promise<GithubComment>
        draft(id: string, text: string): Promise<IssueDraft>
      }
      actions: {
        workflows(id: string): Promise<ActionsWorkflow[]>
        runs(id: string, query: RunsQuery): Promise<{ items: ActionsRun[]; hasMore: boolean }>
        jobs(id: string, runId: number): Promise<ActionsJob[]>
        /** Log di un job concluso, già ripulito. */
        log(id: string, jobId: number): Promise<JobLog>
        control(id: string, runId: number, action: RunControl): Promise<void>
        /** Cosa partirebbe verso l'AI per spiegare un job. */
        explainPreview(id: string, input: ExplainInput): Promise<ExplainPreview>
        explain(id: string, input: ExplainInput): Promise<Diagnosis>
        /** Diagnosi già salvata per il job, senza richiamare l'AI. */
        diagnosis(id: string, jobId: number): Promise<JobDiagnosisRecord | null>
        /** Avvio manuale (`workflow_dispatch`). */
        dispatch(id: string, request: DispatchRequest): Promise<void>
      }
      releases: {
        list(id: string, page: number): Promise<GithubPage<GithubRelease>>
        create(id: string, input: ReleaseInput): Promise<GithubRelease>
        update(id: string, input: ReleaseUpdateInput): Promise<GithubRelease>
        /** Elimina la release su GitHub; il tag resta. */
        remove(id: string, releaseId: number): Promise<void>
        /** Note generate da GitHub tra due tag (previousTag vuoto = ultima release). */
        generateNotes(
          id: string,
          input: { tag: string; previousTag: string; target: string },
        ): Promise<{ name: string; body: string }>
        /** Riscrive le note per chi usa il prodotto (all'AI va solo il testo delle note). */
        rewrite(id: string, name: string, body: string): Promise<string>
      }
    }
    workflows: {
      /** Nomi dei file in `.github/workflows`. */
      list(id: string): Promise<string[]>
      read(id: string, name: string): Promise<string | null>
      /** Crea (`expected` null) o salva; se il file è cambiato su disco rifiuta. */
      save(id: string, name: string, content: string, expected: string | null): Promise<void>
      /** Scrive o modifica un workflow con l'AI; non salva. */
      generate(id: string, input: WorkflowAiInput): Promise<WorkflowDraft>
    }
    env: {
      /** File .env della radice, più quelli consueti ancora da creare. */
      list(id: string): Promise<EnvFileInfo[]>
      /** Testo del file (a capo `\n`); null se non esiste. */
      read(id: string, name: string): Promise<string | null>
      /** Crea (`expected` null) o salva; se il file è cambiato su disco rifiuta. */
      save(id: string, name: string, content: string, expected: string | null): Promise<void>
      /** Aggiunge a .gitignore la regola per quel file. */
      ignore(id: string, name: string): Promise<void>
    }
    ignore: {
      info(id: string): Promise<IgnoreInfo>
      save(id: string, content: string, expected: string | null): Promise<void>
      /** Toglie dall'indice file tracciati ma ignorati; restano su disco. */
      untrack(id: string, paths: string[]): Promise<void>
      check(id: string, path: string): Promise<IgnoreCheck>
    }
    packages: {
      /** Gestore, dipendenze e package.json della repo. */
      info(id: string): Promise<PackagesInfo>
      /** Salva il package.json; `expected` è il testo di partenza (se il file è cambiato rifiuta). */
      save(id: string, content: string, expected: string): Promise<void>
      /** Installa, aggiunge o rimuove; l'output arriva da `onGitOutput` (hookId `packages`). */
      run(id: string, runId: string, action: PackageAction): Promise<PackagesRunResult>
      stop(id: string): Promise<void>
      /** Avvia uno script del package.json in un terminale; `args` sono i flag extra (testo, validato dal main). */
      script(
        id: string,
        name: string,
        args: string,
        terminal: { id: string; cols: number; rows: number },
      ): Promise<void>
      /** Pacchetti con una versione più recente (solo lettura; npm o pnpm). */
      outdated(id: string): Promise<PackagesOutdated>
      /** Valutazione AI di un aggiornamento: impegno, rischi per la repo e passi. */
      updateAssessment(id: string, pkg: OutdatedPackage): Promise<UpdateAssessment>
    }
    audit: {
      /** Audit delle dipendenze col gestore rilevato dal lockfile (serve la rete). */
      run(id: string): Promise<{
        report: AuditReport
        lockfile: string
        fixAvailable: boolean
      }>
      /** Correzione automatica (con `force` anche salti di versione maggiore); l'output arriva da `onGitOutput` (hookId `audit`). */
      fix(
        id: string,
        runId: string,
        force?: boolean,
      ): Promise<{
        before: AuditReport
        after: AuditReport | null
        ok: boolean
        note: string
      }>
      /** Guida alla migrazione scritta dall'AI (all'AI vanno solo il pacchetto e le righe che lo importano). */
      migrate(
        id: string,
        input: {
          name: string
          from: string
          to: string
          title: string
          direct: boolean | null
        },
      ): Promise<{ guide: string; usages: number }>
    }
    claude: {
      /** File di Claude (.claude/, CLAUDE.md) e di pianificazione presenti nella repo. */
      list(id: string): Promise<ClaudeFileInfo[]>
      read(id: string, kind: ClaudeKind, name: string): Promise<ClaudeFileData>
      save(id: string, input: { kind: ClaudeKind; name: string; content: string }): Promise<ClaudeSaveResult>
      /** Elimina un file di Claude (non di pianificazione); id «user» = configurazione generale. */
      delete(id: string, input: { kind: ClaudeKind; name: string }): Promise<{ path: string }>
      /** Cosa partirebbe verso l'AI (senza chiamarla). */
      preview(id: string): Promise<ClaudeContextPreview>
      generate(
        id: string,
        input: {
          kind: ClaudeKind
          name: string
          request: string
        },
      ): Promise<ClaudeGenerated>
      /** Script in ~/.claude/hooks e .claude/hooks della repo (id «user» = solo i generali). */
      hookScripts(id: string): Promise<HookScript[]>
      /** Server MCP proposti dall'AI (solo repo). */
      mcpAi(id: string, input: { request: string; current: string }): Promise<McpAiResult>
      /** Apre ~/.claude in Esplora file. */
      revealUser(): Promise<string>
      /** Regole di permesso proposte dall'AI (id «user» = configurazione generale). */
      permissionsAi(id: string, input: { request: string; current: string }): Promise<PermissionsAiResult>
    }
    release: {
      /** Tag della repo; con `remote` controlla anche quali sono su origin. */
      tags(id: string, remote: boolean): Promise<TagInfo[]>
      createTag(id: string, input: TagCreateInput): Promise<TagCreateResult>
      deleteTag(id: string, name: string, remote: boolean): Promise<void>
      /** Pubblica un tag, o tutti con `null`. */
      pushTag(id: string, name: string | null): Promise<string>
      context(id: string): Promise<ReleaseContext>
      aiPreview(id: string, excludePaths: string[]): Promise<ReleaseAiPreview>
      notes(
        id: string,
        input: { version: string; excludePaths: string[] },
      ): Promise<ReleaseNotes & { message: string }>
      /** Versione e messaggio del tag proposti dall'AI dai messaggi dei commit (nessun diff). */
      aiVersion(id: string): Promise<AiVersion>
      changelogInfo(id: string, version: string): Promise<ChangelogPreview>
      /** Un passo del rilascio: changelog, tag o push. */
      step(id: string, input: ReleaseStepInput): Promise<ReleaseStepResult>
    }
    rebase: {
      /** Commit da riscrivere (dal più vecchio), con ramo, base e avvisi. */
      list(id: string, range: RebaseRange): Promise<RebaseList>
      /** Cosa verrebbe inviato all'AI per proporre il piano. */
      aiPreview(id: string, range: RebaseRange, excludePaths: string[]): Promise<RebaseAiPreview>
      /** Piano proposto dall'AI (da modificare prima di eseguirlo). */
      propose(id: string, range: RebaseRange, excludePaths: string[]): Promise<ParsedRebasePlan>
      /** Anteprima di «Rebase su un ramo»: commit da riapplicare, quanto è indietro, avvisi. */
      ontoPreview(id: string, base: string): Promise<RebaseOntoPreview>
      /** Sposta il ramo corrente sopra la base (come «Rebase current branch» di GitHub Desktop). */
      onto(id: string, input: RebaseOntoInput): Promise<RebaseOutcome>
      /** Esegue il piano: backup ref, poi rebase. Può fermarsi su un conflitto. */
      start(id: string, input: RebaseStartInput): Promise<RebaseOutcome>
      state(id: string): Promise<RebaseState>
      continue(id: string): Promise<RebaseOutcome>
      skip(id: string): Promise<RebaseOutcome>
      abort(id: string): Promise<RebaseOutcome>
      /** Apre un file in conflitto col programma predefinito. */
      openFile(id: string, path: string): Promise<void>
    }
    review: {
      /** Cosa verrebbe inviato all'AI per la revisione (file, segreti, gruppi, token). */
      preview(id: string, scope: ReviewScope, options: ReviewOptions): Promise<ReviewPreview>
      /** Revisione del codice sull'ambito scelto. */
      run(id: string, scope: ReviewScope, options: ReviewOptions): Promise<ReviewResult>
    }
    hooks: {
      save(id: string, hooks: GitHooks): Promise<GitRepo>
      /** Approva i comandi attuali degli hook. */
      trust(id: string): Promise<GitRepo>
      test(id: string, stage: HookStage, runId: string): Promise<HookRun>
    }
  }
  sql: {
    connections: {
      list(): Promise<SqlConnection[]>
      save(connection: SqlConnection): Promise<SqlConnection>
      remove(id: string): Promise<void>
    }
    queries: {
      list(): Promise<SqlQuery[]>
      save(query: SqlQuery): Promise<SqlQuery>
      remove(id: string): Promise<void>
    }
    csv: {
      list(): Promise<SqlCsvFile[]>
      /** Apre la scelta file e aggiunge i CSV scelti; restituisce quelli aggiunti. */
      add(): Promise<SqlCsvFile[]>
      save(file: SqlCsvFile): Promise<SqlCsvFile>
      remove(id: string): Promise<void>
    }
    /** Scelta del file SQLite; null se annullata. */
    pickDbFile(): Promise<string | null>
    /** Esegue una sola istruzione su `csv` o su una connessione. Le scritture richiedono `allowWrite`. */
    run(sourceId: string, sql: string, allowWrite: boolean): Promise<SqlResult>
    /** Strumenti → JSON: sola lettura sulla tabella `json` ricavata dal testo (e dal percorso). */
    runJson(json: string, path: string, sql: string): Promise<SqlResult>
    schema(sourceId: string): Promise<SqlSchemaTable[]>
    test(connection: SqlConnection): Promise<void>
  }
  timers: {
    list(): Promise<CountdownTimer[]>
    save(timer: CountdownTimer): Promise<CountdownTimer>
    remove(id: string): Promise<void>
  }
  /** Cronologia degli appunti (Strumenti → Cronologia appunti), solo su questo computer. */
  clipboardHistory: {
    list(query: string): Promise<ClipHistory>
    copy(id: string): Promise<void>
    remove(id: string): Promise<void>
    pin(id: string): Promise<void>
    clear(): Promise<void>
    setPrefs(prefs: Partial<Pick<ClipHistory, 'paused' | 'ignorePasswords' | 'max'>>): Promise<ClipHistory>
  }
  /** Analisi con il cliente (sezione Stime). */
  /** Report salvati della retrospettiva (istantanee, eliminazione definitiva). */
  retroReports: {
    list(): Promise<RetroReport[]>
    save(report: RetroReport): Promise<RetroReport>
    remove(id: string): Promise<void>
  }
  analyses: {
    list(): Promise<ClientAnalysisRecord[]>
    save(analysis: ClientAnalysisRecord): Promise<ClientAnalysisRecord>
    remove(id: string): Promise<void>
  }
  diagrams: {
    list(): Promise<Diagram[]>
    save(diagram: Diagram): Promise<Diagram>
    remove(id: string): Promise<void>
    ai(input: DiagramAiInput): Promise<DiagramDraft>
  }
  /** Markdown nella cartella di lavoro: solo l'elenco (il testo si legge e salva con `ide`). */
  repoDocs: {
    list(root: string): Promise<RepoDoc[]>
  }
  /** Presentazioni da Markdown: finestre pubblico/presentatore, commenti e AI sul file. */
  slides: {
    /** Apre pubblico (schermo secondario se c'è) e presentatore; ritorna la sessione. */
    start(root: string, rel: string, index: number): Promise<SlideSessionState>
    state(sessionId: string): Promise<SlideSessionState>
    /** Sposta tutte le finestre della sessione sulla slide `index`. */
    go(sessionId: string, index: number): Promise<void>
    end(sessionId: string): Promise<void>
    /** Finestra dei commenti per un file: sessione dedicata (`state` dà cartella e file). */
    openComments(root: string, rel: string): Promise<SlideSessionState>
    ai(request: SlideAiRequest): Promise<SlideAiResult>
    commentList(root: string, rel: string): Promise<SlideComment[]>
    commentSave(root: string, rel: string, comment: SlideCommentInput): Promise<SlideComment[]>
    commentResolve(root: string, rel: string, id: string, resolved: boolean): Promise<SlideComment[]>
    commentRemove(root: string, rel: string, id: string): Promise<SlideComment[]>
  }
  /** Accesso remoto dalla rete locale (Strumenti → Accesso remoto). */
  remote: {
    state(): Promise<RemoteState>
    start(input: RemoteStartInput): Promise<RemoteState>
    stop(): Promise<RemoteState>
    /** Scollega un dispositivo e genera un nuovo token (nuovo QR code per tutti). */
    revoke(ip: string): Promise<RemoteState>
    /** File nella cartella di scambio (ricevuti dal dispositivo o messi a disposizione dal PC). */
    files(): Promise<RemoteFile[]>
    /** Testo di un file .txt ricevuto dal dispositivo (per «Copia testo»). */
    readText(name: string): Promise<string>
    /** Sceglie file dal PC e li copia nella cartella di scambio. */
    addFiles(): Promise<RemoteFile[]>
    removeFile(name: string): Promise<RemoteFile[]>
    openFolder(): Promise<void>
  }
  /** Musica (Strumenti → Musica): cartella scelta con i suoi MP3; i brani si ascoltano dal protocollo. */
  music: {
    /** Dialog per scegliere la cartella; null se annullato. */
    pickFolder(): Promise<string | null>
    list(folder: string): Promise<MusicLibrary>
  }
  /** Browser interno: siti fissati (cartella dati) e schede (WebContentsView nel main). */
  browser: {
    sites(): Promise<BrowserSite[]>
    saveSite(site: BrowserSite): Promise<BrowserSite>
    removeSite(id: string): Promise<void>
    /** Schede aperte in questa finestra. */
    tabs(): Promise<BrowserTabState[]>
    /** Apre una scheda (nascosta) e ne ritorna l'id; null se l'indirizzo non è http/https. */
    open(url: string, siteId: string | null): Promise<string | null>
    /** Mostra la scheda nel rettangolo dato; id null nasconde tutte le schede. */
    show(id: string | null, bounds: BrowserBounds | null): Promise<void>
    navigate(id: string, url: string): Promise<boolean>
    control(id: string, action: TabAction): Promise<void>
    close(id: string): Promise<void>
    /** Cancella cookie, cache e dati dei siti del browser interno. */
    clearData(): Promise<void>
    /** Preferiti: elenco a parte, non vanno nella sidebar (`browserbookmarks/`). */
    bookmarks(): Promise<BrowserSite[]>
    saveBookmark(bookmark: BrowserSite): Promise<BrowserSite>
    removeBookmark(id: string): Promise<void>
    /** Cronologia (`browser-history.json`), dalla visita più recente. */
    history(): Promise<HistoryEntry[]>
    removeHistory(id: string): Promise<HistoryEntry[]>
    clearHistory(): Promise<HistoryEntry[]>
    /** Cosa partirebbe per l'AI dalla scheda (senza chiamarla). */
    aiPreview(tabId: string): Promise<BrowserPagePreview>
    /** Domanda o riassunto sulla pagina della scheda (testo letto e oscurato nel main). */
    ai(request: BrowserAiRequest): Promise<BrowserAiResult>
    /** Salva un riassunto come documento (tag `browser`); ritorna il titolo. */
    aiSave(title: string, url: string, text: string): Promise<string>
    /** Siti con microfono/webcam consentiti o bloccati (userData). */
    mediaPermissions(): Promise<MediaPermission[]>
    removeMediaPermission(origin: string): Promise<MediaPermission[]>
    onTab(listener: (tab: BrowserTabState) => void): () => void
    /** Scheda aperta dal sito (link target=_blank). */
    onOpened(listener: (id: string) => void): () => void
  }
  /** Google Calendar in sola importazione (indirizzi iCal segreti, mai esposti al renderer). */
  gcal: {
    state(): Promise<GcalState>
    events(): Promise<CalendarEvent[]>
    setOptions(enabled: boolean, intervalMinutes: number): Promise<GcalState>
    saveCalendar(input: GcalCalendarInput): Promise<GcalState>
    removeCalendar(id: string): Promise<GcalState>
    sync(): Promise<GcalSyncResult>
  }
  alarms: {
    list(): Promise<Alarm[]>
    save(alarm: Alarm): Promise<Alarm>
    remove(id: string): Promise<void>
    /** Mostra subito la notifica di questa sveglia (senza toccarne lo stato). */
    test(alarm: Alarm): Promise<void>
  }
  requests: {
    list(): Promise<ApiRequest[]>
    save(request: ApiRequest): Promise<ApiRequest>
    /** Eliminazione definitiva (dal cestino). */
    remove(id: string): Promise<void>
    /**
     * Invia la richiesta dal processo principale (niente CORS) e restituisce la risposta.
     * `environmentId` (facoltativo) sceglie l'environment per sostituire i segnaposto `{{nome}}`.
     */
    send(runId: string, request: ApiRequest, environmentId?: string | null): Promise<ApiResponse>
    cancel(runId: string): Promise<void>
  }
  apiCollections: {
    list(): Promise<ApiCollection[]>
    save(collection: ApiCollection): Promise<ApiCollection>
    /** Elimina la collezione; le sue richieste diventano «non assegnate». */
    remove(id: string): Promise<void>
  }
  apiMocks: {
    list(): Promise<ApiMock[]>
    save(mock: ApiMock): Promise<ApiMock>
    remove(id: string): Promise<void>
  }
  apiMockServer: {
    /** Stato del server dei mock e le ultime richieste ricevute. */
    state(): Promise<MockServerState>
    /** Avvia il server locale (solo 127.0.0.1) sulla porta indicata. */
    start(port: number): Promise<MockServerState>
    stop(): Promise<MockServerState>
    /** Svuota il registro delle richieste ricevute dai mock. */
    clearLog(): Promise<MockServerState>
  }
  apiResponses: {
    /** Ultime risposte salvate, una per richiesta (scritte dal processo principale quando si invia). */
    list(): Promise<ApiSavedResponse[]>
  }
  apiDocs: {
    /** Testi per la documentazione OpenAPI (riepilogo, descrizione, gruppo): solo nomi di campi, mai valori. */
    ai(ops: ApiDocsAiOp[]): Promise<Record<string, ApiDocNote>>
  }
  apiEnvironments: {
    list(): Promise<ApiEnvironment[]>
    save(environment: ApiEnvironment): Promise<ApiEnvironment>
    remove(id: string): Promise<void>
  }
  emails: {
    list(): Promise<EmailDraft[]>
    save(email: EmailDraft): Promise<EmailDraft>
    /** Eliminazione definitiva (dal cestino). */
    remove(id: string): Promise<void>
    /** Operazione AI (genera, rivedi, oggetto, titolo) con oscuramento dei dati personali. */
    ai(request: EmailAiRequest): Promise<EmailAiResult>
  }
  documents: {
    /** Riscrive o riassume un testo con l'AI (dati personali oscurati prima dell'invio). */
    ai(request: DocAiRequest): Promise<DocAiResult>
    list(): Promise<Doc[]>
    save(doc: Doc): Promise<Doc>
    /** Eliminazione definitiva (dal cestino). */
    remove(id: string): Promise<void>
    /** Crea o rinomina una cartella (solo organizzazione: nessun file sul disco). */
    folderSave(folder: DocFolder): Promise<DocFolder>
    /** Elimina una cartella: i suoi documenti restano, senza cartella. */
    folderRemove(id: string): Promise<void>
    /** Apre la scelta di uno o più file .md/.txt e ne restituisce il contenuto (max 2 MB ciascuno). */
    pickFiles(): Promise<ImportedFile[]>
    /** Chiede una cartella e vi scrive tutti i documenti (non cestinati) come file .md; null se annullato. */
    exportToFolder(): Promise<DocumentsExportResult | null>
    /** Chiede dove salvare e scrive il PDF dell'HTML del documento; percorso scelto o null se annullato. */
    exportPdf(html: string, title: string): Promise<string | null>
  }
  chat: {
    /** Elenco delle conversazioni, dalla più recente. */
    list(): Promise<ChatSummary[]>
    /** Una conversazione (file in chats/) con la stima del contesto. */
    load(id: string): Promise<ChatState>
    /** Nuova conversazione; se l'ultima è ancora vuota viene riusata. */
    create(): Promise<ChatState>
    /** Invia una domanda (o un comando /clear, /compact, /help) nella conversazione e la restituisce aggiornata. */
    send(id: string, text: string): Promise<ChatState>
    /** Quali dati dell'app entrano nel contesto di questa conversazione. */
    setSources(id: string, sources: ChatSources, picks: ChatPicks): Promise<ChatState>
    /** Sceglie uno o più PDF/Markdown da allegare; null se l'utente annulla la scelta. */
    attach(id: string): Promise<ChatState | null>
    /** Toglie un allegato dalla conversazione. */
    detach(id: string, attachmentId: string): Promise<ChatState>
    remove(id: string): Promise<void>
  }
  colorPicker: {
    /** Contagocce a tutto schermo: colore `#rrggbb` scelto, o null se annullato. */
    pick(): Promise<string | null>
    /** Solo per la finestra overlay: istantanea del suo schermo. */
    shot(): Promise<string | null>
    /** Solo per la finestra overlay: comunica il colore scelto (null = annullato). */
    done(hex: string | null): Promise<void>
  }
  capture: {
    /** Schermi collegati, per scegliere quale catturare. */
    screens(): Promise<CaptureScreen[]>
    /**
     * Cattura (le finestre di Dev Hub si nascondono un attimo) e salva i PNG tra gli allegati di `ownerId`.
     * Per «porzione» si sceglie il rettangolo sullo schermo sotto il puntatore; annullando la lista è vuota.
     */
    take(ownerId: string, mode: CaptureMode): Promise<Attachment[]>
    /** Solo per la finestra di selezione: istantanea (URL dati) e dimensioni reali in pixel. */
    shot(): Promise<{ url: string; width: number; height: number } | null>
    /** Solo per la finestra di selezione: rettangolo scelto in pixel dell'immagine, o null (annullato). */
    done(rect: CaptureRect | null): Promise<void>
  }
  sticky: {
    open(id: string): Promise<void>
    toggleCollapse(): Promise<boolean>
    isCollapsed(): Promise<boolean>
    /** Dal post-it: porta in primo piano la finestra principale e apre «trasforma in task». */
    convertToTask(id: string): Promise<void>
  }
  updates: {
    /** Cerca una nuova versione tra le release GitHub; se c'è la scarica e chiede se riavviare. */
    check(): Promise<UpdateCheckResult>
  }
  quick: {
    saveNote(text: string): Promise<void>
    saveTask(title: string, description: string): Promise<void>
    /** Crea al volo uno snippet, una richiesta API, una bozza email o un documento e apre la sezione sul nuovo elemento. */
    create(input: QuickCreateInput): Promise<void>
    /** Apre l'assistente in una nuova conversazione e vi invia la domanda. */
    ask(text: string): Promise<void>
    /** Esegue una voce del menu rapido (nuova nota, documento, cattura, timer, apri una sezione…): stesso elenco dell'icona nell'area di notifica. */
    run(id: string): Promise<void>
    close(): Promise<void>
    open(): Promise<void>
  }
  docker: {
    /** Stato di Docker (solo CLI): disponibile o no, container, volumi e reti. */
    state(): Promise<DockerState>
    run(kind: DockerKind, action: DockerAction, ref: string): Promise<void>
    logs(ref: string): Promise<string>
    /** Nome del file compose della repo, null se manca. */
    composeFile(repoId: string): Promise<string | null>
    compose(repoId: string, action: ComposeAction): Promise<string>
    /** Elimina (ref = nome:tag o id), scarica o ripulisce le immagini inutilizzate. */
    image(action: 'remove' | 'pull' | 'prune', ref: string): Promise<string>
    /** Avvia un container in background da un'immagine; restituisce l'id breve. */
    runImage(input: import('./docker').RunImageInput): Promise<string>
    /** Shell (sh) dentro il container, nel terminale integrato. */
    exec(ref: string, terminal: { id: string; cols: number; rows: number }): Promise<void>
    /** Dockerfile o compose.yaml nella radice della repo; null se manca. */
    fileRead(repoId: string, kind: import('./docker-ai').DockerFileKind): Promise<string | null>
    /** Salva solo se su disco c'è ancora `expected` (null = il file non c'era). */
    fileSave(
      repoId: string,
      kind: import('./docker-ai').DockerFileKind,
      content: string,
      expected: string | null,
    ): Promise<void>
    fileAi(
      repoId: string,
      request: {
        kind: import('./docker-ai').DockerFileKind
        request: string
        current: string
      },
    ): Promise<import('./docker-ai').DockerAiResult>
  }
  nodeVersions: {
    /** Gestori di versioni di Node trovati (nvm, fnm) con le versioni installate. */
    state(): Promise<NodeVersionsState>
    available(manager: NodeManagerId): Promise<string[]>
    run(manager: NodeManagerId, action: NodeVersionAction, version: string): Promise<string>
    /** Windows: ricarica il PATH dal registro e restituisce lo stato aggiornato. */
    refreshPath(): Promise<NodeVersionsState>
    /** Installa pnpm e/o yarn con npm dentro una versione di Node già presente nel gestore. */
    installTools(manager: NodeManagerId, version: string, tools: NodeTool[]): Promise<string>
    /** Versioni di npm, pnpm e yarn dentro una versione di Node, con l'aggiornamento proposto (serve la rete). */
    toolStatus(manager: NodeManagerId, version: string): Promise<NodeToolStatus[]>
    /** Aggiorna npm, pnpm o yarn alla versione proposta da `toolStatus`. */
    updateTool(manager: NodeManagerId, version: string, name: NodeUpdatable, to: string): Promise<string>
  }
  terminal: {
    shells(): Promise<TerminalShell[]>
    start(input: TerminalStartInput): Promise<void>
    write(id: string, data: string): Promise<void>
    resize(id: string, cols: number, rows: number): Promise<void>
    stop(id: string): Promise<void>
    onData(listener: (event: TerminalData) => void): () => void
    onExit(listener: (event: TerminalExit) => void): () => void
  }
  planning: {
    inspect(folder: string): Promise<PlanningFolderInfo>
    /** Motore delle funzioni AI del Planning (requisiti, recap, documenti); non dell'esecuzione. */
    /** I planning (attivo e in archivio) di ogni cartella dell'elenco. */
    overview(folders: string[]): Promise<PlanningFolderOverview[]>
    /** Apre nell'esploratore la cartella `.devhub/planning` della cartella indicata. */
    reveal(folder: string): Promise<void>
    /** Un planning in archivio, in sola lettura. */
    archived(folder: string, file: string): Promise<PlanningSession>
    /** Elimina per sempre un planning in archivio. */
    /** `file` vuoto = il planning attivo `id`; altrimenti un file dell'archivio. */
    deleteArchived(folder: string, file: string, docs: DocName[], id?: string): Promise<void>
    /** I .md del planning presenti nella cartella (PLAN, TODO, ENDING, TESTING, BUGS). */
    rootDocs(folder: string, id: string, file?: string): Promise<DocName[]>
    /** Sceglie dei PDF e li allega ai requisiti (null se annullato). */
    attach(folder: string, id: string): Promise<PlanningSession | null>
    detach(folder: string, id: string, name: string): Promise<PlanningSession>
    /** L'AI legge gli allegati e scrive RECAP.md. */
    recap(folder: string, id: string): Promise<PlanningSession>
    /** Passo Contesto: l'app legge il progetto e scrive CONTEXT.md nella cartella del planning. */
    writeContext(folder: string, id: string): Promise<PlanningSession>
    /** «Scarta»: cancella nella repo i file creati dal planning (quelli modificati dopo restano). */
    discard(folder: string, id: string): Promise<{ removed: string[]; kept: string[] }>
    /** «Cancella tutto»: cancella per sempre la cartella `.devhub` della repo. */
    wipe(folder: string): Promise<void>
    /** Nel passo dei requisiti: l'AI valuta se i requisiti sono chiari e completi. */
    checkRequirements(folder: string, id: string): Promise<RequirementsCheck>
    /** Con `replace` la sessione già presente finisce in archivio. */
    start(folder: string, scenario: Scenario): Promise<PlanningSession>
    saveRequirements(folder: string, id: string, requirements: Requirements): Promise<PlanningSession>
    advance(folder: string, id: string): Promise<PlanningSession>
    back(folder: string, id: string, step: StepId): Promise<PlanningSession>
    setPaused(folder: string, id: string, paused: boolean): Promise<PlanningSession>
    /** Mette da parte un planning attivo (manuale): il file va in archivio. */
    archive(folder: string, id: string): Promise<void>
    /** Chiama l'AI; l'avanzamento arriva da `onProgress`. */
    generate(folder: string, id: string, request: GenerateRequest): Promise<GenerateResult>
    cancel(runId: string): Promise<void>
    saveDraft(folder: string, id: string, name: DocName, content: string): Promise<PlanningSession>
    saveAnswers(
      folder: string,
      id: string,
      answers: { id: string; answer: string }[],
    ): Promise<PlanningSession>
    /** Usa come bozza il file già presente nella cartella. */
    adopt(folder: string, id: string, name: DocName): Promise<PlanningSession>
    /** Scrive il documento nella cartella; senza `overwrite` non sostituisce un file diverso. */
    approve(folder: string, id: string, name: DocName, overwrite: boolean): Promise<ApproveResult>
    onProgress(listener: (progress: PlanningProgress) => void): () => void
    execution: {
      info(folder: string, id: string): Promise<ExecutionInfo>
      /** `branch` vuoto = si resta sul ramo corrente. */
      start(folder: string, id: string, branch: string): Promise<PlanningSession>
      setPauseEachTask(folder: string, id: string, value: boolean): Promise<PlanningSession>
      /** Esegue il prossimo task; l'avanzamento arriva da `onProgress`, si interrompe con `cancel`. */
      run(folder: string, id: string, runId: string): Promise<TaskOutcome>
      mark(folder: string, id: string, taskId: string, action: 'done' | 'skip'): Promise<PlanningSession>
      restore(folder: string, id: string, taskId: string, force: boolean): Promise<RestoreResult>
      diff(folder: string, id: string, taskId: string): Promise<TaskDiff[]>
      reload(folder: string, id: string): Promise<PlanningSession>
      bugs(folder: string, id: string): Promise<string>
      scripts(folder: string, id: string): Promise<ScriptsInfo>
      /** Approva gli script scelti, ciascuno con il comando mostrato. */
      setChecks(folder: string, id: string, checks: ApprovedScript[]): Promise<PlanningSession>
      /** Senza `taskId` è solo una prova. Uscita su `onProgress`, si interrompe con `cancel`. */
      check(folder: string, id: string, taskId: string, runId: string): Promise<CheckRun>
      fix(folder: string, id: string, taskId: string, runId: string): Promise<TaskOutcome>
      install(folder: string, id: string, installId: string, runId: string): Promise<InstallResult>
      rejectInstall(folder: string, id: string, installId: string): Promise<PlanningSession>
    }
    closing: {
      info(folder: string, id: string): Promise<ClosingInfo>
      /** L'utente conferma che i test sono andati bene. */
      validate(folder: string, id: string): Promise<PlanningSession>
      /** Aggiunge un bug e un task, e torna all'esecuzione. */
      reportProblem(folder: string, id: string, problem: string): Promise<PlanningSession>
      skip(folder: string, id: string, name: ContextDoc): Promise<PlanningSession>
      /** Archivia la sessione e toglie dalla cartella i .md scelti (ne resta una copia). */
      finish(folder: string, id: string, removeDocs: DocName[]): Promise<void>
    }
  }
  ide: {
    pickFolder(): Promise<string | null>
    /** Un livello della cartella `root` (percorso relativo `rel`, `''` = radice). */
    list(root: string, rel: string): Promise<IdeEntry[]>
    /** Crea un file vuoto o una cartella chiamata `name` dentro `parentRel`; ritorna il percorso creato. */
    create(root: string, parentRel: string, name: string, kind: 'file' | 'dir'): Promise<string>
    /** Rinomina nella stessa cartella; ritorna il nuovo percorso relativo. */
    rename(root: string, rel: string, name: string): Promise<string>
    /** Copia un file o una cartella dentro `toDirRel`; ritorna il percorso della copia. */
    copy(root: string, fromRel: string, toDirRel: string): Promise<string>
    /** Sposta nel cestino del sistema (mai cancellazione definitiva). */
    trash(root: string, rel: string): Promise<void>
    /** Elimina definitivamente un file (senza cestino). Irreversibile. */
    delete(root: string, rel: string): Promise<void>
    read(root: string, rel: string): Promise<string>
    /** Rifiuta se il file su disco non è più `expected`. */
    save(root: string, rel: string, content: string, expected: string): Promise<void>
    /** Script del package.json nella radice e gestore di pacchetti (vuoti se manca il file). */
    scripts(root: string): Promise<{ pm: string; scripts: PackageScript[] }>
    /** Avvia uno script nel terminale integrato; input e output come per `terminal`. */
    script(root: string, name: string, terminal: { id: string; cols: number; rows: number }): Promise<void>
    /** Propone la modifica del file aperto (API o Claude Code); non scrive nulla. */
    ai(input: IdeAiRequest): Promise<IdeEdit>
    /** Revisione del file aperto (scrittura, ottimizzazione, bug, sicurezza); non scrive nulla. */
    review(input: IdeAiRequest): Promise<IdeReview>
    aiCancel(): Promise<void>
    /** Cerca in tutti i file di testo della cartella (salta node_modules, .git, build…). */
    search(
      root: string,
      query: string,
      opts: SearchOptions,
    ): Promise<{ files: FileMatches[]; truncated: boolean }>
    /** Sostituisce nei file indicati; i file cambiati su disco nel frattempo vengono saltati. */
    replace(
      root: string,
      query: string,
      replacement: string,
      opts: SearchOptions,
      paths: string[],
    ): Promise<{ files: number; count: number; errors: string[] }>
    /** Claude Code utilizzabile senza shell (claude.exe su Windows). */
    claudeState(): Promise<{ installed: boolean; version: string }>
  }
  claudeCode: {
    state(): Promise<ClaudeCodeState>
    /** Progetti di ~/.claude/projects (sola lettura). */
    projects(): Promise<ClaudeProjectInfo[]>
    /** File di memoria di un progetto. */
    memory(projectId: string): Promise<ClaudeMemoryFile[]>
    /** Sessioni di un progetto, dalla più recente. */
    sessions(projectId: string): Promise<ClaudeSessionInfo[]>
    /** Trascrizione leggibile di una sessione. */
    session(projectId: string, sessionId: string): Promise<ClaudeSessionView>
    /** Elimina per sempre una sessione (file e cartella di supporto). */
    deleteSession(projectId: string, sessionId: string): Promise<void>
  }
  /** Finestra Traduci / Chiedi all'AI del tasto destro (niente viene salvato). */
  /** Da una richiesta a testo: SQL (sezione SQL) o JavaScript (sezione Codice). */
  textToCode: {
    sql(input: {
      prompt: string
      dialect: import('./text-to-code').SqlDialect
      schema: { name: string; columns: { name: string; type: string }[] }[]
    }): Promise<import('./text-to-code').GeneratedCode>
    code(input: { prompt: string; current: string }): Promise<import('./text-to-code').GeneratedCode>
  }
  /** Strumento Porte: processi in ascolto su localhost e terminazione. */
  ports: {
    list(): Promise<import('./ports').PortsSnapshot>
    kill(pid: number): Promise<void>
  }
  /** Finestra del menu del tasto destro. */
  contextMenu: {
    pick(action: import('./context-menu').ContextAction): Promise<void>
    close(): Promise<void>
    /** Il renderer comunica l'altezza del menu appena disegnato. */
    fit(height: number): Promise<void>
    onShow(listener: (items: import('./context-menu').ContextItem[]) => void): () => void
  }
  assist: {
    init(): Promise<{ kind: import('./assist').AssistKind; text: string }>
    run(
      req: Omit<import('./assist').AssistRequest, 'language'> & {
        language?: string
      },
    ): Promise<string>
  }
  nodePackages: {
    /** `npm install --global`; l'output arriva in diretta da `onOutput`, l'esito alla fine. */
    install(runId: string, spec: string): Promise<NodeInstallResult>
    /** Repo salvate in Git con una cartella node_modules nella radice. */
    modulesList(): Promise<import('./node-modules').NodeModulesEntry[]>
    modulesSize(repoId: string): Promise<import('./node-modules').FolderSize>
    /** Elimina per sempre node_modules della repo. */
    modulesRemove(repoId: string): Promise<void>
    stop(runId: string): Promise<void>
    onOutput(listener: (event: NodeInstallOutput) => void): () => void
  }
  onNotesChanged(listener: () => void): () => void
  /** Alla X della finestra: il renderer mostra il dialogo con le tre scelte. */
  onCloseRequest(listener: () => void): () => void
  /** La finestra è massimizzata (a tutta l'area di lavoro) o è tornata alle dimensioni normali. */
  onWindowMaximized(listener: (maximized: boolean) => void): () => void
  onDataDirChanged(listener: () => void): () => void
  /** Indice di una presentazione aperta: pubblico, presentatore e commenti lo ricevono. */
  onSlidesSync(listener: (state: SlideSessionState) => void): () => void
  onAiEngineChanged(listener: () => void): () => void
  onConvertNote(listener: (noteId: string) => void): () => void
  onAlarmsChanged(listener: () => void): () => void
  onMascotBubble(listener: (bubble: MascotBubble) => void): () => void
  onGcalChanged(listener: () => void): () => void
  onClipboardChanged(listener: () => void): () => void
  /** Barra di sistema: stato, esecuzione di un modulo, schermi disponibili. */
  bar: {
    state(): Promise<BarSettings>
    run(id: string): Promise<void>
    displays(): Promise<{ id: number; label: string; primary: boolean }[]>
  }
  /** Menu degli eventi di oggi, aperto dalla barra di sistema. */
  barEvents: {
    today(): Promise<TodayEvent[]>
    act(id: string): Promise<void>
    close(): Promise<void>
    /** Apre una sezione dell'app dal tasto di un menu della barra. */
    openSection(section: BarSection): Promise<void>
    /** Dove vanno le notifiche del robottino, come le mostra il menu «Notifiche». */
    notifyRoute(): Promise<NotifyRoute>
    setNotifyRoute(route: NotifyRoute): Promise<void>
    /** Altezza del menu, misurata dal suo contenuto: la finestra si adatta. */
    fit(height: number): Promise<void>
    /** Brano in riproduzione, pubblicato dalla finestra principale per il menu «Musica». */
    musicState(): Promise<BarMusicSnapshot>
    publishMusic(snapshot: BarMusicSnapshot): Promise<void>
    onMusic(listener: (snapshot: BarMusicSnapshot) => void): () => void
    /** Registrazione di una riunione in corso, per l'indicatore della barra. */
    recordingState(): Promise<RecordingSnapshot>
    publishRecording(snapshot: RecordingSnapshot): Promise<void>
    recordingCommand(command: RecordingCommand): Promise<void>
    onRecordingChanged(listener: (snapshot: RecordingSnapshot) => void): () => void
    /** Notifiche recenti dell'app, per il menu del robottino. */
    notices(): Promise<BarNotice[]>
    /** Cattura dal menu «Cattura»: una porzione dello schermo o tutti gli schermi. */
    capture(mode: BarCaptureKind): Promise<void>
    /** Apre il menu «Altre» con le icone della barra che non entrano nello schermo. */
    more(): Promise<void>
    /** Le icone raggruppate nel menu «Altre», con il nome da mostrare. */
    moreItems(): Promise<{ id: BarModuleId; label: string }[]>
    /** Apre Impostazioni alla sottosezione scelta dal menu del tasto «Impostazioni». */
    openSettings(category: SettingsCategory): Promise<void>
    /** Terminali aperti, pubblicati dalla finestra principale. */
    publishTerminals(terminals: BarTerminal[]): Promise<void>
    terminalsState(): Promise<BarTerminal[]>
    /** Porta alla sezione del terminale scelto dal menu del robottino. */
    openTerminal(terminal: BarTerminal): Promise<void>
    onTerminals(listener: (terminals: BarTerminal[]) => void): () => void
    /** Il menu della barra si è appena riaperto (il renderer rilegge i dati). */
    onOpen(listener: () => void): () => void
  }
  onRemoteChanged(listener: () => void): () => void
  /** Comando del menu dell'icona per il lettore musicale. */
  onMusicCommand(listener: (command: MusicCommand) => void): () => void
  /** Output in diretta dei comandi degli hook. */
  onGitOutput(listener: (event: GitOutputEvent) => void): () => void
  onQuickOpen(listener: (target: QuickOpenTarget) => void): () => void
  /** Comando dall'indicatore di registrazione della barra: ferma, o vai alla riunione. */
  onRecordingCommand(listener: (command: RecordingCommand) => void): () => void
}

export type { Estimate }
