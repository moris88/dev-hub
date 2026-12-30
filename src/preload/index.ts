import { isBarSectionView } from '@shared/bar-sections'
import type { BrowserTabState } from '@shared/browser'
import { type DesktopApi, IPC } from '@shared/ipc'
import type { MascotBubble } from '@shared/mascot'
import { isRecordingCommand, normalizeRecordingSnapshot } from '@shared/meeting-recording'
import { isMusicCommand } from '@shared/music'
import { isSettingsCategory } from '@shared/settings-categories'
import { contextBridge, ipcRenderer } from 'electron'

/** Task al volo inoltrati dalla cattura rapida: solo titolo e descrizione di tipo stringa. */
function isQuickTaskPayload(value: unknown): value is { title: string; description: string } {
  if (!value || typeof value !== 'object') return false
  const v = value as { title?: unknown; description?: unknown }
  return typeof v.title === 'string' && typeof v.description === 'string'
}

const invoke = <T>(channel: string, ...args: unknown[]): Promise<T> => ipcRenderer.invoke(channel, ...args)

const subscribe = <T = void>(channel: string, listener: (payload: T) => void) => {
  const handler = (_event: Electron.IpcRendererEvent, payload: T) => listener(payload)
  ipcRenderer.on(channel, handler)
  return () => {
    ipcRenderer.removeListener(channel, handler)
  }
}

// Espone solo le funzioni previste. Il renderer non ottiene ipcRenderer né Node.
const api: DesktopApi = {
  app: {
    getState: () => invoke(IPC.app.getState),
    closeChoice: (answer) => invoke(IPC.app.closeChoice, answer),
    pickDirectory: () => invoke(IPC.app.pickDirectory),
    setDataDir: (dir) => invoke(IPC.app.setDataDir, dir),
    openDataDir: () => invoke(IPC.app.openDataDir),
    deleteDataDir: () => invoke(IPC.app.deleteDataDir),
    setTitleBar: (color, symbols) => invoke(IPC.app.setTitleBar, color, symbols),
    windowControl: (action) => invoke(IPC.app.windowControl, action),
    notify: (title, body) => invoke(IPC.app.notify, title, body),
  },
  data: {
    loadAll: () => invoke(IPC.data.loadAll),
    writeCollection: (name, items) => invoke(IPC.data.writeCollection, name, items),
    saveSettings: (patch) => invoke(IPC.data.saveSettings, patch),
    saveWeek: (key, week) => invoke(IPC.data.saveWeek, key, week),
    deleteWeek: (key) => invoke(IPC.data.deleteWeek, key),
  },
  notes: {
    list: () => invoke(IPC.notes.list),
    save: (note) => invoke(IPC.notes.save, note),
    remove: (id) => invoke(IPC.notes.remove, id),
  },
  ai: {
    status: () => invoke(IPC.ai.status),
    engine: () => invoke(IPC.ai.engine),
    setEngine: (engine) => invoke(IPC.ai.setEngine, engine),
    tools: (kind, prompt) => invoke(IPC.ai.tools, kind, prompt),
    testKey: () => invoke(IPC.ai.testKey),
    models: () => invoke(IPC.ai.models),
    usage: () => invoke(IPC.ai.usage),
    resetUsage: () => invoke(IPC.ai.usageReset),
    estimate: (input) => invoke(IPC.ai.estimate, input),
    estimateTask: (input) => invoke(IPC.ai.estimateTask, input),
    rewriteTaskText: (input) => invoke(IPC.ai.rewriteTaskText, input),
    summarizeAnalysis: (markdown) => invoke(IPC.ai.summarizeAnalysis, markdown),
    refineEstimate: (input) => invoke(IPC.ai.refineEstimate, input),
    noteToTask: (input) => invoke(IPC.ai.noteToTask, input),
    retrospective: (input) => invoke(IPC.ai.retrospective, input),
    planWeek: (input) => invoke(IPC.ai.planWeek, input),
  },
  backup: {
    exportZip: () => invoke(IPC.backup.exportZip),
    importZip: () => invoke(IPC.backup.importZip),
  },
  attachments: {
    pick: (taskId) => invoke(IPC.attachments.pick, taskId),
    addData: (taskId, name, data) => invoke(IPC.attachments.addData, taskId, name, data),
    read: (taskId, id) => invoke(IPC.attachments.read, taskId, id),
    open: (taskId, id) => invoke(IPC.attachments.open, taskId, id),
    remove: (taskId, id) => invoke(IPC.attachments.remove, taskId, id),
    removeTask: (taskId) => invoke(IPC.attachments.removeTask, taskId),
    listAll: () => invoke(IPC.attachments.listAll),
    reveal: (ownerId, id) => invoke(IPC.attachments.reveal, ownerId, id),
    copy: (from, to, ids) => invoke(IPC.attachments.copy, from, to, ids),
  },
  files: {
    saveText: (defaultName, content, filterName, ext) =>
      invoke(IPC.files.saveText, defaultName, content, filterName, ext),
    openText: (filterName, exts) => invoke(IPC.files.openText, filterName, exts),
  },
  sticky: {
    open: (id) => invoke(IPC.sticky.open, id),
    toggleCollapse: () => invoke(IPC.sticky.toggleCollapse),
    isCollapsed: () => invoke(IPC.sticky.isCollapsed),
    convertToTask: (id) => invoke(IPC.sticky.convertToTask, id),
  },
  emails: {
    list: () => invoke(IPC.emails.list),
    save: (email) => invoke(IPC.emails.save, email),
    remove: (id) => invoke(IPC.emails.remove, id),
    ai: (request) => invoke(IPC.emails.ai, request),
  },
  archive: {
    pickFolder: (title) => invoke(IPC.archive.pickFolder, title),
    pickZip: () => invoke(IPC.archive.pickZip),
    pickSaveZip: (defaultName, folder) => invoke(IPC.archive.pickSaveZip, defaultName, folder),
    listFolder: (dir) => invoke(IPC.archive.listFolder, dir),
    pickRelative: (sourceDir, kind) => invoke(IPC.archive.pickRelative, sourceDir, kind),
    compress: (request) => invoke(IPC.archive.compress, request),
    extract: (request) => invoke(IPC.archive.extract, request),
    onProgress: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, info: unknown) => {
        const p = info as { processedBytes?: unknown; totalBytes?: unknown }
        if (typeof p?.processedBytes === 'number' && typeof p.totalBytes === 'number')
          listener({
            processedBytes: p.processedBytes,
            totalBytes: p.totalBytes,
          })
      }
      ipcRenderer.on(IPC.events.archiveProgress, handler)
      return () => {
        ipcRenderer.removeListener(IPC.events.archiveProgress, handler)
      }
    },
  },
  diagrams: {
    list: () => invoke(IPC.diagrams.list),
    save: (diagram) => invoke(IPC.diagrams.save, diagram),
    remove: (id) => invoke(IPC.diagrams.remove, id),
    ai: (input) => invoke(IPC.diagrams.ai, input),
  },
  timers: {
    list: () => invoke(IPC.timers.list),
    save: (timer) => invoke(IPC.timers.save, timer),
    remove: (id) => invoke(IPC.timers.remove, id),
  },
  clipboardHistory: {
    list: (query) => invoke(IPC.clipboardHistory.list, query),
    copy: (id) => invoke(IPC.clipboardHistory.copy, id),
    remove: (id) => invoke(IPC.clipboardHistory.remove, id),
    pin: (id) => invoke(IPC.clipboardHistory.pin, id),
    clear: () => invoke(IPC.clipboardHistory.clear),
    setPrefs: (prefs) => invoke(IPC.clipboardHistory.prefs, prefs),
  },
  repoDocs: {
    list: (root) => invoke(IPC.repoDocs.list, root),
  },
  slides: {
    start: (root, rel, index) => invoke(IPC.slides.start, root, rel, index),
    state: (id) => invoke(IPC.slides.state, id),
    go: (id, index) => invoke(IPC.slides.go, id, index),
    end: (id) => invoke(IPC.slides.end, id),
    openComments: (root, rel) => invoke(IPC.slides.openComments, root, rel),
    ai: (request) => invoke(IPC.slides.ai, request),
    commentList: (root, rel) => invoke(IPC.slides.commentList, root, rel),
    commentSave: (root, rel, input) => invoke(IPC.slides.commentSave, root, rel, input),
    commentResolve: (root, rel, id, resolved) => invoke(IPC.slides.commentResolve, root, rel, id, resolved),
    commentRemove: (root, rel, id) => invoke(IPC.slides.commentRemove, root, rel, id),
  },
  remote: {
    state: () => invoke(IPC.remote.state),
    start: (input) => invoke(IPC.remote.start, input),
    stop: () => invoke(IPC.remote.stop),
    revoke: (ip) => invoke(IPC.remote.revoke, ip),
    files: () => invoke(IPC.remote.files),
    readText: (name) => invoke(IPC.remote.readText, name),
    addFiles: () => invoke(IPC.remote.addFiles),
    removeFile: (name) => invoke(IPC.remote.removeFile, name),
    openFolder: () => invoke(IPC.remote.openFolder),
  },
  music: {
    pickFolder: () => invoke(IPC.music.pickFolder),
    list: (folder) => invoke(IPC.music.list, folder),
  },
  browser: {
    sites: () => invoke(IPC.browser.sites),
    saveSite: (site) => invoke(IPC.browser.saveSite, site),
    removeSite: (id) => invoke(IPC.browser.removeSite, id),
    tabs: () => invoke(IPC.browser.tabs),
    open: (url, siteId) => invoke(IPC.browser.open, url, siteId),
    show: (id, bounds) => invoke(IPC.browser.show, id, bounds),
    navigate: (id, url) => invoke(IPC.browser.navigate, id, url),
    control: (id, action) => invoke(IPC.browser.control, id, action),
    close: (id) => invoke(IPC.browser.close, id),
    clearData: () => invoke(IPC.browser.clearData),
    bookmarks: () => invoke(IPC.browser.bookmarks),
    saveBookmark: (bookmark) => invoke(IPC.browser.saveBookmark, bookmark),
    removeBookmark: (id) => invoke(IPC.browser.removeBookmark, id),
    history: () => invoke(IPC.browser.history),
    removeHistory: (id) => invoke(IPC.browser.removeHistory, id),
    clearHistory: () => invoke(IPC.browser.clearHistory),
    aiPreview: (tabId) => invoke(IPC.browser.aiPreview, tabId),
    ai: (request) => invoke(IPC.browser.ai, request),
    aiSave: (title, url, text) => invoke(IPC.browser.aiSave, title, url, text),
    mediaPermissions: () => invoke(IPC.browser.mediaPermissions),
    removeMediaPermission: (origin) => invoke(IPC.browser.removeMediaPermission, origin),
    onTab: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, payload: unknown) => {
        const o = payload as BrowserTabState | null
        if (o && typeof o.id === 'string' && typeof o.url === 'string') listener(o)
      }
      ipcRenderer.on(IPC.events.browserTab, handler)
      return () => {
        ipcRenderer.removeListener(IPC.events.browserTab, handler)
      }
    },
    onOpened: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, id: unknown) => {
        if (typeof id === 'string') listener(id)
      }
      ipcRenderer.on(IPC.events.browserOpened, handler)
      return () => {
        ipcRenderer.removeListener(IPC.events.browserOpened, handler)
      }
    },
  },
  gcal: {
    state: () => invoke(IPC.gcal.state),
    events: () => invoke(IPC.gcal.events),
    setOptions: (enabled, intervalMinutes) => invoke(IPC.gcal.setOptions, enabled, intervalMinutes),
    saveCalendar: (input) => invoke(IPC.gcal.saveCalendar, input),
    removeCalendar: (id) => invoke(IPC.gcal.removeCalendar, id),
    sync: () => invoke(IPC.gcal.sync),
  },
  alarms: {
    list: () => invoke(IPC.alarms.list),
    save: (alarm) => invoke(IPC.alarms.save, alarm),
    remove: (id) => invoke(IPC.alarms.remove, id),
    test: (alarm) => invoke(IPC.alarms.test, alarm),
  },
  git: {
    info: () => invoke(IPC.git.info),
    repos: {
      list: () => invoke(IPC.git.reposList),
      add: () => invoke(IPC.git.reposAdd),
      clone: (request) => invoke(IPC.git.reposClone, request),
      relink: (id) => invoke(IPC.git.reposRelink, id),
      update: (repo) => invoke(IPC.git.reposUpdate, repo),
      allowSecrets: (id, marks) => invoke(IPC.git.secretsAllow, id, marks),
      clearAllowedSecrets: (id) => invoke(IPC.git.secretsClear, id),
      remove: (id) => invoke(IPC.git.reposRemove, id),
      open: (id) => invoke(IPC.git.reposOpen, id),
      init: (request) => invoke(IPC.git.reposInit, request),
      folderProbe: (dir) => invoke(IPC.git.folderProbe, dir),
      folderInit: (dir) => invoke(IPC.git.folderInit, dir),
      hasOrigin: (id) => invoke(IPC.git.hasOrigin, id),
      addOrigin: (id, url) => invoke(IPC.git.addOrigin, id, url),
      globalIdentity: () => invoke(IPC.git.globalIdentity),
      identity: (id) => invoke(IPC.git.identityGet, id),
      setIdentity: (id, input) => invoke(IPC.git.identitySet, id, input),
      reveal: (id) => invoke(IPC.git.reposReveal, id),
      readme: (id) => invoke(IPC.git.reposReadme, id),
      openTerminal: (id) => invoke(IPC.git.reposTerminal, id),
      openVscode: (id) => invoke(IPC.git.reposVscode, id),
      openVscodeFolder: (dir) => invoke(IPC.git.ideVscode, dir),
      revealFolder: (dir) => invoke(IPC.git.ideReveal, dir),
    },
    status: (id) => invoke(IPC.git.status, id),
    log: (id, query) => invoke(IPC.git.log, id, query),
    show: (id, hash) => invoke(IPC.git.show, id, hash),
    branches: (id) => invoke(IPC.git.branches, id),
    fileDiff: (id, request) => invoke(IPC.git.fileDiff, id, request),
    stage: (id, paths) => invoke(IPC.git.stage, id, paths),
    unstage: (id, paths) => invoke(IPC.git.unstage, id, paths),
    discard: (id, paths) => invoke(IPC.git.discard, id, paths),
    discardHunk: (id, path, index) => invoke(IPC.git.discardHunk, id, path, index),
    patchPick: () => invoke(IPC.git.patchPick),
    patchPreview: (id, text, stage) => invoke(IPC.git.patchPreview, id, text, stage),
    patchApply: (id, text, stage) => invoke(IPC.git.patchApply, id, text, stage),
    commit: (id, input) => invoke(IPC.git.commit, id, input),
    cancelRun: (runId) => invoke(IPC.git.cancelRun, runId),
    commitOps: {
      cherryPick: (id, hash) => invoke(IPC.git.cherryPick, id, hash),
      revert: (id, hash) => invoke(IPC.git.revert, id, hash),
    },
    sync: {
      fetch: (id, runId) => invoke(IPC.git.fetch, id, runId),
      pull: (id, input) => invoke(IPC.git.pull, id, input),
      push: (id, input) => invoke(IPC.git.push, id, input),
    },
    branch: {
      list: (id) => invoke(IPC.git.branchList, id),
      create: (id, input) => invoke(IPC.git.branchCreate, id, input),
      switch: (id, input) => invoke(IPC.git.branchSwitch, id, input),
      rename: (id, from, to) => invoke(IPC.git.branchRename, id, from, to),
      mergePreview: (id, source) => invoke(IPC.git.branchMergePreview, id, source),
      merge: (id, input) => invoke(IPC.git.branchMerge, id, input),
      mergeAbort: (id) => invoke(IPC.git.branchMergeAbort, id),
      localMergePreview: (id, source, target) => invoke(IPC.git.localMergePreview, id, source, target),
      localMerge: (id, input) => invoke(IPC.git.localMerge, id, input),
      remove: (id, name, force) => invoke(IPC.git.branchDelete, id, name, force),
      removeRemote: (id, remote, name, runId) => invoke(IPC.git.branchDeleteRemote, id, remote, name, runId),
    },
    stash: {
      list: (id) => invoke(IPC.git.stashList, id),
      push: (id, input) => invoke(IPC.git.stashPush, id, input),
      apply: (id, index) => invoke(IPC.git.stashApply, id, index),
      pop: (id, index) => invoke(IPC.git.stashPop, id, index),
      drop: (id, index) => invoke(IPC.git.stashDrop, id, index),
      show: (id, index) => invoke(IPC.git.stashShow, id, index),
      branch: (id, index, name) => invoke(IPC.git.stashBranch, id, index, name),
    },
    github: {
      state: (id) => invoke(IPC.git.ghState, id),
      token: {
        status: () => invoke(IPC.git.ghTokenStatus),
        save: (token) => invoke(IPC.git.ghTokenSave, token),
        clear: () => invoke(IPC.git.ghTokenClear),
      },
      open: (url) => invoke(IPC.git.ghOpen, url),
      createRepo: (input) => invoke(IPC.git.ghRepoCreate, input),
      repoInfo: (id) => invoke(IPC.git.ghRepoInfo, id),
      meta: (id) => invoke(IPC.git.ghMeta, id),
      pulls: {
        list: (id, state, page) => invoke(IPC.git.ghPulls, id, state, page),
        preview: (id, base, excludePaths) => invoke(IPC.git.ghPrPreview, id, base, excludePaths),
        draft: (id, base, excludePaths) => invoke(IPC.git.ghPrDraft, id, base, excludePaths),
        create: (id, input) => invoke(IPC.git.ghPrCreate, id, input),
        forBranch: (id) => invoke(IPC.git.ghPrForBranch, id),
        setAssignees: (id, number, assignees) => invoke(IPC.git.ghPrAssignees, id, number, assignees),
        review: (id, number) => invoke(IPC.git.ghPullReview, id, number),
        submitReview: (id, input, headSha) => invoke(IPC.git.ghPullReviewSubmit, id, input, headSha),
        reply: (id, number, commentId, body) => invoke(IPC.git.ghPullReply, id, number, commentId, body),
      },
      issues: {
        list: (id, filter) => invoke(IPC.git.ghIssues, id, filter),
        get: (id, number) => invoke(IPC.git.ghIssue, id, number),
        create: (id, input) => invoke(IPC.git.ghIssueCreate, id, input),
        setState: (id, number, state) => invoke(IPC.git.ghIssueState, id, number, state),
        comment: (id, number, body) => invoke(IPC.git.ghIssueComment, id, number, body),
        draft: (id, text) => invoke(IPC.git.ghIssueDraft, id, text),
      },
      actions: {
        workflows: (id) => invoke(IPC.git.ghWorkflows, id),
        runs: (id, query) => invoke(IPC.git.ghRuns, id, query),
        jobs: (id, runId) => invoke(IPC.git.ghJobs, id, runId),
        log: (id, jobId) => invoke(IPC.git.ghJobLog, id, jobId),
        control: (id, runId, action) => invoke(IPC.git.ghRunControl, id, runId, action),
        explainPreview: (id, input) => invoke(IPC.git.jobExplainPreview, id, input),
        explain: (id, input) => invoke(IPC.git.jobExplain, id, input),
        diagnosis: (id, jobId) => invoke(IPC.git.jobDiagnosis, id, jobId),
        dispatch: (id, request) => invoke(IPC.git.ghDispatch, id, request),
      },
      releases: {
        list: (id, page) => invoke(IPC.git.ghReleases, id, page),
        create: (id, input) => invoke(IPC.git.ghReleaseCreate, id, input),
        update: (id, input) => invoke(IPC.git.ghReleaseUpdate, id, input),
        remove: (id, releaseId) => invoke(IPC.git.ghReleaseDelete, id, releaseId),
        generateNotes: (id, input) => invoke(IPC.git.ghReleaseNotes, id, input),
        rewrite: (id, name, body) => invoke(IPC.git.ghReleaseRewrite, id, name, body),
      },
    },
    workflows: {
      list: (id) => invoke(IPC.git.workflowFiles, id),
      read: (id, name) => invoke(IPC.git.workflowRead, id, name),
      save: (id, name, content, expected) => invoke(IPC.git.workflowSave, id, name, content, expected),
      generate: (id, input) => invoke(IPC.git.workflowGenerate, id, input),
    },
    env: {
      list: (id) => invoke(IPC.git.envList, id),
      read: (id, name) => invoke(IPC.git.envRead, id, name),
      save: (id, name, content, expected) => invoke(IPC.git.envSave, id, name, content, expected),
      ignore: (id, name) => invoke(IPC.git.envIgnore, id, name),
    },
    ignore: {
      info: (id) => invoke(IPC.git.ignoreInfo, id),
      save: (id, content, expected) => invoke(IPC.git.ignoreSave, id, content, expected),
      untrack: (id, paths) => invoke(IPC.git.ignoreUntrack, id, paths),
      check: (id, path) => invoke(IPC.git.ignoreCheck, id, path),
    },
    packages: {
      info: (id) => invoke(IPC.git.packagesInfo, id),
      save: (id, content, expected) => invoke(IPC.git.packagesSave, id, content, expected),
      run: (id, runId, action) => invoke(IPC.git.packagesRun, id, runId, action),
      stop: (id) => invoke(IPC.git.packagesStop, id),
      script: (id, name, args, terminal) => invoke(IPC.git.packagesScript, id, name, args, terminal),
      outdated: (id) => invoke(IPC.git.packagesOutdated, id),
      updateAssessment: (id, pkg) => invoke(IPC.git.packagesUpdateAi, id, pkg),
    },
    audit: {
      run: (id) => invoke(IPC.git.auditRun, id),
      fix: (id, runId, force) => invoke(IPC.git.auditFix, id, runId, force === true),
      migrate: (id, input) => invoke(IPC.git.auditMigrate, id, input),
    },
    claude: {
      list: (id) => invoke(IPC.git.claudeList, id),
      read: (id, kind, name) => invoke(IPC.git.claudeRead, id, kind, name),
      save: (id, input) => invoke(IPC.git.claudeSave, id, input),
      delete: (id, input) => invoke(IPC.git.claudeDelete, id, input),
      preview: (id) => invoke(IPC.git.claudePreview, id),
      generate: (id, input) => invoke(IPC.git.claudeGenerate, id, input),
      permissionsAi: (id, input) => invoke(IPC.git.claudePermissionsAi, id, input),
      hookScripts: (id) => invoke(IPC.git.claudeHookScripts, id),
      revealUser: () => invoke(IPC.git.claudeRevealUser),
      mcpAi: (id, input) => invoke(IPC.git.claudeMcpAi, id, input),
    },
    release: {
      tags: (id, remote) => invoke(IPC.git.tagList, id, remote),
      createTag: (id, input) => invoke(IPC.git.tagCreate, id, input),
      deleteTag: (id, name, remote) => invoke(IPC.git.tagDelete, id, name, remote),
      pushTag: (id, name) => invoke(IPC.git.tagPush, id, name),
      context: (id) => invoke(IPC.git.releaseContext, id),
      aiPreview: (id, excludePaths) => invoke(IPC.git.releaseAiPreview, id, excludePaths),
      notes: (id, input) => invoke(IPC.git.releaseNotes, id, input),
      aiVersion: (id) => invoke(IPC.git.releaseAiVersion, id),
      changelogInfo: (id, version) => invoke(IPC.git.releaseChangelog, id, version),
      step: (id, input) => invoke(IPC.git.releaseStep, id, input),
    },
    rebase: {
      list: (id, range) => invoke(IPC.git.rebaseList, id, range),
      aiPreview: (id, range, excludePaths) => invoke(IPC.git.rebaseAiPreview, id, range, excludePaths),
      propose: (id, range, excludePaths) => invoke(IPC.git.rebasePropose, id, range, excludePaths),
      start: (id, input) => invoke(IPC.git.rebaseStart, id, input),
      ontoPreview: (id, base) => invoke(IPC.git.rebaseOntoPreview, id, base),
      onto: (id, input) => invoke(IPC.git.rebaseOnto, id, input),
      state: (id) => invoke(IPC.git.rebaseState, id),
      continue: (id) => invoke(IPC.git.rebaseContinue, id),
      skip: (id) => invoke(IPC.git.rebaseSkip, id),
      abort: (id) => invoke(IPC.git.rebaseAbort, id),
      openFile: (id, path) => invoke(IPC.git.rebaseOpenFile, id, path),
    },
    review: {
      preview: (id, scope, options) => invoke(IPC.git.reviewPreview, id, scope, options),
      run: (id, scope, options) => invoke(IPC.git.reviewRun, id, scope, options),
    },
    commitAi: {
      preview: (id, excludePaths) => invoke(IPC.git.commitAiPreview, id, excludePaths),
      suggest: (id, excludePaths) => invoke(IPC.git.commitAiSuggest, id, excludePaths),
    },
    hooks: {
      save: (id, hooks) => invoke(IPC.git.hooksSave, id, hooks),
      trust: (id) => invoke(IPC.git.hooksTrust, id),
      test: (id, stage, runId) => invoke(IPC.git.hooksTest, id, stage, runId),
    },
  },
  sql: {
    connections: {
      list: () => invoke(IPC.sql.connectionsList),
      save: (c) => invoke(IPC.sql.connectionsSave, c),
      remove: (id) => invoke(IPC.sql.connectionsRemove, id),
    },
    queries: {
      list: () => invoke(IPC.sql.queriesList),
      save: (q) => invoke(IPC.sql.queriesSave, q),
      remove: (id) => invoke(IPC.sql.queriesRemove, id),
    },
    csv: {
      list: () => invoke(IPC.sql.csvList),
      add: () => invoke(IPC.sql.csvAdd),
      save: (f) => invoke(IPC.sql.csvSave, f),
      remove: (id) => invoke(IPC.sql.csvRemove, id),
    },
    pickDbFile: () => invoke(IPC.sql.pickDbFile),
    run: (sourceId, sql, allowWrite) => invoke(IPC.sql.run, sourceId, sql, allowWrite),
    runJson: (json, path, sql) => invoke(IPC.sql.runJson, json, path, sql),
    schema: (sourceId) => invoke(IPC.sql.schema, sourceId),
    test: (connection) => invoke(IPC.sql.test, connection),
  },
  transcribe: {
    recordingStart: () => invoke(IPC.transcribe.recordingStart),
    recordingAppend: (id, pcm) => invoke(IPC.transcribe.recordingAppend, id, pcm),
    recordingCancel: (id) => invoke(IPC.transcribe.recordingCancel, id),
    recordingStop: (id) => invoke(IPC.transcribe.recordingStop, id),
    recordingDiscard: (pendingId) => invoke(IPC.transcribe.recordingDiscard, pendingId),
    transcriptAudio: (key, meetingId, transcriptId) =>
      invoke(IPC.transcribe.transcriptAudio, key, meetingId, transcriptId),
    recordingTranscribe: (id, key, meeting, summaryOn) =>
      invoke(IPC.transcribe.recordingTranscribe, id, key, meeting, summaryOn),
    engineStatus: () => invoke(IPC.transcribe.engineStatus),
    engineInstall: () => invoke(IPC.transcribe.engineInstall),
    onEngineProgress: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, progress: unknown) => {
        const p = progress as {
          stage?: unknown
          receivedBytes?: unknown
          totalBytes?: unknown
        }
        if ((p?.stage === 'binary' || p?.stage === 'model') && typeof p.receivedBytes === 'number')
          listener({
            stage: p.stage,
            receivedBytes: p.receivedBytes,
            totalBytes: typeof p.totalBytes === 'number' ? p.totalBytes : null,
          })
      }
      ipcRenderer.on(IPC.events.transcribeProgress, handler)
      return () => {
        ipcRenderer.removeListener(IPC.events.transcribeProgress, handler)
      }
    },
  },
  llama: {
    status: () => invoke(IPC.llama.status),
    installBinary: () => invoke(IPC.llama.installBinary),
    listModels: () => invoke(IPC.llama.listModels),
    downloadModel: (source) => invoke(IPC.llama.downloadModel, source),
    setModel: (fileName) => invoke(IPC.llama.setModel, fileName),
    start: () => invoke(IPC.llama.start),
    stop: () => invoke(IPC.llama.stop),
    onProgress: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, progress: unknown) => {
        const p = progress as { stage?: unknown; receivedBytes?: unknown; totalBytes?: unknown }
        if ((p?.stage === 'binary' || p?.stage === 'model') && typeof p.receivedBytes === 'number')
          listener({
            stage: p.stage,
            receivedBytes: p.receivedBytes,
            totalBytes: typeof p.totalBytes === 'number' ? p.totalBytes : null,
          })
      }
      ipcRenderer.on(IPC.events.llamaProgress, handler)
      return () => {
        ipcRenderer.removeListener(IPC.events.llamaProgress, handler)
      }
    },
  },
  meetings: {
    list: () => invoke(IPC.meetings.list),
    saveAliases: (key, aliases) => invoke(IPC.meetings.saveAliases, key, aliases),
    addManual: (key, input) => invoke(IPC.meetings.addManual, key, input),
    remove: (key, meetingId) => invoke(IPC.meetings.remove, key, meetingId),
    addTranscript: (key, meeting, fileName, data, summaryOn) =>
      invoke(IPC.meetings.addTranscript, key, meeting, fileName, data, summaryOn),
    setSummaryOn: (key, meetingId, transcriptId, on) =>
      invoke(IPC.meetings.setSummaryOn, key, meetingId, transcriptId, on),
    resummarize: (key, meetingId, transcriptId) =>
      invoke(IPC.meetings.resummarize, key, meetingId, transcriptId),
    removeTranscript: (key, meetingId, transcriptId) =>
      invoke(IPC.meetings.removeTranscript, key, meetingId, transcriptId),
    addAction: (key, meeting, input) => invoke(IPC.meetings.addAction, key, meeting, input),
    setActionStatus: (key, meetingId, transcriptId, actionId, patch) =>
      invoke(IPC.meetings.setActionStatus, key, meetingId, transcriptId, actionId, patch),
    updateAction: (key, meetingId, actionId, text) =>
      invoke(IPC.meetings.updateAction, key, meetingId, actionId, text),
    removeAction: (key, meetingId, actionId) => invoke(IPC.meetings.removeAction, key, meetingId, actionId),
    addWarning: (key, transcriptId, text) => invoke(IPC.meetings.addWarning, key, transcriptId, text),
    findWarnings: (key, meetingId, transcriptId) =>
      invoke(IPC.meetings.findWarnings, key, meetingId, transcriptId),
    updateWarning: (key, warningId, text) => invoke(IPC.meetings.updateWarning, key, warningId, text),
    removeWarning: (key, warningId) => invoke(IPC.meetings.removeWarning, key, warningId),
    resolveWarning: (key, warningId, patch) => invoke(IPC.meetings.resolveWarning, key, warningId, patch),
  },
  contacts: {
    save: (input) => invoke(IPC.contacts.save, input),
    remove: (id) => invoke(IPC.contacts.remove, id),
    importFile: (fileName, text) => invoke(IPC.contacts.import, fileName, text),
    bulk: (input) => invoke(IPC.contacts.bulk, input),
  },
  mail: {
    test: (input) => invoke(IPC.mail.test, input),
    accountSave: (input) => invoke(IPC.mail.accountSave, input),
    accountRemove: (id) => invoke(IPC.mail.accountRemove, id),
    fetch: (accountId) => invoke(IPC.mail.fetch, accountId),
    report: (messageId, kind, edited) => invoke(IPC.mail.report, messageId, kind, edited),
    trash: (messageId, trashed) => invoke(IPC.mail.trash, messageId, trashed),
    seen: (messageId) => invoke(IPC.mail.seen, messageId),
    send: (input) => invoke(IPC.mail.send, input),
    replyContext: (input) => invoke(IPC.mail.replyContext, input),
    replyDraft: (input) => invoke(IPC.mail.replyDraft, input),
    summarize: (messageId) => invoke(IPC.mail.summarize, messageId),
    purge: (messageId) => invoke(IPC.mail.purge, messageId),
    downloadAttachment: (messageId, index) => invoke(IPC.mail.downloadAttachment, messageId, index),
    saveAttachmentAs: (messageId, index) => invoke(IPC.mail.saveAttachmentAs, messageId, index),
    notify: (body) => invoke(IPC.mail.notify, body),
  },
  prompts: {
    list: () => invoke(IPC.prompts.list),
    save: (prompt) => invoke(IPC.prompts.save, prompt),
    remove: (id) => invoke(IPC.prompts.remove, id),
    generate: (input) => invoke(IPC.prompts.generate, input),
    answer: (input) => invoke(IPC.prompts.answer, input),
    run: (input) => invoke(IPC.prompts.run, input),
    improve: (input) => invoke(IPC.prompts.improve, input),
    check: (input) => invoke(IPC.prompts.check, input),
    regenerate: (input) => invoke(IPC.prompts.regenerate, input),
    context: (input) => invoke(IPC.prompts.context, input),
  },
  retroReports: {
    list: () => invoke(IPC.retroReports.list),
    save: (report) => invoke(IPC.retroReports.save, report),
    remove: (id) => invoke(IPC.retroReports.remove, id),
  },
  analyses: {
    list: () => invoke(IPC.analyses.list),
    save: (analysis) => invoke(IPC.analyses.save, analysis),
    remove: (id) => invoke(IPC.analyses.remove, id),
  },
  snippets: {
    list: () => invoke(IPC.snippets.list),
    save: (snippet) => invoke(IPC.snippets.save, snippet),
    remove: (id) => invoke(IPC.snippets.remove, id),
    run: (runId, code, timeoutSec) => invoke(IPC.snippets.run, runId, code, timeoutSec),
    stop: (runId) => invoke(IPC.snippets.stop, runId),
    onOutput: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, out: unknown) => {
        const o = out as { runId?: unknown; stream?: unknown; text?: unknown }
        if (
          typeof o?.runId === 'string' &&
          typeof o.text === 'string' &&
          (o.stream === 'stdout' || o.stream === 'stderr')
        )
          listener({ runId: o.runId, stream: o.stream, text: o.text })
      }
      ipcRenderer.on(IPC.events.snippetOutput, handler)
      return () => {
        ipcRenderer.removeListener(IPC.events.snippetOutput, handler)
      }
    },
  },
  requests: {
    list: () => invoke(IPC.requests.list),
    save: (request) => invoke(IPC.requests.save, request),
    remove: (id) => invoke(IPC.requests.remove, id),
    send: (runId, request, environmentId) => invoke(IPC.requests.send, runId, request, environmentId ?? null),
    cancel: (runId) => invoke(IPC.requests.cancel, runId),
  },
  apiCollections: {
    list: () => invoke(IPC.apiCollections.list),
    save: (collection) => invoke(IPC.apiCollections.save, collection),
    remove: (id) => invoke(IPC.apiCollections.remove, id),
  },
  apiDocs: {
    ai: (ops) => invoke(IPC.apiDocs.ai, ops),
  },
  apiResponses: {
    list: () => invoke(IPC.apiResponses.list),
  },
  apiMocks: {
    list: () => invoke(IPC.apiMocks.list),
    save: (mock) => invoke(IPC.apiMocks.save, mock),
    remove: (id) => invoke(IPC.apiMocks.remove, id),
  },
  apiMockServer: {
    state: () => invoke(IPC.apiMockServer.state),
    start: (port) => invoke(IPC.apiMockServer.start, port),
    stop: () => invoke(IPC.apiMockServer.stop),
    clearLog: () => invoke(IPC.apiMockServer.clearLog),
  },
  apiEnvironments: {
    list: () => invoke(IPC.apiEnvironments.list),
    save: (environment) => invoke(IPC.apiEnvironments.save, environment),
    remove: (id) => invoke(IPC.apiEnvironments.remove, id),
  },
  documents: {
    ai: (request) => invoke(IPC.documents.ai, request),
    list: () => invoke(IPC.documents.list),
    save: (doc) => invoke(IPC.documents.save, doc),
    remove: (id) => invoke(IPC.documents.remove, id),
    folderSave: (folder) => invoke(IPC.documents.folderSave, folder),
    folderRemove: (id) => invoke(IPC.documents.folderRemove, id),
    pickFiles: () => invoke(IPC.documents.pickFiles),
    exportToFolder: () => invoke(IPC.documents.exportToFolder),
    exportPdf: (html, title) => invoke(IPC.documents.exportPdf, html, title),
  },
  chat: {
    list: () => invoke(IPC.chat.list),
    load: (id) => invoke(IPC.chat.load, id),
    create: () => invoke(IPC.chat.create),
    send: (id, text) => invoke(IPC.chat.send, id, text),
    remove: (id) => invoke(IPC.chat.remove, id),
    setSources: (id, sources, picks) => invoke(IPC.chat.setSources, id, sources, picks),
    attach: (id) => invoke(IPC.chat.attach, id),
    detach: (id, attachmentId) => invoke(IPC.chat.detach, id, attachmentId),
  },
  colorPicker: {
    pick: () => invoke(IPC.colorPicker.pick),
    shot: () => invoke(IPC.colorPicker.shot),
    done: (hex) => invoke(IPC.colorPicker.done, hex),
  },
  capture: {
    screens: () => invoke(IPC.capture.screens),
    take: (ownerId, mode) => invoke(IPC.capture.take, ownerId, mode),
    shot: () => invoke(IPC.capture.shot),
    done: (rect) => invoke(IPC.capture.done, rect),
  },
  updates: {
    check: () => invoke(IPC.updates.check),
  },
  quick: {
    saveNote: (text) => invoke(IPC.quick.saveNote, text),
    saveTask: (title, description) => invoke(IPC.quick.saveTask, title, description),
    create: (input) => invoke(IPC.quick.create, input),
    ask: (text) => invoke(IPC.quick.ask, text),
    run: (id) => invoke(IPC.quick.run, id),
    close: () => invoke(IPC.quick.close),
    open: () => invoke(IPC.quick.open),
  },
  docker: {
    state: () => invoke(IPC.docker.state),
    run: (kind, action, ref) => invoke(IPC.docker.run, kind, action, ref),
    logs: (ref) => invoke(IPC.docker.logs, ref),
    composeFile: (repoId) => invoke(IPC.docker.composeFile, repoId),
    compose: (repoId, action) => invoke(IPC.docker.compose, repoId, action),
    image: (action, ref) => invoke(IPC.docker.image, action, ref),
    runImage: (input) => invoke(IPC.docker.runImage, input),
    exec: (ref, terminal) => invoke(IPC.docker.exec, ref, terminal),
    fileRead: (repoId, kind) => invoke(IPC.docker.fileRead, repoId, kind),
    fileSave: (repoId, kind, content, expected) =>
      invoke(IPC.docker.fileSave, repoId, kind, content, expected),
    fileAi: (repoId, request) => invoke(IPC.docker.fileAi, repoId, request),
  },
  terminal: {
    shells: () => invoke(IPC.terminal.shells),
    start: (input) => invoke(IPC.terminal.start, input),
    write: (id, data) => invoke(IPC.terminal.write, id, data),
    resize: (id, cols, rows) => invoke(IPC.terminal.resize, id, cols, rows),
    stop: (id) => invoke(IPC.terminal.stop, id),
    onData: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, payload: unknown) => {
        const o = payload as { id?: unknown; data?: unknown }
        if (typeof o?.id === 'string' && typeof o.data === 'string') listener({ id: o.id, data: o.data })
      }
      ipcRenderer.on(IPC.events.terminalData, handler)
      return () => {
        ipcRenderer.removeListener(IPC.events.terminalData, handler)
      }
    },
    onExit: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, payload: unknown) => {
        const o = payload as { id?: unknown; code?: unknown }
        if (typeof o?.id === 'string' && typeof o.code === 'number') listener({ id: o.id, code: o.code })
      }
      ipcRenderer.on(IPC.events.terminalExit, handler)
      return () => {
        ipcRenderer.removeListener(IPC.events.terminalExit, handler)
      }
    },
  },
  planning: {
    inspect: (folder) => invoke(IPC.planning.inspect, folder),
    overview: (folders) => invoke(IPC.planning.overview, folders),
    reveal: (folder) => invoke(IPC.planning.reveal, folder),
    archived: (folder, file) => invoke(IPC.planning.archived, folder, file),
    checkRequirements: (folder, id) => invoke(IPC.planning.checkRequirements, folder, id),
    deleteArchived: (folder, file, docs, id) => invoke(IPC.planning.deleteArchived, folder, file, docs, id),
    rootDocs: (folder, id, file) => invoke(IPC.planning.rootDocs, folder, id, file),
    attach: (folder, id) => invoke(IPC.planning.attach, folder, id),
    detach: (folder, id, name) => invoke(IPC.planning.detach, folder, id, name),
    recap: (folder, id) => invoke(IPC.planning.recap, folder, id),
    writeContext: (folder, id) => invoke(IPC.planning.context, folder, id),
    discard: (folder, id) => invoke(IPC.planning.discard, folder, id),
    wipe: (folder) => invoke(IPC.planning.wipe, folder),
    start: (folder, scenario) => invoke(IPC.planning.start, folder, scenario),
    saveRequirements: (folder, id, value) => invoke(IPC.planning.requirements, folder, id, value),
    advance: (folder, id) => invoke(IPC.planning.advance, folder, id),
    back: (folder, id, step) => invoke(IPC.planning.back, folder, id, step),
    setPaused: (folder, id, paused) => invoke(IPC.planning.pause, folder, id, paused),
    archive: (folder, id) => invoke(IPC.planning.archive, folder, id),
    generate: (folder, id, request) => invoke(IPC.planning.generate, folder, id, request),
    cancel: (runId) => invoke(IPC.planning.cancel, runId),
    saveDraft: (folder, id, name, content) => invoke(IPC.planning.draft, folder, id, name, content),
    saveAnswers: (folder, id, answers) => invoke(IPC.planning.answers, folder, id, answers),
    adopt: (folder, id, name) => invoke(IPC.planning.adopt, folder, id, name),
    approve: (folder, id, name, overwrite) => invoke(IPC.planning.approve, folder, id, name, overwrite),
    execution: {
      info: (folder, id) => invoke(IPC.planning.execInfo, folder, id),
      start: (folder, id, branch) => invoke(IPC.planning.execStart, folder, id, branch),
      setPauseEachTask: (folder, id, value) => invoke(IPC.planning.execPauseEach, folder, id, value),
      run: (folder, id, runId) => invoke(IPC.planning.execRun, folder, id, runId),
      mark: (folder, id, taskId, action) => invoke(IPC.planning.execMark, folder, id, taskId, action),
      restore: (folder, id, taskId, force) => invoke(IPC.planning.execRestore, folder, id, taskId, force),
      diff: (folder, id, taskId) => invoke(IPC.planning.execDiff, folder, id, taskId),
      reload: (folder, id) => invoke(IPC.planning.execReload, folder, id),
      bugs: (folder, id) => invoke(IPC.planning.bugs, folder, id),
      scripts: (folder, id) => invoke(IPC.planning.scripts, folder, id),
      setChecks: (folder, id, checks) => invoke(IPC.planning.checksSet, folder, id, checks),
      check: (folder, id, taskId, runId) => invoke(IPC.planning.checksRun, folder, id, taskId, runId),
      fix: (folder, id, taskId, runId) => invoke(IPC.planning.taskFix, folder, id, taskId, runId),
      install: (folder, id, installId, runId) => invoke(IPC.planning.install, folder, id, installId, runId),
      rejectInstall: (folder, id, installId) => invoke(IPC.planning.installReject, folder, id, installId),
    },
    closing: {
      info: (folder, id) => invoke(IPC.planning.closingInfo, folder, id),
      validate: (folder, id) => invoke(IPC.planning.validate, folder, id),
      reportProblem: (folder, id, problem) => invoke(IPC.planning.problem, folder, id, problem),
      skip: (folder, id, name) => invoke(IPC.planning.docSkip, folder, id, name),
      finish: (folder, id, removeDocs) => invoke(IPC.planning.finish, folder, id, removeDocs),
    },
    onProgress: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, out: unknown) => {
        const o = out as {
          runId?: unknown
          type?: unknown
          text?: unknown
          file?: unknown
        }
        if (
          typeof o?.runId === 'string' &&
          typeof o.text === 'string' &&
          (o.type === 'status' || o.type === 'text' || o.type === 'code')
        )
          listener({
            runId: o.runId,
            type: o.type,
            text: o.text,
            file: typeof o.file === 'string' ? o.file : undefined,
          })
      }
      ipcRenderer.on(IPC.events.planningProgress, handler)
      return () => {
        ipcRenderer.removeListener(IPC.events.planningProgress, handler)
      }
    },
  },
  ide: {
    pickFolder: () => invoke(IPC.ide.pickFolder),
    list: (root: string, rel: string) => invoke(IPC.ide.list, root, rel),
    create: (root: string, parentRel: string, name: string, kind: 'file' | 'dir') =>
      invoke(IPC.ide.create, root, parentRel, name, kind),
    rename: (root: string, rel: string, name: string) => invoke(IPC.ide.rename, root, rel, name),
    copy: (root: string, fromRel: string, toDirRel: string) => invoke(IPC.ide.copy, root, fromRel, toDirRel),
    trash: (root: string, rel: string) => invoke(IPC.ide.trash, root, rel),
    delete: (root: string, rel: string) => invoke(IPC.ide.delete, root, rel),
    read: (root: string, rel: string) => invoke(IPC.ide.read, root, rel),
    save: (root: string, rel: string, content: string, expected: string) =>
      invoke(IPC.ide.save, root, rel, content, expected),
    scripts: (root: string) => invoke(IPC.ide.scripts, root),
    ai: (input) => invoke(IPC.ide.ai, input),
    review: (input) => invoke(IPC.ide.review, input),
    aiCancel: () => invoke(IPC.ide.aiCancel),
    search: (root, query, opts) => invoke(IPC.ide.search, root, query, opts),
    replace: (root, query, replacement, opts, paths) =>
      invoke(IPC.ide.replace, root, query, replacement, opts, paths),
    claudeState: () => invoke(IPC.ide.claudeState),
    script: (root: string, name: string, terminal: { id: string; cols: number; rows: number }) =>
      invoke(IPC.ide.script, root, name, terminal),
  },
  claudeCode: {
    state: () => invoke(IPC.claudeCode.state),
    projects: () => invoke(IPC.claudeCode.projects),
    memory: (id) => invoke(IPC.claudeCode.memory, id),
    sessions: (id) => invoke(IPC.claudeCode.sessions, id),
    session: (id, sessionId) => invoke(IPC.claudeCode.session, id, sessionId),
    deleteSession: (id, sessionId) => invoke(IPC.claudeCode.deleteSession, id, sessionId),
  },
  textToCode: {
    sql: (input) => invoke(IPC.textToCode.sql, input),
    code: (input) => invoke(IPC.textToCode.code, input),
  },
  ports: {
    list: () => invoke(IPC.ports.list),
    kill: (pid) => invoke(IPC.ports.kill, pid),
  },
  contextMenu: {
    pick: (action) => invoke(IPC.contextMenu.pick, action),
    close: () => invoke(IPC.contextMenu.close),
    fit: (height) => invoke(IPC.contextMenu.fit, height),
    onShow: (listener) => subscribe(IPC.events.contextMenu, listener),
  },
  assist: {
    init: () => invoke(IPC.assist.init),
    run: (req) => invoke(IPC.assist.run, req),
  },
  nodePackages: {
    install: (runId, spec) => invoke(IPC.nodePackages.install, runId, spec),
    modulesList: () => invoke(IPC.nodePackages.modulesList),
    modulesSize: (id) => invoke(IPC.nodePackages.modulesSize, id),
    modulesRemove: (id) => invoke(IPC.nodePackages.modulesRemove, id),
    stop: (runId) => invoke(IPC.nodePackages.stop, runId),
    onOutput: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, out: unknown) => {
        const o = out as { runId?: unknown; text?: unknown }
        if (typeof o?.runId === 'string' && typeof o.text === 'string')
          listener({ runId: o.runId, text: o.text })
      }
      ipcRenderer.on(IPC.events.nodeInstallOutput, handler)
      return () => {
        ipcRenderer.removeListener(IPC.events.nodeInstallOutput, handler)
      }
    },
  },
  nodeVersions: {
    state: () => invoke(IPC.nodeVersions.state),
    available: (manager) => invoke(IPC.nodeVersions.available, manager),
    run: (manager, action, version) => invoke(IPC.nodeVersions.run, manager, action, version),
    refreshPath: () => invoke(IPC.nodeVersions.refreshPath),
    installTools: (manager, version, tools) => invoke(IPC.nodeVersions.installTools, manager, version, tools),
    toolStatus: (manager, version) => invoke(IPC.nodeVersions.toolStatus, manager, version),
    updateTool: (manager, version, name, to) =>
      invoke(IPC.nodeVersions.updateTool, manager, version, name, to),
  },
  onNotesChanged: (listener) => subscribe(IPC.events.notesChanged, listener),
  onCloseRequest: (listener) => subscribe(IPC.events.closeRequest, listener),
  onWindowMaximized: (listener) => subscribe<boolean>(IPC.events.windowMaximized, listener),
  onDataDirChanged: (listener) => subscribe(IPC.events.dataDirChanged, listener),
  onSlidesSync: (listener) => subscribe(IPC.events.slidesSync, listener),
  onAiEngineChanged: (listener) => subscribe(IPC.events.aiEngineChanged, listener),
  onAlarmsChanged: (listener) => subscribe(IPC.events.alarmsChanged, listener),
  onMascotBubble: (listener) => subscribe<MascotBubble>(IPC.events.mascotBubble, listener),
  onGcalChanged: (listener) => subscribe(IPC.events.gcalChanged, listener),
  onClipboardChanged: (listener) => subscribe(IPC.events.clipboardChanged, listener),
  bar: {
    state: () => invoke(IPC.bar.state),
    run: (id) => invoke(IPC.bar.run, id),
    displays: () => invoke(IPC.bar.displays),
  },
  barEvents: {
    today: () => invoke(IPC.barEvents.today),
    act: (id) => invoke(IPC.barEvents.act, id),
    close: () => invoke(IPC.barEvents.close),
    openSection: (section) => invoke(IPC.barEvents.openSection, section),
    notifyRoute: () => invoke(IPC.barEvents.notifyRoute),
    setNotifyRoute: (route) => invoke(IPC.barEvents.setNotifyRoute, route),
    fit: (height) => invoke(IPC.barEvents.fit, height),
    musicState: () => invoke(IPC.barEvents.musicState),
    publishMusic: (snapshot) => invoke(IPC.barEvents.publishMusic, snapshot),
    onMusic: (listener) => subscribe(IPC.events.barMusic, listener),
    recordingState: () => invoke(IPC.barEvents.recordingState),
    publishRecording: (snapshot) => invoke(IPC.barEvents.publishRecording, snapshot),
    recordingCommand: (command) => invoke(IPC.barEvents.recordingCommand, command),
    onRecordingChanged: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, snapshot: unknown) =>
        listener(normalizeRecordingSnapshot(snapshot))
      ipcRenderer.on(IPC.events.recordingChanged, handler)
      return () => {
        ipcRenderer.removeListener(IPC.events.recordingChanged, handler)
      }
    },
    notices: () => invoke(IPC.barEvents.notices),
    capture: (mode) => invoke(IPC.barEvents.capture, mode),
    more: () => invoke(IPC.barEvents.more),
    moreItems: () => invoke(IPC.barEvents.moreItems),
    openSettings: (category) => invoke(IPC.barEvents.openSettings, category),
    publishTerminals: (terminals) => invoke(IPC.barEvents.publishTerminals, terminals),
    terminalsState: () => invoke(IPC.barEvents.terminalsState),
    openTerminal: (terminal) => invoke(IPC.barEvents.openTerminal, terminal),
    onTerminals: (listener) => subscribe(IPC.events.barTerminals, listener),
    onOpen: (listener) => {
      const handler = () => listener()
      ipcRenderer.on(IPC.events.barPopoverOpen, handler)
      return () => {
        ipcRenderer.removeListener(IPC.events.barPopoverOpen, handler)
      }
    },
  },
  onRemoteChanged: (listener) => subscribe(IPC.events.remoteChanged, listener),
  onMusicCommand: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, command: unknown) => {
      if (isMusicCommand(command)) listener(command)
    }
    ipcRenderer.on(IPC.events.musicCommand, handler)
    return () => {
      ipcRenderer.removeListener(IPC.events.musicCommand, handler)
    }
  },
  onRecordingCommand: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, command: unknown) => {
      if (isRecordingCommand(command)) listener(command)
    }
    ipcRenderer.on(IPC.events.recordingCommand, handler)
    return () => {
      ipcRenderer.removeListener(IPC.events.recordingCommand, handler)
    }
  },
  onGitOutput: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: unknown) => {
      const o = payload as Record<string, unknown> | null
      if (
        typeof o?.repoId === 'string' &&
        typeof o.runId === 'string' &&
        typeof o.hookId === 'string' &&
        typeof o.text === 'string' &&
        (o.stream === 'stdout' || o.stream === 'stderr')
      )
        listener({
          repoId: o.repoId,
          runId: o.runId,
          hookId: o.hookId,
          stream: o.stream,
          text: o.text,
        })
    }
    ipcRenderer.on(IPC.events.gitOutput, handler)
    return () => {
      ipcRenderer.removeListener(IPC.events.gitOutput, handler)
    }
  },
  onQuickOpen: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, target: unknown) => {
      const t = target as {
        view?: unknown
        id?: unknown
        text?: unknown
        quickTask?: unknown
        settingsCategory?: unknown
        tool?: unknown
        repoId?: unknown
      } | null
      // Solo le sezioni del catalogo: lo stesso elenco che il menu «Tutte le sezioni» mostra.
      if (t && isBarSectionView(t.view))
        listener({
          view: t.view,
          ...(isSettingsCategory(t.settingsCategory) ? { settingsCategory: t.settingsCategory } : {}),
          ...(typeof t.tool === 'string' ? { tool: t.tool } : {}),
          ...(typeof t.repoId === 'string' ? { repoId: t.repoId } : {}),
          ...(typeof t.id === 'string' ? { id: t.id } : {}),
          ...(typeof t.text === 'string' ? { text: t.text } : {}),
          ...(isQuickTaskPayload(t.quickTask) ? { quickTask: t.quickTask } : {}),
        })
    }
    ipcRenderer.on(IPC.events.quickOpen, handler)
    return () => {
      ipcRenderer.removeListener(IPC.events.quickOpen, handler)
    }
  },
  onConvertNote: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, id: unknown) => {
      if (typeof id === 'string') listener(id)
    }
    ipcRenderer.on(IPC.events.convertNote, handler)
    return () => {
      ipcRenderer.removeListener(IPC.events.convertNote, handler)
    }
  },
}

contextBridge.exposeInMainWorld('desktop', api)
