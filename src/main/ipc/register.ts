import { randomUUID } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { isLocalEngine } from '@shared/ai-engine'
import { type Alarm, normalizeAlarm } from '@shared/alarms'
import { METHODS, savedResponseFrom } from '@shared/api'
import { collectionError, prepareRequest, variablesError } from '@shared/api-collections'
import { normalizeMock, validateMock } from '@shared/api-mock'
import type { CompressRequest, ExtractRequest } from '@shared/archive'
import { isBarCaptureKind, isBarSection, isNotifyRoute } from '@shared/bar-popovers'
import { type BrowserSite, isTabAction, normalizeBrowserSite, parseBounds, siteError } from '@shared/browser'
import { summaryDocContent, summaryDocTitle } from '@shared/browser-ai'
import { parseCaptureMode } from '@shared/capture'
import { normalizeAnalysis } from '@shared/client-analysis'
import type { ContactSaveInput } from '@shared/contacts'
import { sanitizeName, tableNameFromFile } from '@shared/csv'
import type { Diagram } from '@shared/diagram'
import { newApiRequest, newDoc, newEmail, newNote, newSnippet } from '@shared/factories'
import type {
  CloneRequest,
  CommitInput,
  FileDiffRequest,
  GitHooks,
  GitRepo,
  HookStage,
  LogQuery,
} from '@shared/git'
import type {
  BranchCreateInput,
  MergeInput,
  PullInput,
  PushInput,
  StashPushInput,
  SwitchInput,
} from '@shared/git-branch'
import type { GcalCalendarInput } from '@shared/google-calendar'
import {
  type BackupResult,
  type EmailAiRequest,
  IPC,
  type QuickCreateInput,
  type QuickOpenTarget,
} from '@shared/ipc'
import { type LlamaProgress, parseLlamaSource } from '@shared/llama-server'
import type { MailAccountInput, MailReplyInput, MailSendInput, ReportKind } from '@shared/mail'
import type { MeetingRef } from '@shared/meetings'
import type { NodeVersionAction } from '@shared/node-versions'
import { normalizeRetroReport } from '@shared/planner/retro-stats'
import type { PlanningProgress } from '@shared/planning/types'
import { normalizePrompt } from '@shared/prompts'
import { cleanQuickInput } from '@shared/quick-tasks'
import type { RemoteStartInput } from '@shared/remote'
import { isSettingsCategory } from '@shared/settings-categories'
import { checkShortcut, shortcutLabel } from '@shared/shortcuts'
import type { SlideAiRequest } from '@shared/slide-ai'
import type { SlideCommentInput } from '@shared/slides'
import { SNIPPET_MAX_CODE, snippetTimeoutMs } from '@shared/snippets'
import {
  CSV_SOURCE_ID,
  normalizeConnection,
  type SqlConnection,
  type SqlCsvFile,
  type SqlQuery,
} from '@shared/sql'
import type { TerminalData, TerminalExit } from '@shared/terminal'
import type { CountdownTimer } from '@shared/timers'
import { TRAY_ITEMS } from '@shared/tray'
import type {
  ApiCollection,
  ApiEnvironment,
  ApiMock,
  ApiRequest,
  Attachment,
  CollectionName,
  Doc,
  DocFolder,
  EmailDraft,
  Note,
  Prompt,
  Snippet,
} from '@shared/types'
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import * as ai from '../services/ai'
import { defaultEngine, setAiEngine } from '../services/ai-engine-default'
import { hasAiKey, writeAiKey } from '../services/ai-key'
import * as aiUsage from '../services/ai-usage'
import { testAlarm } from '../services/alarms'
import { summarizeAnalysis } from '../services/analysis-ai'
import { describeApi } from '../services/api-docs-ai'
import { clearMockLog, mockServerState, startMockServer, stopMockServer } from '../services/api-mock'
import { appState, deleteDataDir, getStorage, setDataDir } from '../services/app-config'
import { answerCloseChoice } from '../services/app-lifecycle'
import { notifyApp, recentNotices } from '../services/app-notify'
import {
  compress as compressArchive,
  extract as extractArchive,
  listFolder as listArchiveFolder,
} from '../services/archive'
import { assistInit, assistRun } from '../services/assist'
import {
  addAttachment,
  addFromPaths,
  attachmentPath,
  copyAttachments,
  listAllAttachments,
  readAttachment,
  removeAttachment,
  removeTaskAttachments,
  safeFileName,
} from '../services/attachments'
import { backupFileName, createBackupZip, restoreBackupZip } from '../services/backup'
import {
  applyBar,
  barMoreItems,
  currentBarSettings,
  listBarDisplays,
  openBarMore,
  runBarAction,
  runCaptureFromBar,
} from '../services/bar'
import {
  actOnEvent,
  closeEventsPopover,
  fitPopover,
  getBarTerminals,
  getMusicSnapshot,
  listTodayEvents,
  openBarSection,
  openBarSettings,
  openBarTerminal,
  readNotifyRoute,
  setBarTerminals,
  setMusicSnapshot,
  writeNotifyRoute,
} from '../services/bar-events'
import {
  clearBrowserData,
  closeTab,
  controlTab,
  createTab,
  listTabs,
  navigateTab,
  showTab,
} from '../services/browser'
import { previewBrowserAi, runBrowserAi } from '../services/browser-ai'
import { clearHistory, listHistory, removeHistory } from '../services/browser-history'
import { listMediaPermissions, removeMediaPermission } from '../services/browser-permissions'
import {
  attachFiles,
  createChat,
  detachFile,
  listChats,
  loadChatState,
  removeChat,
  sendChat,
  setChatSources,
} from '../services/chat'
import * as history from '../services/claude-history'
import { checkFolder, claudeCodeState } from '../services/claude-terminal'
import {
  clearClipHistory,
  copyClip,
  listClips,
  pinClip,
  removeClipEntry,
  setClipPrefs,
} from '../services/clipboard-history'
import { overlayDone, overlayShot, pickScreenColor } from '../services/color-picker'
import { contactBulk, contactImport, contactRemove, contactSave } from '../services/contacts'
import { contextMenuClose, contextMenuFit, contextMenuPick } from '../services/context-menu'
import { generateDiagram } from '../services/diagram-ai'
import { runDocAi } from '../services/doc-ai'
import { exportDocPdf } from '../services/doc-pdf'
import {
  dockerCompose,
  dockerComposeFile,
  dockerExecCommand,
  dockerImage,
  dockerLogs,
  dockerRun,
  dockerRunImage,
  dockerState,
} from '../services/docker'
import { dockerFileAi, dockerFileRead, dockerFileSave } from '../services/docker-ai'
import { exportDocuments, readMarkdownFiles } from '../services/documents'
import { runEmailAi } from '../services/email'
import * as git from '../services/git'
import { gitInfo } from '../services/git'
import * as workflows from '../services/git-actions'
import * as actionsAi from '../services/git-actions-ai'
import * as audit from '../services/git-audit'
import * as claude from '../services/git-claude'
import * as envFiles from '../services/git-env'
import * as gitFolder from '../services/git-folder'
import * as ghub from '../services/git-github'
import { setOutputSink as setGitOutputSink } from '../services/git-hooks'
import * as gitIdentity from '../services/git-identity'
import * as gitInit from '../services/git-init'
import * as gitOpen from '../services/git-open'
import * as outdated from '../services/git-outdated'
import * as packages from '../services/git-packages'
import * as gitPatch from '../services/git-patch'
import * as gitReadme from '../services/git-readme'
import * as rebase from '../services/git-rebase'
import * as release from '../services/git-release'
import {
  gcalEvents,
  gcalRemoveCalendar,
  gcalSaveCalendar,
  gcalSetOptions,
  gcalState,
  gcalSync,
} from '../services/google-calendar'
import { cancelRequest, sendRequest } from '../services/http'
import {
  ideCreate,
  ideList,
  ideRead,
  ideReplace,
  ideSave,
  ideScriptCommand,
  ideScripts,
  ideSearch,
} from '../services/ide'
import { ideAiCancel, ideAiEdit, ideAiReview } from '../services/ide-ai'
import { ideCopy, ideDelete, ideRename, ideTrash } from '../services/ide-files'
import {
  downloadLlamaModel,
  installLlamaBinary,
  listLlamaModels,
  llamaStatus,
  setLlamaModel,
  startLlama,
  stopLlama,
} from '../services/llama-server'
import { lmStudioTest } from '../services/lmstudio'
import {
  mailAccountRemove,
  mailAccountSave,
  mailAttachmentFile,
  mailDownloadAttachment,
  mailFetch,
  mailMarkSeen,
  mailPurge,
  mailReplyContext,
  mailReplyDraft,
  mailReport,
  mailSend,
  mailSetTrashed,
  mailSummarize,
  mailTest,
} from '../services/mail'
import { mailNotify } from '../services/mail-notify'
import {
  getRecordingSnapshot,
  sendRecordingCommand,
  setRecordingSnapshot,
} from '../services/meeting-recording-bar'
import {
  meetingsAddAction,
  meetingsAddManual,
  meetingsAddTranscript,
  meetingsAddWarning,
  meetingsFindWarnings,
  meetingsList,
  meetingsRemove,
  meetingsRemoveAction,
  meetingsRemoveTranscript,
  meetingsRemoveWarning,
  meetingsResolveWarning,
  meetingsResummarize,
  meetingsSaveAliases,
  meetingsSetActionStatus,
  meetingsSetSummaryOn,
  meetingsUpdateAction,
  meetingsUpdateWarning,
} from '../services/meetings'
import { listMusicFolder } from '../services/music'
import { nodeModulesList, nodeModulesRemove, nodeModulesSize } from '../services/node-modules'
import { installGlobalPackage, stopGlobalInstall } from '../services/node-packages'
import {
  nodeVersionsAvailable,
  nodeVersionsInstallTools,
  nodeVersionsRefreshPath,
  nodeVersionsRun,
  nodeVersionsState,
  nodeVersionsToolStatus,
  nodeVersionsUpdateTool,
} from '../services/node-versions'
import * as planningAgent from '../services/planning/agent'
import * as planningAttachments from '../services/planning/attachments'
import { claudeExecState } from '../services/planning/claude-exec'
import * as planningClosing from '../services/planning/closing'
import * as planningDiscard from '../services/planning/discard'
import * as planningDocs from '../services/planning/documents'
import * as planningExec from '../services/planning/execute'
import * as planningContext from '../services/planning/repo-context'
import { checkRequirements } from '../services/planning/requirements-check'
import * as planningRuns from '../services/planning/runs'
import * as planning from '../services/planning/session'
import { killPort, listPorts } from '../services/ports'
import {
  promptAnswer,
  promptCheck,
  promptContext,
  promptGenerate,
  promptImprove,
  promptRegenerate,
  promptRun,
} from '../services/prompt-ai'
import { applyQuickShortcut, closeQuickWindow, openQuickWindow } from '../services/quick-capture'
import {
  copyToInbox,
  inboxDir,
  listInbox,
  readInboxText,
  remoteState,
  removeFromInbox,
  revokeClient,
  setRemoteListener,
  startRemote,
  stopRemote,
} from '../services/remote-server'
import { listRepoDocs } from '../services/repo-docs'
import { retrospective } from '../services/retrospective-ai'
import { capture, listScreens, regionDone, regionShot } from '../services/screen-capture'
import { runSlideAi } from '../services/slide-ai'
import { addSlideComment, listSlideComments, updateSlideComment } from '../services/slide-comments'
import { endSlides, goSlide, openSlideComments, slideState, startSlides } from '../services/slides'
import { runSnippet, stopSnippet } from '../services/snippets-run'
import { loadSchema, runSql, type SqlTarget, testConnection } from '../services/sql'
import { closeStickyWindow, isCollapsed, openStickyWindow, toggleCollapse } from '../services/sticky-manager'
import { ID_PATTERN, toPublicSettings } from '../services/storage'
import { estimateTask } from '../services/task-estimate'
import { rewriteTaskText } from '../services/task-text'
import {
  resizeTerminal,
  startCommandTerminal,
  startTerminal,
  stopTerminal,
  stopTerminalsOf,
  terminalShells,
  writeTerminal,
} from '../services/terminal'
import { codeFromText, sqlFromText } from '../services/text-to-code'
import { refreshTimers } from '../services/timers'
import { runToolsAi } from '../services/tools-ai'
import { engineStatus, installEngine } from '../services/transcribe/engine'
import {
  discardPending,
  stopRecording,
  transcribePending,
  transcriptAudio,
} from '../services/transcribe/meeting'
import { appendRecording, cancelRecording, startRecording } from '../services/transcribe/recording'
import { createTrayRunner } from '../services/tray-actions'
import { checkForUpdates, scheduleUpdateChecks } from '../services/updater'
import { toggleMaximize } from '../services/window-fit'
import { refreshTrayMenu } from '../tray'

/** Avvisa tutte le finestre aperte che le note sono cambiate, così ricaricano l'elenco. */
const RISKY_EXTENSIONS = /\.(exe|bat|cmd|com|msi|ps1|vbs|vbe|js|jse|jar|lnk|scr|hta|reg|wsf|cpl|dll)$/i

function broadcast(channel: string): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(channel)
  }
}

const parentOf = (event: Electron.IpcMainInvokeEvent) =>
  BrowserWindow.fromWebContents(event.sender) ?? undefined

async function pickDirectory(event: Electron.IpcMainInvokeEvent, title: string): Promise<string | null> {
  const win = parentOf(event)
  const options: Electron.OpenDialogOptions = {
    title,
    properties: ['openDirectory', 'createDirectory'],
  }
  const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
  return result.canceled ? null : (result.filePaths[0] ?? null)
}

/** Collega i canali IPC ai servizi. Il main è l'unico punto di accesso al filesystem. */
export function registerIpcHandlers(showMainWindow: () => BrowserWindow): void {
  aiUsage.setUsageStore(getStorage)
  setGitOutputSink((event) => {
    for (const win of BrowserWindow.getAllWindows())
      if (!win.isDestroyed()) win.webContents.send(IPC.events.gitOutput, event)
  })
  // ───── App / cartella dati ─────
  ipcMain.handle(IPC.emails.list, () => getStorage().listEmails())
  ipcMain.handle(IPC.emails.save, (_event, email: EmailDraft) => getStorage().saveEmail(email))
  ipcMain.handle(IPC.emails.remove, (_event, id: string) => getStorage().removeEmail(id))
  ipcMain.handle(IPC.emails.ai, (_event, request: EmailAiRequest) => runEmailAi(request))
  // ───── Codice (snippet JavaScript) e API (richieste HTTP) ─────
  const notifyData = () => broadcast(IPC.events.dataDirChanged)
  // Le riunioni le legge solo la sezione Riunioni: il broadcast globale ricaricherebbe l'app e la vista tornerebbe alla prima scheda.
  const notifyMeetings = () => undefined
  ipcMain.handle(IPC.mail.test, (_event, input: MailAccountInput & { password: string }) => mailTest(input))
  ipcMain.handle(IPC.mail.accountSave, (_event, input: MailAccountInput & { password: string | null }) =>
    mailAccountSave(input, notifyData),
  )
  ipcMain.handle(IPC.mail.accountRemove, (_event, id: string) =>
    mailAccountRemove(String(id ?? ''), notifyData),
  )
  ipcMain.handle(IPC.mail.fetch, (_event, accountId: string) =>
    mailFetch(String(accountId ?? ''), notifyData),
  )
  ipcMain.handle(
    IPC.mail.report,
    (_event, messageId: string, kind: ReportKind, edited?: { title: string; content: string }) =>
      mailReport(String(messageId ?? ''), kind, notifyData, edited),
  )
  ipcMain.handle(IPC.mail.trash, (_event, messageId: string, trashed: boolean) =>
    mailSetTrashed(String(messageId ?? ''), Boolean(trashed), notifyData),
  )
  ipcMain.handle(IPC.mail.seen, (_event, messageId: string) =>
    mailMarkSeen(String(messageId ?? ''), notifyData),
  )
  ipcMain.handle(IPC.mail.send, (_event, input: MailSendInput) => mailSend(input))
  ipcMain.handle(IPC.mail.replyContext, (_event, input: MailReplyInput) => mailReplyContext(input))
  ipcMain.handle(IPC.mail.replyDraft, (_event, input: MailReplyInput) => mailReplyDraft(input))
  ipcMain.handle(IPC.mail.summarize, (_event, messageId: string) =>
    mailSummarize(String(messageId ?? ''), notifyData),
  )
  ipcMain.handle(IPC.contacts.save, (_event, input: ContactSaveInput) => contactSave(input, notifyData))
  ipcMain.handle(IPC.contacts.remove, (_event, id: string) => contactRemove(String(id ?? ''), notifyData))
  ipcMain.handle(IPC.transcribe.recordingStart, (event) => startRecording(event.sender.id))
  ipcMain.handle(IPC.transcribe.recordingAppend, (event, id: string, pcm: unknown) => {
    if (!(pcm instanceof Uint8Array)) throw new Error('Blocco audio non valido.')
    return appendRecording(event.sender.id, String(id ?? ''), pcm)
  })
  ipcMain.handle(IPC.transcribe.recordingCancel, (event, id: string) =>
    cancelRecording(event.sender.id, String(id ?? '')),
  )
  ipcMain.handle(IPC.transcribe.recordingStop, (event, id: string) =>
    stopRecording(event.sender.id, String(id ?? '')),
  )
  ipcMain.handle(IPC.transcribe.recordingDiscard, (_event, pendingId: string) =>
    discardPending(String(pendingId ?? '')),
  )
  ipcMain.handle(
    IPC.transcribe.transcriptAudio,
    (_event, key: string, meetingId: string, transcriptId: string) =>
      transcriptAudio(String(key ?? ''), String(meetingId ?? ''), String(transcriptId ?? '')),
  )
  ipcMain.handle(
    IPC.transcribe.recordingTranscribe,
    (_event, pendingId: string, key: string, meeting: MeetingRef, summaryOn: boolean) =>
      transcribePending(
        String(pendingId ?? ''),
        String(key ?? ''),
        {
          id: String(meeting?.id ?? ''),
          source: meeting?.source === 'manual' ? 'manual' : 'planner',
          title: String(meeting?.title ?? ''),
          date: String(meeting?.date ?? ''),
        },
        Boolean(summaryOn),
        notifyMeetings,
      ),
  )
  ipcMain.handle(IPC.transcribe.engineStatus, () => engineStatus())
  ipcMain.handle(IPC.transcribe.engineInstall, (event) =>
    installEngine(undefined, (progress) => {
      if (!event.sender.isDestroyed()) event.sender.send(IPC.events.transcribeProgress, progress)
    }),
  )
  const llamaProgressTo = (sender: Electron.WebContents) => (progress: LlamaProgress) => {
    if (!sender.isDestroyed()) sender.send(IPC.events.llamaProgress, progress)
  }
  ipcMain.handle(IPC.llama.status, () => llamaStatus())
  ipcMain.handle(IPC.llama.installBinary, (event) => installLlamaBinary(llamaProgressTo(event.sender)))
  ipcMain.handle(IPC.llama.listModels, () => listLlamaModels())
  ipcMain.handle(IPC.llama.downloadModel, (event, source: unknown) =>
    downloadLlamaModel(parseLlamaSource(source), llamaProgressTo(event.sender)),
  )
  ipcMain.handle(IPC.llama.setModel, (_event, fileName: unknown) => setLlamaModel(fileName))
  ipcMain.handle(IPC.llama.start, () => startLlama())
  ipcMain.handle(IPC.llama.stop, () => stopLlama())
  ipcMain.handle(IPC.meetings.list, () => meetingsList())
  ipcMain.handle(IPC.meetings.saveAliases, (_event, key: string, aliases: unknown) =>
    meetingsSaveAliases(String(key ?? ''), aliases, notifyMeetings),
  )
  ipcMain.handle(IPC.meetings.addManual, (_event, key: string, input: { title: string; date: string }) =>
    meetingsAddManual(
      String(key ?? ''),
      { title: String(input?.title ?? ''), date: String(input?.date ?? '') },
      notifyMeetings,
    ),
  )
  ipcMain.handle(IPC.meetings.remove, (_event, key: string, meetingId: string) =>
    meetingsRemove(String(key ?? ''), String(meetingId ?? ''), notifyMeetings),
  )
  ipcMain.handle(
    IPC.meetings.addTranscript,
    (_event, key: string, meeting: MeetingRef, fileName: string, data: unknown, summaryOn: boolean) => {
      if (!(data instanceof Uint8Array)) throw new Error('File non valido.')
      return meetingsAddTranscript(
        String(key ?? ''),
        {
          id: String(meeting?.id ?? ''),
          source: meeting?.source === 'manual' ? 'manual' : 'planner',
          title: String(meeting?.title ?? ''),
          date: String(meeting?.date ?? ''),
        },
        String(fileName ?? ''),
        data,
        summaryOn === true,
        notifyMeetings,
      )
    },
  )
  ipcMain.handle(
    IPC.meetings.setSummaryOn,
    (_event, key: string, meetingId: string, transcriptId: string, on: boolean) =>
      meetingsSetSummaryOn(
        String(key ?? ''),
        String(meetingId ?? ''),
        String(transcriptId ?? ''),
        on === true,
        notifyMeetings,
      ),
  )
  ipcMain.handle(IPC.meetings.resummarize, (_event, key: string, meetingId: string, transcriptId: string) =>
    meetingsResummarize(
      String(key ?? ''),
      String(meetingId ?? ''),
      String(transcriptId ?? ''),
      notifyMeetings,
    ),
  )
  ipcMain.handle(
    IPC.meetings.removeTranscript,
    (_event, key: string, meetingId: string, transcriptId: string) =>
      meetingsRemoveTranscript(
        String(key ?? ''),
        String(meetingId ?? ''),
        String(transcriptId ?? ''),
        notifyMeetings,
      ),
  )
  ipcMain.handle(
    IPC.meetings.addAction,
    (_event, key: string, meeting: MeetingRef, input: { text: string; owner: string; due: string }) =>
      meetingsAddAction(
        String(key ?? ''),
        {
          id: String(meeting?.id ?? ''),
          source: meeting?.source === 'manual' ? 'manual' : 'planner',
          title: String(meeting?.title ?? ''),
          date: String(meeting?.date ?? ''),
        },
        {
          text: String(input?.text ?? ''),
          owner: String(input?.owner ?? ''),
          due: String(input?.due ?? ''),
        },
        notifyMeetings,
      ),
  )
  ipcMain.handle(
    IPC.meetings.setActionStatus,
    (
      _event,
      key: string,
      meetingId: string,
      transcriptId: string,
      actionId: string,
      patch: { status: 'open' | 'task' | 'dismissed'; taskId: string | null },
    ) =>
      meetingsSetActionStatus(
        String(key ?? ''),
        String(meetingId ?? ''),
        String(transcriptId ?? ''),
        String(actionId ?? ''),
        { status: patch.status, taskId: patch.taskId ?? null },
        notifyMeetings,
      ),
  )
  ipcMain.handle(
    IPC.meetings.updateAction,
    (_event, key: string, meetingId: string, actionId: string, text: string) =>
      meetingsUpdateAction(
        String(key ?? ''),
        String(meetingId ?? ''),
        String(actionId ?? ''),
        String(text ?? ''),
        notifyMeetings,
      ),
  )
  ipcMain.handle(IPC.meetings.removeAction, (_event, key: string, meetingId: string, actionId: string) =>
    meetingsRemoveAction(String(key ?? ''), String(meetingId ?? ''), String(actionId ?? ''), notifyMeetings),
  )
  ipcMain.handle(IPC.meetings.findWarnings, (_event, key: string, meetingId: string, transcriptId: string) =>
    meetingsFindWarnings(
      String(key ?? ''),
      String(meetingId ?? ''),
      String(transcriptId ?? ''),
      notifyMeetings,
    ),
  )
  ipcMain.handle(IPC.meetings.addWarning, (_event, key: string, transcriptId: string, text: string) =>
    meetingsAddWarning(String(key ?? ''), String(transcriptId ?? ''), String(text ?? ''), notifyMeetings),
  )
  ipcMain.handle(IPC.meetings.updateWarning, (_event, key: string, warningId: string, text: string) =>
    meetingsUpdateWarning(String(key ?? ''), String(warningId ?? ''), String(text ?? ''), notifyMeetings),
  )
  ipcMain.handle(IPC.meetings.removeWarning, (_event, key: string, warningId: string) =>
    meetingsRemoveWarning(String(key ?? ''), String(warningId ?? ''), notifyMeetings),
  )
  ipcMain.handle(
    IPC.meetings.resolveWarning,
    (_event, key: string, warningId: string, patch: { resolved: boolean; comment: string }) =>
      meetingsResolveWarning(
        String(key ?? ''),
        String(warningId ?? ''),
        {
          resolved: patch.resolved === true,
          comment: String(patch.comment ?? ''),
        },
        notifyMeetings,
      ),
  )
  ipcMain.handle(IPC.contacts.bulk, (_event, input: unknown) => contactBulk(input, notifyData))
  ipcMain.handle(IPC.contacts.import, (_event, fileName: string, text: string) =>
    contactImport(String(fileName ?? ''), String(text ?? ''), notifyData),
  )
  ipcMain.handle(IPC.mail.purge, (_event, messageId: string) =>
    mailPurge(String(messageId ?? ''), notifyData),
  )
  ipcMain.handle(IPC.mail.downloadAttachment, (_event, messageId: string, index: number) =>
    mailDownloadAttachment(String(messageId ?? ''), Number(index), notifyData),
  )
  ipcMain.handle(IPC.mail.saveAttachmentAs, async (event, messageId: string, index: number) => {
    const file = await mailAttachmentFile(String(messageId ?? ''), Number(index), notifyData)
    const win = parentOf(event)
    const options: Electron.SaveDialogOptions = {
      title: 'Salva l’allegato sul PC',
      defaultPath: path.join(app.getPath('downloads'), safeFileName(file.name)),
    }
    const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) return false
    await writeFile(result.filePath, file.data)
    return true
  })
  ipcMain.handle(IPC.mail.notify, (_event, body: string) => mailNotify(String(body ?? '')))
  ipcMain.handle(IPC.retroReports.list, () => getStorage().listRetroReports())
  ipcMain.handle(IPC.retroReports.save, (_event, r: unknown) =>
    getStorage().saveRetroReport(normalizeRetroReport(r)),
  )
  ipcMain.handle(IPC.retroReports.remove, (_event, id: string) =>
    getStorage().removeRetroReport(String(id ?? '')),
  )
  ipcMain.handle(IPC.analyses.list, () => getStorage().listAnalyses())
  ipcMain.handle(IPC.analyses.save, (_event, a: unknown) =>
    getStorage().saveAnalysis(normalizeAnalysis(a && typeof a === 'object' ? a : {})),
  )
  ipcMain.handle(IPC.analyses.remove, (_event, id: string) => getStorage().removeAnalysis(String(id ?? '')))
  ipcMain.handle(IPC.prompts.list, () => getStorage().listPrompts())
  ipcMain.handle(IPC.prompts.save, (_event, prompt: Prompt) =>
    getStorage().savePrompt(normalizePrompt(prompt)),
  )
  ipcMain.handle(IPC.prompts.remove, (_event, id: string) => getStorage().removePrompt(String(id ?? '')))
  ipcMain.handle(IPC.prompts.generate, (_event, input: unknown) => promptGenerate(input))
  ipcMain.handle(IPC.prompts.answer, (_event, input: unknown) => promptAnswer(input))
  ipcMain.handle(IPC.prompts.run, (_event, input: unknown) => promptRun(input))
  ipcMain.handle(IPC.prompts.improve, (_event, input: unknown) => promptImprove(input))
  ipcMain.handle(IPC.prompts.check, (_event, input: unknown) => promptCheck(input))
  ipcMain.handle(IPC.prompts.regenerate, (_event, input: unknown) => promptRegenerate(input))
  ipcMain.handle(IPC.prompts.context, (_event, input: unknown) => promptContext(input))
  ipcMain.handle(IPC.snippets.list, () => getStorage().listSnippets())
  ipcMain.handle(IPC.snippets.save, (_event, snippet: Snippet) => getStorage().saveSnippet(snippet))
  ipcMain.handle(IPC.snippets.remove, (_event, id: string) => getStorage().removeSnippet(String(id ?? '')))
  ipcMain.handle(IPC.snippets.run, (event, runId: string, code: string, timeoutSec: unknown) =>
    runSnippet(
      String(runId ?? ''),
      String(code ?? ''),
      (out) => {
        if (!event.sender.isDestroyed()) event.sender.send(IPC.events.snippetOutput, out)
      },
      snippetTimeoutMs(timeoutSec),
    ),
  )
  ipcMain.handle(IPC.snippets.stop, (_event, runId: string) => stopSnippet(String(runId ?? '')))
  // ───── Backup: ZIP con password ─────
  let archiveBusy = false
  const exclusive = async <T>(fn: () => Promise<T>): Promise<T> => {
    if (archiveBusy) throw new Error('Un’altra operazione di backup è già in corso.')
    archiveBusy = true
    try {
      return await fn()
    } finally {
      archiveBusy = false
    }
  }
  const showOpen = (event: Electron.IpcMainInvokeEvent, options: Electron.OpenDialogOptions) => {
    const win = parentOf(event)
    return win ? dialog.showOpenDialog(win, options) : dialog.showOpenDialog(options)
  }
  ipcMain.handle(IPC.archive.pickFolder, async (event, title: string) => {
    const result = await showOpen(event, {
      title: String(title ?? 'Scegli una cartella'),
      properties: ['openDirectory'],
    })
    return result.canceled ? null : (result.filePaths[0] ?? null)
  })
  ipcMain.handle(IPC.archive.pickRelative, async (event, sourceDir: unknown, kind: unknown) => {
    const root = path.resolve(String(sourceDir ?? ''))
    const result = await showOpen(event, {
      title: kind === 'folder' ? 'Cartelle da includere' : 'File da includere',
      defaultPath: root,
      properties: [kind === 'folder' ? 'openDirectory' : 'openFile', 'multiSelections'],
    })
    if (result.canceled) return []
    return result.filePaths.map((p) => {
      const rel = path.relative(root, p)
      if (!rel || rel.startsWith('..') || path.isAbsolute(rel))
        throw new Error('Scegli file o cartelle dentro la cartella da archiviare.')
      return rel.split(path.sep).join('/')
    })
  })
  ipcMain.handle(IPC.archive.pickZip, async (event) => {
    const result = await showOpen(event, {
      title: 'Scegli l’archivio ZIP',
      properties: ['openFile'],
      filters: [{ name: 'Archivi ZIP', extensions: ['zip'] }],
    })
    return result.canceled ? null : (result.filePaths[0] ?? null)
  })
  ipcMain.handle(IPC.archive.pickSaveZip, async (event, defaultName: string, folder?: string) => {
    const win = parentOf(event)
    const options: Electron.SaveDialogOptions = {
      title: 'Salva il backup',
      defaultPath: path.join(
        typeof folder === 'string' && folder ? folder : '',
        String(defaultName ?? 'backup.zip'),
      ),
      filters: [{ name: 'Archivi ZIP', extensions: ['zip'] }],
    }
    const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options)
    return result.canceled ? null : (result.filePath ?? null)
  })
  ipcMain.handle(IPC.archive.listFolder, (_event, dir: string) => listArchiveFolder(String(dir ?? '')))
  ipcMain.handle(IPC.archive.compress, (event, req: CompressRequest) =>
    exclusive(() =>
      compressArchive(req, (info) => {
        if (!event.sender.isDestroyed()) event.sender.send(IPC.events.archiveProgress, info)
      }),
    ),
  )
  ipcMain.handle(IPC.archive.extract, (event, req: ExtractRequest) =>
    exclusive(() =>
      extractArchive(req, (info) => {
        if (!event.sender.isDestroyed()) event.sender.send(IPC.events.archiveProgress, info)
      }),
    ),
  )
  // ───── SQL (CSV, SQLite, PostgreSQL, MySQL, SQL Server) ─────
  ipcMain.handle(IPC.git.info, () => gitInfo())
  ipcMain.handle(IPC.git.reposList, () => git.listRepos())
  ipcMain.handle(IPC.git.reposAdd, async (event) => {
    const dir = await pickDirectory(event, 'Scegli la cartella della repo git')
    return dir ? git.addRepo(dir) : null
  })
  ipcMain.handle(IPC.git.reposInit, (_e, req: unknown) => gitInit.initRepo(req))
  ipcMain.handle(IPC.git.folderProbe, (_e, dir: unknown) => gitFolder.probeFolder(dir))
  ipcMain.handle(IPC.git.folderInit, (_e, dir: unknown) => gitFolder.initFolder(dir))
  ipcMain.handle(IPC.git.hasOrigin, (_e, id: unknown) => gitFolder.hasOrigin(String(id)))
  ipcMain.handle(IPC.git.addOrigin, (_e, id: unknown, url: unknown) => gitFolder.addOrigin(String(id), url))
  ipcMain.handle(IPC.git.globalIdentity, () => gitInit.globalIdentity())
  ipcMain.handle(IPC.git.identityGet, (_e, id: unknown) => gitIdentity.repoIdentity(String(id ?? '')))
  ipcMain.handle(IPC.git.identitySet, (_e, id: unknown, input: unknown) =>
    gitIdentity.setRepoIdentity(String(id ?? ''), input),
  )
  ipcMain.handle(IPC.git.reposClone, (_event, req: CloneRequest) => git.cloneRepo(req))
  ipcMain.handle(IPC.git.reposRelink, async (event, id: string) => {
    const dir = await pickDirectory(event, 'Scegli la nuova cartella della repo')
    return dir ? git.relinkRepo(String(id ?? ''), dir) : null
  })
  ipcMain.handle(IPC.git.reposUpdate, (_event, repo: GitRepo) => git.updateRepo(repo))
  ipcMain.handle(IPC.git.secretsAllow, (_event, id: unknown, marks: unknown) =>
    git.allowSecrets(String(id ?? ''), marks),
  )
  ipcMain.handle(IPC.git.secretsClear, (_event, id: unknown) => git.clearAllowedSecrets(String(id ?? '')))
  ipcMain.handle(IPC.git.reposRemove, (_event, id: string) => git.removeRepo(String(id ?? '')))
  ipcMain.handle(IPC.git.reposOpen, (_event, id: string) => git.openRepo(String(id ?? '')))
  ipcMain.handle(IPC.git.reposTerminal, (_e, id: string) => gitOpen.openTerminal(String(id ?? '')))
  ipcMain.handle(IPC.git.reposVscode, (_e, id: string) => gitOpen.openVscode(String(id ?? '')))
  ipcMain.handle(IPC.git.ideVscode, (_e, dir: unknown) => gitOpen.openVscodeFolder(dir))
  ipcMain.handle(IPC.git.ideReveal, async (_e, dir: unknown) => {
    const error = await shell.openPath(await checkFolder(dir))
    if (error) throw new Error(error)
  })
  ipcMain.handle(IPC.git.reposReadme, (_e, id: string) => gitReadme.readReadme(String(id ?? '')))
  ipcMain.handle(IPC.git.reposReveal, async (_event, id: string) => {
    const error = await shell.openPath(await git.repoFolder(String(id ?? '')))
    if (error) throw new Error(error)
  })
  ipcMain.handle(IPC.git.status, (_event, id: string) => git.status(String(id ?? '')))
  ipcMain.handle(IPC.git.log, (_event, id: string, query: LogQuery) =>
    git.log(String(id ?? ''), { ...query }),
  )
  ipcMain.handle(IPC.git.show, (_event, id: string, hash: string) =>
    git.show(String(id ?? ''), String(hash ?? '')),
  )
  ipcMain.handle(IPC.git.branches, (_event, id: string) => git.branches(String(id ?? '')))
  ipcMain.handle(IPC.git.fileDiff, (_event, id: string, request: FileDiffRequest) =>
    git.fileDiff(String(id ?? ''), {
      path: String(request?.path ?? ''),
      kind: request?.kind,
    }),
  )
  ipcMain.handle(IPC.git.stage, (_event, id: string, paths: string[] | null) =>
    git.stage(String(id ?? ''), paths === null ? null : [...paths].map(String)),
  )
  ipcMain.handle(IPC.git.unstage, (_event, id: string, paths: string[] | null) =>
    git.unstage(String(id ?? ''), paths === null ? null : [...paths].map(String)),
  )
  ipcMain.handle(IPC.git.discard, (_event, id: string, paths: string[]) =>
    git.discard(String(id ?? ''), [...paths].map(String)),
  )
  ipcMain.handle(IPC.git.discardHunk, (_event, id: string, path: string, index: number) =>
    git.discardHunk(String(id ?? ''), String(path ?? ''), Number(index)),
  )
  const sid = (id: unknown) => String(id ?? '')
  ipcMain.handle(IPC.git.cherryPick, (_e, id: string, hash: string) =>
    git.cherryPick(sid(id), String(hash ?? '')),
  )
  ipcMain.handle(IPC.git.revert, (_e, id: string, hash: string) =>
    git.revertCommit(sid(id), String(hash ?? '')),
  )
  ipcMain.handle(IPC.git.fetch, (_e, id: string, runId: string) =>
    git.fetchRepo(sid(id), String(runId ?? '')),
  )
  ipcMain.handle(IPC.git.pull, (_e, id: string, input: PullInput) => git.pullRepo(sid(id), input))
  ipcMain.handle(IPC.git.push, (_e, id: string, input: PushInput) => git.pushRepo(sid(id), input))
  ipcMain.handle(IPC.git.branchList, (_e, id: string) => git.branchList(sid(id)))
  ipcMain.handle(IPC.git.branchCreate, (_e, id: string, input: BranchCreateInput) =>
    git.branchCreate(sid(id), input),
  )
  ipcMain.handle(IPC.git.branchSwitch, (_e, id: string, input: SwitchInput) =>
    git.branchSwitch(sid(id), input),
  )
  ipcMain.handle(IPC.git.branchRename, (_e, id: string, from: string, to: string) =>
    git.branchRename(sid(id), String(from ?? ''), String(to ?? '')),
  )
  ipcMain.handle(IPC.git.branchMergePreview, (_e, id: string, source: string) =>
    git.branchMergePreview(sid(id), String(source ?? '')),
  )
  ipcMain.handle(IPC.git.branchMerge, (_e, id: string, input: MergeInput) => git.branchMerge(sid(id), input))
  ipcMain.handle(IPC.git.branchMergeAbort, (_e, id: string) => git.branchMergeAbort(sid(id)))
  ipcMain.handle(IPC.git.localMergePreview, (_e, id: string, source: unknown, target: unknown) =>
    git.localMergePreviewRepo(sid(id), source, target),
  )
  ipcMain.handle(IPC.git.localMerge, (_e, id: string, input: unknown) => git.localMergeRepo(sid(id), input))
  ipcMain.handle(IPC.git.branchDelete, (_e, id: string, name: string, force: boolean) =>
    git.branchDelete(sid(id), String(name ?? ''), force === true),
  )
  ipcMain.handle(IPC.git.branchDeleteRemote, (_e, id: string, remote: string, name: string, runId: string) =>
    git.branchDeleteRemote(sid(id), String(remote ?? ''), String(name ?? ''), String(runId ?? '')),
  )
  ipcMain.handle(IPC.git.stashList, (_e, id: string) => git.stashListOf(sid(id)))
  ipcMain.handle(IPC.git.stashPush, (_e, id: string, input: StashPushInput) => git.stashSave(sid(id), input))
  ipcMain.handle(IPC.git.stashApply, (_e, id: string, index: number) =>
    git.stashApplyOf(sid(id), Number(index)),
  )
  ipcMain.handle(IPC.git.stashPop, (_e, id: string, index: number) => git.stashPopOf(sid(id), Number(index)))
  ipcMain.handle(IPC.git.stashDrop, (_e, id: string, index: number) =>
    git.stashDropOf(sid(id), Number(index)),
  )
  ipcMain.handle(IPC.git.stashShow, (_e, id: string, index: number) =>
    git.stashShowOf(sid(id), Number(index)),
  )
  ipcMain.handle(IPC.git.stashBranch, (_e, id: string, index: number, name: string) =>
    git.stashBranchOf(sid(id), Number(index), String(name ?? '')),
  )
  ipcMain.handle(IPC.git.commitAiPreview, (_event, id: string, excludes: string[]) =>
    git.commitAiPreview(String(id ?? ''), excludes),
  )
  const gid = (id: unknown) => String(id ?? '')
  // «user» è la configurazione generale di Claude (~/.claude), non una repo
  const claudeScope = (id: unknown) => (String(id) === claude.USER_SCOPE ? claude.USER_SCOPE : gid(id))
  ipcMain.handle(IPC.git.ghState, (_e, id: string) => ghub.githubState(gid(id)))
  ipcMain.handle(IPC.git.ghTokenStatus, () => ghub.githubTokenStatus())
  ipcMain.handle(IPC.git.ghTokenSave, (_e, token: unknown) => ghub.githubTokenSave(token))
  ipcMain.handle(IPC.git.ghTokenClear, () => ghub.githubTokenClear())
  ipcMain.handle(IPC.git.ghOpen, (e, url: unknown) =>
    ghub.githubOpen(url, BrowserWindow.fromWebContents(e.sender)),
  )
  ipcMain.handle(IPC.git.ghRepoCreate, (_e, input: unknown) => ghub.githubRepoCreate(input))
  ipcMain.handle(IPC.git.ghRepoInfo, (_e, id: string) => ghub.githubRepoInfo(gid(id)))
  ipcMain.handle(IPC.git.ghMeta, (_e, id: string) => ghub.githubMeta(gid(id)))
  ipcMain.handle(IPC.git.ghPullReview, (_e, id: string, number: unknown) =>
    ghub.githubPullReview(gid(id), number),
  )
  ipcMain.handle(IPC.git.ghPullReviewSubmit, (_e, id: string, input: unknown, headSha: unknown) =>
    ghub.githubPullReviewSubmit(gid(id), input, headSha),
  )
  ipcMain.handle(IPC.git.ghPullReply, (_e, id: string, number: unknown, commentId: unknown, body: unknown) =>
    ghub.githubPullReply(gid(id), number, commentId, body),
  )
  ipcMain.handle(IPC.git.ghPulls, (_e, id: string, state: unknown, page: unknown) =>
    ghub.githubPulls(gid(id), state, page),
  )
  ipcMain.handle(IPC.git.ghPrPreview, (_e, id: string, base: unknown, ex: unknown) =>
    ghub.githubPrPreview(gid(id), base, ex),
  )
  ipcMain.handle(IPC.git.ghPrDraft, (_e, id: string, base: unknown, ex: unknown) =>
    ghub.githubPrDraft(gid(id), base, ex),
  )
  ipcMain.handle(IPC.git.ghPrCreate, (_e, id: string, input: unknown) => ghub.githubPrCreate(gid(id), input))
  ipcMain.handle(IPC.git.ghPrForBranch, (_e, id: string) => ghub.githubPrForBranch(gid(id)))
  ipcMain.handle(IPC.git.ghPrAssignees, (_e, id: string, n: unknown, assignees: unknown) =>
    ghub.githubPrAssignees(gid(id), n, assignees),
  )
  ipcMain.handle(IPC.git.ghIssues, (_e, id: string, filter: unknown) => ghub.githubIssues(gid(id), filter))
  ipcMain.handle(IPC.git.ghIssue, (_e, id: string, n: unknown) => ghub.githubIssue(gid(id), n))
  ipcMain.handle(IPC.git.ghIssueCreate, (_e, id: string, input: unknown) =>
    ghub.githubIssueCreate(gid(id), input),
  )
  ipcMain.handle(IPC.git.ghIssueState, (_e, id: string, n: unknown, state: unknown) =>
    ghub.githubIssueState(gid(id), n, state),
  )
  ipcMain.handle(IPC.git.ghIssueComment, (_e, id: string, n: unknown, body: unknown) =>
    ghub.githubIssueComment(gid(id), n, body),
  )
  ipcMain.handle(IPC.git.ghIssueDraft, (_e, id: string, text: unknown) =>
    ghub.githubIssueDraft(gid(id), text),
  )
  ipcMain.handle(IPC.git.workflowFiles, (_e, id: string) => workflows.workflowFiles(gid(id)))
  ipcMain.handle(IPC.git.workflowRead, (_e, id: string, name: unknown) =>
    workflows.workflowRead(gid(id), name),
  )
  ipcMain.handle(IPC.git.workflowSave, (_e, id: string, name: unknown, content: unknown, expected: unknown) =>
    workflows.workflowSave(gid(id), name, content, expected),
  )
  ipcMain.handle(IPC.git.workflowGenerate, (_e, id: string, input: unknown) =>
    actionsAi.workflowGenerate(gid(id), input),
  )
  ipcMain.handle(IPC.git.jobExplainPreview, (_e, id: string, input: unknown) =>
    actionsAi.explainPreview(gid(id), input),
  )
  ipcMain.handle(IPC.git.jobExplain, (_e, id: string, input: unknown) => actionsAi.explainJob(gid(id), input))
  ipcMain.handle(IPC.git.jobDiagnosis, (_e, id: string, jobId: unknown) =>
    actionsAi.savedDiagnosis(gid(id), jobId),
  )
  ipcMain.handle(IPC.git.ghWorkflows, (_e, id: string) => ghub.githubWorkflows(gid(id)))
  ipcMain.handle(IPC.git.ghRuns, (_e, id: string, query: unknown) => ghub.githubRuns(gid(id), query))
  ipcMain.handle(IPC.git.ghJobs, (_e, id: string, runId: unknown) => ghub.githubJobs(gid(id), runId))
  ipcMain.handle(IPC.git.ghJobLog, (_e, id: string, jobId: unknown) => ghub.githubJobLog(gid(id), jobId))
  ipcMain.handle(IPC.git.ghRunControl, (_e, id: string, runId: unknown, action: unknown) =>
    ghub.githubRunControl(gid(id), runId, action),
  )
  ipcMain.handle(IPC.git.ghDispatch, (_e, id: string, request: unknown) =>
    ghub.githubDispatch(gid(id), request),
  )
  ipcMain.handle(IPC.git.envList, (_e, id: string) => envFiles.envList(gid(id)))
  ipcMain.handle(IPC.git.envRead, (_e, id: string, name: unknown) => envFiles.envRead(gid(id), name))
  ipcMain.handle(IPC.git.envSave, (_e, id: string, name: unknown, content: unknown, expected: unknown) =>
    envFiles.envSave(gid(id), name, content, expected),
  )
  ipcMain.handle(IPC.git.envIgnore, (_e, id: string, name: unknown) => envFiles.envIgnore(gid(id), name))
  ipcMain.handle(IPC.git.ignoreInfo, (_e, id: string) => envFiles.ignoreInfo(gid(id)))
  ipcMain.handle(IPC.git.ignoreSave, (_e, id: string, content: unknown, expected: unknown) =>
    envFiles.ignoreSave(gid(id), content, expected),
  )
  ipcMain.handle(IPC.git.ignoreUntrack, (_e, id: string, paths: unknown) =>
    envFiles.ignoreUntrack(gid(id), paths),
  )
  ipcMain.handle(IPC.git.ignoreCheck, (_e, id: string, path: unknown) => envFiles.ignoreCheck(gid(id), path))
  ipcMain.handle(IPC.git.packagesInfo, (_e, id: string) => packages.packagesInfo(gid(id)))
  ipcMain.handle(IPC.git.packagesSave, (_e, id: string, content: unknown, expected: unknown) =>
    packages.packagesSave(gid(id), content, expected),
  )
  ipcMain.handle(IPC.git.packagesRun, (_e, id: string, runId: unknown, action: unknown) =>
    packages.packagesRun(gid(id), runId, action),
  )
  ipcMain.handle(IPC.git.packagesStop, (_e, id: string) => packages.packagesStop(gid(id)))
  ipcMain.handle(IPC.git.packagesOutdated, (_e, id: string) => outdated.packagesOutdated(gid(id)))
  ipcMain.handle(IPC.git.packagesUpdateAi, (_e, id: string, pkg: unknown) =>
    outdated.packageUpdateAssessment(gid(id), pkg),
  )
  ipcMain.handle(IPC.git.patchPick, async (event) => {
    const result = await showOpen(event, {
      title: 'Scegli un file di patch',
      properties: ['openFile'],
      filters: [{ name: 'Patch', extensions: ['patch', 'diff'] }],
    })
    const file = result.filePaths[0]
    return result.canceled || !file ? null : gitPatch.readPatchFile(file)
  })
  ipcMain.handle(IPC.git.patchPreview, (_e, id: string, text: unknown, stage: unknown) =>
    gitPatch.patchPreview(gid(id), text, stage),
  )
  ipcMain.handle(IPC.git.patchApply, (_e, id: string, text: unknown, stage: unknown) =>
    gitPatch.patchApply(gid(id), text, stage),
  )
  ipcMain.handle(IPC.git.auditRun, (_e, id: string) => audit.auditRun(gid(id)))
  ipcMain.handle(IPC.git.auditFix, (_e, id: string, runId: unknown, force: unknown) =>
    audit.auditFix(gid(id), runId, force === true),
  )
  ipcMain.handle(IPC.git.auditMigrate, (_e, id: string, input: unknown) =>
    audit.auditMigration(gid(id), input),
  )
  ipcMain.handle(IPC.git.claudeList, (_e, id: string) => claude.claudeList(claudeScope(id)))
  ipcMain.handle(IPC.git.claudeRead, (_e, id: string, kind: unknown, name: unknown) =>
    claude.claudeRead(claudeScope(id), kind, name),
  )
  ipcMain.handle(IPC.git.claudeSave, (_e, id: string, input: unknown) =>
    claude.claudeSave(claudeScope(id), input),
  )
  ipcMain.handle(IPC.git.claudeDelete, (_e, id: string, input: unknown) =>
    claude.claudeDelete(claudeScope(id), input),
  )
  ipcMain.handle(IPC.git.claudePreview, (_e, id: string) => claude.claudeContextPreview(gid(id)))
  ipcMain.handle(IPC.git.claudeGenerate, (_e, id: string, input: unknown) =>
    claude.claudeGenerate(claudeScope(id), input),
  )
  ipcMain.handle(IPC.git.claudeMcpAi, (_e, id: string, input: unknown) => claude.claudeMcpAi(gid(id), input))
  ipcMain.handle(IPC.git.claudeRevealUser, () => claude.claudeRevealUser())
  ipcMain.handle(IPC.git.claudeHookScripts, (_e, id: string) => claude.claudeHookScripts(claudeScope(id)))
  ipcMain.handle(IPC.git.claudePermissionsAi, (_e, id: string, input: unknown) =>
    claude.claudePermissionsAi(claudeScope(id), input),
  )
  ipcMain.handle(IPC.git.ghReleases, (_e, id: string, page: unknown) => ghub.githubReleases(gid(id), page))
  ipcMain.handle(IPC.git.ghReleaseCreate, (_e, id: string, input: unknown) =>
    ghub.githubReleaseCreate(gid(id), input),
  )
  ipcMain.handle(IPC.git.ghReleaseUpdate, (_e, id: string, input: unknown) =>
    ghub.githubReleaseUpdate(gid(id), input),
  )
  ipcMain.handle(IPC.git.ghReleaseDelete, (_e, id: string, releaseId: unknown) =>
    ghub.githubReleaseDelete(gid(id), releaseId),
  )
  ipcMain.handle(IPC.git.ghReleaseNotes, (_e, id: string, input: unknown) =>
    ghub.githubReleaseNotes(gid(id), input),
  )
  ipcMain.handle(IPC.git.ghReleaseRewrite, (_e, id: string, name: unknown, body: unknown) =>
    ghub.githubReleaseRewrite(gid(id), name, body),
  )
  ipcMain.handle(IPC.git.tagList, (_e, id: string, remote: unknown) => release.tagList(gid(id), remote))
  ipcMain.handle(IPC.git.tagCreate, (_e, id: string, input: unknown) => release.tagCreate(gid(id), input))
  ipcMain.handle(IPC.git.tagDelete, (_e, id: string, name: unknown, remote: unknown) =>
    release.tagDelete(gid(id), name, remote),
  )
  ipcMain.handle(IPC.git.tagPush, (_e, id: string, name: unknown) => release.tagPush(gid(id), name))
  ipcMain.handle(IPC.git.releaseContext, (_e, id: string) => release.releaseContext(gid(id)))
  ipcMain.handle(IPC.git.releaseAiPreview, (_e, id: string, ex: unknown) =>
    release.releaseAiPreview(gid(id), ex),
  )
  ipcMain.handle(IPC.git.releaseNotes, (_e, id: string, input: unknown) =>
    release.releaseNotes(gid(id), input),
  )
  ipcMain.handle(IPC.git.releaseAiVersion, (_e, id: string) => release.releaseAiVersion(gid(id)))
  ipcMain.handle(IPC.git.releaseChangelog, (_e, id: string, v: unknown) =>
    release.releaseChangelogInfo(gid(id), v),
  )
  ipcMain.handle(IPC.git.releaseStep, (_e, id: string, input: unknown) => release.releaseStep(gid(id), input))
  ipcMain.handle(IPC.git.rebaseList, (_e, id: string, range: unknown) => rebase.rebaseList(gid(id), range))
  ipcMain.handle(IPC.git.rebaseAiPreview, (_e, id: string, range: unknown, ex: unknown) =>
    rebase.rebaseAiPreview(gid(id), range, ex),
  )
  ipcMain.handle(IPC.git.rebasePropose, (_e, id: string, range: unknown, ex: unknown) =>
    rebase.rebasePropose(gid(id), range, ex),
  )
  ipcMain.handle(IPC.git.rebaseStart, (_e, id: string, input: unknown) => rebase.rebaseStart(gid(id), input))
  ipcMain.handle(IPC.git.rebaseOntoPreview, (_e, id: string, base: unknown) =>
    rebase.rebaseOntoPreview(gid(id), base),
  )
  ipcMain.handle(IPC.git.rebaseOnto, (_e, id: string, input: unknown) => rebase.rebaseOnto(gid(id), input))
  ipcMain.handle(IPC.git.rebaseState, (_e, id: string) => rebase.rebaseState(gid(id)))
  ipcMain.handle(IPC.git.rebaseContinue, (_e, id: string) => rebase.rebaseContinue(gid(id)))
  ipcMain.handle(IPC.git.rebaseSkip, (_e, id: string) => rebase.rebaseSkip(gid(id)))
  ipcMain.handle(IPC.git.rebaseAbort, (_e, id: string) => rebase.rebaseAbort(gid(id)))
  ipcMain.handle(IPC.git.rebaseOpenFile, (_e, id: string, p: unknown) => rebase.rebaseOpenFile(gid(id), p))
  ipcMain.handle(IPC.git.reviewPreview, (_event, id: string, scope: unknown, options: unknown) =>
    git.reviewPreview(String(id ?? ''), scope, options),
  )
  ipcMain.handle(IPC.git.reviewRun, (_event, id: string, scope: unknown, options: unknown) =>
    git.reviewRun(String(id ?? ''), scope, options),
  )
  ipcMain.handle(IPC.git.commitAiSuggest, (_event, id: string, excludes: string[]) =>
    git.commitAiSuggest(String(id ?? ''), excludes),
  )
  ipcMain.handle(IPC.git.commit, (_event, id: string, input: CommitInput) =>
    git.commit(String(id ?? ''), {
      message: String(input?.message ?? ''),
      skipHooks: input?.skipHooks === true,
      runId: String(input?.runId ?? ''),
    }),
  )
  ipcMain.handle(IPC.git.cancelRun, (_event, runId: unknown) => git.cancelOperation(String(runId ?? '')))
  ipcMain.handle(IPC.git.hooksSave, (_event, id: string, hooks: GitHooks) =>
    git.saveHooks(String(id ?? ''), hooks),
  )
  ipcMain.handle(IPC.git.hooksTrust, (_event, id: string) => git.trustHooks(String(id ?? '')))
  ipcMain.handle(IPC.git.hooksTest, (_event, id: string, stage: HookStage, runId: string) => {
    if (stage !== 'preCommit' && stage !== 'commitMsg' && stage !== 'prePush')
      throw new Error('Fase non valida.')
    return git.testHooks(String(id ?? ''), stage, String(runId ?? ''))
  })
  ipcMain.handle(IPC.sql.connectionsList, () => getStorage().listSqlConnections())
  ipcMain.handle(IPC.sql.connectionsSave, (_event, c: SqlConnection) => getStorage().saveSqlConnection(c))
  ipcMain.handle(IPC.sql.connectionsRemove, (_event, id: string) =>
    getStorage().removeSqlConnection(String(id ?? '')),
  )
  ipcMain.handle(IPC.sql.queriesList, () => getStorage().listSqlQueries())
  ipcMain.handle(IPC.sql.queriesSave, (_event, q: SqlQuery) => getStorage().saveSqlQuery(q))
  ipcMain.handle(IPC.sql.queriesRemove, (_event, id: string) => getStorage().removeSqlQuery(String(id ?? '')))
  ipcMain.handle(IPC.sql.csvList, () => getStorage().listSqlCsv())
  ipcMain.handle(IPC.sql.csvAdd, async (event) => {
    const win = parentOf(event)
    const options: Electron.OpenDialogOptions = {
      title: 'Carica file CSV',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'CSV', extensions: ['csv', 'tsv', 'txt'] }],
    }
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    if (result.canceled) return []
    const storage = getStorage()
    const used = new Set((await storage.listSqlCsv()).map((f) => f.table))
    const added: SqlCsvFile[] = []
    for (const path of result.filePaths) {
      const base = tableNameFromFile(path)
      let table = base
      for (let n = 2; used.has(table); n++) table = `${base}_${n}`
      used.add(table)
      const now = new Date().toISOString()
      added.push(
        await storage.saveSqlCsv({
          id: randomUUID(),
          path,
          table,
          delimiter: '',
          header: true,
          createdAt: now,
          updatedAt: now,
        }),
      )
    }
    return added
  })
  ipcMain.handle(IPC.sql.csvSave, async (_event, f: SqlCsvFile) => {
    const storage = getStorage()
    const others = new Set((await storage.listSqlCsv()).filter((x) => x.id !== f.id).map((x) => x.table))
    const base = sanitizeName(String(f?.table ?? ''), 'dati')
    let table = base
    for (let n = 2; others.has(table); n++) table = `${base}_${n}`
    return storage.saveSqlCsv({ ...f, table })
  })
  ipcMain.handle(IPC.sql.csvRemove, (_event, id: string) => getStorage().removeSqlCsv(String(id ?? '')))
  ipcMain.handle(IPC.sql.pickDbFile, async (event) => {
    const win = parentOf(event)
    const options: Electron.OpenDialogOptions = {
      title: 'Scegli il database SQLite',
      properties: ['openFile'],
      filters: [
        { name: 'SQLite', extensions: ['db', 'sqlite', 'sqlite3', 'db3'] },
        { name: 'Tutti i file', extensions: ['*'] },
      ],
    }
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    return result.canceled ? null : (result.filePaths[0] ?? null)
  })
  const sqlTarget = async (sourceId: string): Promise<SqlTarget> => {
    const storage = getStorage()
    if (sourceId === CSV_SOURCE_ID) return { kind: 'csv', files: await storage.listSqlCsv() }
    const conn = (await storage.listSqlConnections()).find((c) => c.id === sourceId)
    if (!conn) throw new Error('Connessione non trovata.')
    return { kind: 'conn', conn }
  }
  ipcMain.handle(IPC.sql.runJson, (_event, json: unknown, path: unknown, sql: unknown) =>
    runSql({ kind: 'json', text: String(json ?? ''), path: String(path ?? '') }, String(sql ?? ''), false),
  )
  ipcMain.handle(IPC.sql.run, async (_event, sourceId: string, sql: string, allowWrite: boolean) =>
    runSql(await sqlTarget(String(sourceId ?? '')), String(sql ?? ''), allowWrite === true),
  )
  ipcMain.handle(IPC.sql.schema, async (_event, sourceId: string) =>
    loadSchema(await sqlTarget(String(sourceId ?? ''))),
  )
  ipcMain.handle(IPC.sql.test, (_event, c: SqlConnection) => testConnection(normalizeConnection(c)))
  ipcMain.handle(IPC.requests.list, () => getStorage().listRequests())
  ipcMain.handle(IPC.requests.save, (_event, request: ApiRequest) => getStorage().saveRequest(request))
  ipcMain.handle(IPC.requests.remove, async (_event, id: string) => {
    const storage = getStorage()
    const key = String(id ?? '')
    await storage.removeRequest(key)
    await storage.removeApiResponse(key).catch(() => undefined)
  })
  ipcMain.handle(IPC.apiResponses.list, () => getStorage().listApiResponses())
  ipcMain.handle(IPC.apiMocks.list, () => getStorage().listApiMocks())
  ipcMain.handle(IPC.apiMocks.save, async (_event, mock: ApiMock) => {
    const others = await getStorage().listApiMocks()
    const normalized = normalizeMock(mock)
    const problem = validateMock(normalized, others)
    if (problem) throw new Error(problem)
    return getStorage().saveApiMock(normalized)
  })
  ipcMain.handle(IPC.apiMocks.remove, (_event, id: string) => getStorage().removeApiMock(String(id ?? '')))
  ipcMain.handle(IPC.apiMockServer.state, () => mockServerState())
  ipcMain.handle(IPC.apiMockServer.start, (_event, port: number) => startMockServer(Number(port)))
  ipcMain.handle(IPC.apiMockServer.stop, () => stopMockServer())
  ipcMain.handle(IPC.apiMockServer.clearLog, () => clearMockLog())
  ipcMain.handle(
    IPC.requests.send,
    async (_event, runId: string, request: ApiRequest, environmentId?: unknown) => {
      const storage = getStorage()
      const [collections, environments] = await Promise.all([
        storage.listApiCollections(),
        storage.listApiEnvironments(),
      ])
      const ready = prepareRequest(
        request,
        collections,
        environments,
        typeof environmentId === 'string' ? environmentId : null,
      )
      const response = await sendRequest(String(runId ?? ''), ready)
      // Ultima risposta su disco, per la documentazione. Se il salvataggio fallisce l'invio resta valido.
      await storage.saveApiResponse(savedResponseFrom(request.id, response)).catch(() => undefined)
      return response
    },
  )
  ipcMain.handle(IPC.apiCollections.list, () => getStorage().listApiCollections())
  ipcMain.handle(IPC.apiCollections.save, (_event, collection: ApiCollection) => {
    const problem = collectionError(collection)
    if (problem) throw new Error(problem)
    return getStorage().saveApiCollection(collection)
  })
  ipcMain.handle(IPC.apiCollections.remove, (_event, id: string) =>
    getStorage().removeApiCollection(String(id ?? '')),
  )
  ipcMain.handle(IPC.apiDocs.ai, (_event, ops: unknown) => describeApi(ops))
  ipcMain.handle(IPC.apiEnvironments.list, () => getStorage().listApiEnvironments())
  ipcMain.handle(IPC.apiEnvironments.save, (_event, environment: ApiEnvironment) => {
    const problem = variablesError(environment?.variables ?? [])
    if (problem) throw new Error(problem)
    return getStorage().saveApiEnvironment(environment)
  })
  ipcMain.handle(IPC.apiEnvironments.remove, (_event, id: string) =>
    getStorage().removeApiEnvironment(String(id ?? '')),
  )
  ipcMain.handle(IPC.requests.cancel, (_event, runId: string) => cancelRequest(String(runId ?? '')))
  ipcMain.handle(IPC.documents.ai, (_event, request) => runDocAi(request))
  ipcMain.handle(IPC.documents.list, () => getStorage().listDocuments())
  ipcMain.handle(IPC.documents.save, (_event, doc: Doc) => getStorage().saveDocument(doc))
  ipcMain.handle(IPC.documents.remove, (_event, id: string) => getStorage().removeDocument(id))
  ipcMain.handle(IPC.documents.folderSave, (_event, folder: DocFolder) => getStorage().saveDocFolder(folder))
  ipcMain.handle(IPC.documents.folderRemove, (_event, id: string) => getStorage().removeDocFolder(id))
  ipcMain.handle(IPC.documents.pickFiles, async (event) => {
    const win = parentOf(event)
    const options: Electron.OpenDialogOptions = {
      title: 'Importa documenti Markdown',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Markdown', extensions: ['md', 'markdown', 'txt'] }],
    }
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    return result.canceled ? [] : readMarkdownFiles(result.filePaths)
  })
  ipcMain.handle(IPC.documents.exportPdf, (event, html: unknown, title: unknown) =>
    exportDocPdf(event.sender, html, title),
  )
  ipcMain.handle(IPC.documents.exportToFolder, async (event) => {
    const dir = await pickDirectory(event, 'Scegli la cartella dove salvare il backup dei documenti')
    return dir ? exportDocuments(dir, await getStorage().listDocuments()) : null
  })
  ipcMain.handle(IPC.chat.list, () => listChats())
  ipcMain.handle(IPC.chat.load, (_event, id: string) => loadChatState(String(id ?? '')))
  ipcMain.handle(IPC.chat.create, () => createChat())
  ipcMain.handle(IPC.chat.send, (_event, id: string, text: string) =>
    sendChat(String(id ?? ''), String(text ?? ''), () => broadcast(IPC.events.dataDirChanged)),
  )
  ipcMain.handle(IPC.chat.setSources, (_event, id: string, sources: unknown, picks: unknown) =>
    setChatSources(String(id ?? ''), sources, picks),
  )
  ipcMain.handle(IPC.chat.attach, async (event, id: string) => {
    const result = await showOpen(event, {
      title: 'Allega PDF o Markdown',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'PDF e Markdown', extensions: ['pdf', 'md', 'markdown'] }],
    })
    return result.canceled ? null : attachFiles(String(id ?? ''), result.filePaths)
  })
  ipcMain.handle(IPC.chat.detach, (_event, id: string, attachmentId: string) =>
    detachFile(String(id ?? ''), String(attachmentId ?? '')),
  )
  ipcMain.handle(IPC.chat.remove, (_event, id: string) => removeChat(String(id ?? '')))
  ipcMain.handle(IPC.capture.screens, () => listScreens())
  ipcMain.handle(IPC.capture.take, async (_event, ownerId: string, rawMode: unknown) => {
    const mode = parseCaptureMode(rawMode)
    if (!mode) throw new Error('Modalità di cattura non valida.')
    const out: Attachment[] = []
    for (const file of await capture(mode))
      out.push(await addAttachment(String(ownerId), file.name, file.png))
    return out
  })
  ipcMain.handle(IPC.capture.shot, (event) => regionShot(event.sender.id))
  ipcMain.handle(IPC.capture.done, (event, rect: unknown) => regionDone(event.sender.id, rect))
  ipcMain.handle(IPC.colorPicker.pick, () => pickScreenColor())
  ipcMain.handle(IPC.colorPicker.shot, (event) => overlayShot(event.sender.id))
  ipcMain.handle(IPC.colorPicker.done, (event, hex: string | null) => overlayDone(event.sender.id, hex))
  ipcMain.handle(IPC.app.getState, () => appState())
  ipcMain.handle(IPC.app.closeChoice, (event, answer: unknown) => answerCloseChoice(event.sender, answer))
  ipcMain.handle(IPC.app.pickDirectory, (event) =>
    pickDirectory(event, 'Scegli la cartella dei dati di Dev Hub'),
  )
  ipcMain.handle(IPC.app.setDataDir, async (_event, dir: string) => {
    if (typeof dir !== 'string' || !path.isAbsolute(dir)) throw new Error('Percorso non valido.')
    await setDataDir(dir)
    broadcast(IPC.events.dataDirChanged)
    return appState()
  })
  ipcMain.handle(IPC.app.deleteDataDir, async () => {
    await deleteDataDir()
    broadcast(IPC.events.dataDirChanged)
    return appState()
  })
  ipcMain.handle(IPC.app.openDataDir, async () => {
    const { dataDir } = appState()
    if (dataDir) await shell.openPath(dataDir)
  })

  ipcMain.handle(IPC.app.notify, (_event, title: unknown, body: unknown) => {
    if (typeof title !== 'string' || typeof body !== 'string') return
    return notifyApp(title, body)
  })
  ipcMain.handle(IPC.app.windowControl, (event, action: unknown) => {
    const win = parentOf(event)
    if (!win || win.isDestroyed()) return
    // La X passa dalla stessa richiesta di chiusura della cornice di sistema (chiede tray o uscita).
    if (action === 'minimize') win.minimize()
    else if (action === 'maximize') toggleMaximize(win)
    else if (action === 'close') win.close()
  })
  ipcMain.handle(IPC.app.setTitleBar, (event, color: unknown, symbols: unknown) => {
    const hex = /^#[0-9a-fA-F]{6}$/
    if (typeof color !== 'string' || typeof symbols !== 'string' || !hex.test(color) || !hex.test(symbols))
      return
    const win = parentOf(event)
    if (!win || win.isDestroyed()) return
    win.setBackgroundColor(color)
  })

  // ───── Dati ─────
  ipcMain.handle(IPC.data.loadAll, async () => {
    const data = await getStorage().loadAll()
    // la chiave non sta più in settings.json: si chiede all'archivio cifrato
    return {
      ...data,
      settings: {
        ...data.settings,
        ai: { ...data.settings.ai, hasKey: await hasAiKey() },
      },
    }
  })
  ipcMain.handle(IPC.data.writeCollection, (_event, name: CollectionName, items: never[]) =>
    getStorage().writeCollection(name, items),
  )
  ipcMain.handle(IPC.data.saveSettings, async (_event, patch) => {
    // la chiave Anthropic va solo nell'archivio cifrato, mai in settings.json
    if (typeof patch?.aiApiKey === 'string') await writeAiKey(patch.aiApiKey)
    // la scorciatoia globale si registra prima di salvare: se non va, si ripristina quella di prima
    let reminders = patch?.reminders
    if (reminders) {
      const before = (await getStorage().readSettings()).reminders
      const accel = checkShortcut(reminders.quickShortcut)
      if (!accel.ok) throw new Error(`Scorciatoia non valida: ${accel.reason}`)
      reminders = { ...reminders, quickShortcut: accel.value }
      if (!applyQuickShortcut(reminders.quickCapture, accel.value)) {
        applyQuickShortcut(before.quickCapture, before.quickShortcut)
        throw new Error(
          `La scorciatoia ${shortcutLabel(accel.value)} è già usata da un'altra app o dal sistema.`,
        )
      }
    }
    const saved = await getStorage().patchSettings({
      ...patch,
      reminders,
      aiApiKey: undefined,
    })
    if (patch?.autoUpdate !== undefined) scheduleUpdateChecks(saved.autoUpdate)
    if (patch?.tray) refreshTrayMenu(saved.tray.items)
    if (patch?.bar) applyBar(saved.bar)
    const pub = toPublicSettings(saved)
    return { ...pub, ai: { ...pub.ai, hasKey: await hasAiKey() } }
  })

  // ───── Cattura rapida (scorciatoia globale) ─────
  ipcMain.handle(IPC.quick.saveNote, async (_event, text: string) => {
    const content = String(text ?? '').trim()
    if (!content) return
    await getStorage().saveNote(newNote({ content: content.slice(0, 20000) }))
    broadcast(IPC.events.notesChanged)
    closeQuickWindow()
  })
  // Task al volo: solo in memoria nella finestra principale (non scrive su disco).
  ipcMain.handle(IPC.quick.saveTask, (_event, title: unknown, description: unknown) => {
    const clean = cleanQuickInput(String(title ?? ''), String(description ?? ''))
    if (clean) openMain({ view: 'work', quickTask: clean })
  })
  const openMain = (target: QuickOpenTarget) => {
    closeQuickWindow()
    const win = showMainWindow()
    win.webContents.send(IPC.events.quickOpen, target)
  }
  ipcMain.handle(IPC.quick.create, async (_event, input: QuickCreateInput) => {
    const text = String(input?.text ?? '')
    if (!text.trim()) return
    const storage = getStorage()
    if (input.kind === 'code') {
      const saved = await storage.saveSnippet(newSnippet({ code: text.slice(0, SNIPPET_MAX_CODE) }))
      broadcast(IPC.events.dataDirChanged)
      openMain({ view: 'code', id: saved.id })
    } else if (input.kind === 'api') {
      const method = METHODS.find((m) => m === input.method) ?? 'GET'
      const url = (text.split('\n').find((l) => l.trim()) ?? '').trim().slice(0, 2000)
      const saved = await storage.saveRequest(newApiRequest({ method, url }))
      broadcast(IPC.events.dataDirChanged)
      openMain({ view: 'api', id: saved.id })
    } else if (input.kind === 'doc') {
      const saved = await storage.saveDocument(newDoc({ content: text.slice(0, 500_000) }))
      broadcast(IPC.events.dataDirChanged)
      openMain({ view: 'docs', id: saved.id })
    } else if (input.kind === 'email') {
      const saved = await storage.saveEmail(newEmail({ draft: text.slice(0, 50_000) }))
      broadcast(IPC.events.dataDirChanged)
      openMain({ view: 'email', id: saved.id })
    }
  })
  ipcMain.handle(IPC.docker.state, () => dockerState())
  ipcMain.handle(IPC.docker.run, (_e, kind: unknown, action: unknown, ref: unknown) =>
    dockerRun(kind, action, ref),
  )
  ipcMain.handle(IPC.docker.logs, (_e, ref: unknown) => dockerLogs(ref))
  ipcMain.handle(IPC.docker.composeFile, (_e, id: string) => dockerComposeFile(gid(id)))
  ipcMain.handle(IPC.docker.compose, (_e, id: string, action: unknown) => dockerCompose(gid(id), action))
  ipcMain.handle(IPC.docker.image, (_e, action: unknown, ref: unknown) => dockerImage(action, ref))
  ipcMain.handle(IPC.docker.runImage, (_e, input: unknown) => dockerRunImage(input))
  ipcMain.handle(IPC.docker.fileRead, (_e, id: string, kind: unknown) => dockerFileRead(gid(id), kind))
  ipcMain.handle(IPC.docker.fileSave, (_e, id: string, kind: unknown, content: unknown, expected: unknown) =>
    dockerFileSave(gid(id), kind, content, expected),
  )
  ipcMain.handle(IPC.docker.fileAi, (_e, id: string, request: unknown) => dockerFileAi(gid(id), request))
  const terminalOwners = new Set<number>()
  const terminalOwner = ({ sender }: Electron.IpcMainInvokeEvent) => {
    const ownerId = sender.id
    if (!terminalOwners.has(ownerId)) {
      terminalOwners.add(ownerId)
      sender.once('destroyed', () => {
        terminalOwners.delete(ownerId)
        stopTerminalsOf(ownerId)
      })
    }
    return {
      id: ownerId,
      data: (out: TerminalData) => {
        if (!sender.isDestroyed()) sender.send(IPC.events.terminalData, out)
      },
      exit: (out: TerminalExit) => {
        if (!sender.isDestroyed()) sender.send(IPC.events.terminalExit, out)
      },
    }
  }
  ipcMain.handle(IPC.terminal.shells, () => terminalShells())
  ipcMain.handle(IPC.terminal.start, (event, input: unknown) => startTerminal(input, terminalOwner(event)))
  ipcMain.handle(
    IPC.git.packagesScript,
    async (event, id: string, name: unknown, args: unknown, input: unknown) =>
      startCommandTerminal(input, await packages.scriptCommand(gid(id), name, args), terminalOwner(event)),
  )
  ipcMain.handle(IPC.docker.exec, (event, ref: unknown, input: unknown) =>
    startCommandTerminal(input, dockerExecCommand(ref), terminalOwner(event)),
  )
  ipcMain.handle(IPC.terminal.write, (e, id: unknown, data: unknown) => writeTerminal(e.sender.id, id, data))
  ipcMain.handle(IPC.terminal.resize, (e, id: unknown, cols: unknown, rows: unknown) =>
    resizeTerminal(e.sender.id, id, cols, rows),
  )
  ipcMain.handle(IPC.terminal.stop, (e, id: unknown) => stopTerminal(e.sender.id, id))
  ipcMain.handle(IPC.planning.inspect, (_e, folder: unknown) => planning.inspectFolder(folder))
  ipcMain.handle(IPC.planning.reveal, async (_e, folder: unknown) => {
    const error = await shell.openPath(await planning.revealPlanningDir(folder))
    if (error) throw new Error(error)
  })
  ipcMain.handle(IPC.planning.attach, async (event, folder: unknown, id: unknown) => {
    const result = await showOpen(event, {
      title: 'Allega PDF ai requisiti',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    })
    return result.canceled ? null : planningAttachments.addAttachments(folder, id, result.filePaths)
  })
  ipcMain.handle(IPC.planning.detach, (_e, folder: unknown, id: unknown, name: unknown) =>
    planningAttachments.removeAttachment(folder, id, name),
  )
  ipcMain.handle(IPC.planning.recap, (_e, folder: unknown, id: unknown) =>
    planningAttachments.writeRecap(folder, id),
  )
  ipcMain.handle(IPC.planning.context, (_e, folder: unknown, id: unknown) =>
    planningContext.writeContext(folder, id),
  )
  ipcMain.handle(IPC.planning.discard, (_e, folder: unknown, id: unknown) =>
    planningDiscard.discardCreated(folder, id),
  )
  ipcMain.handle(IPC.planning.wipe, (_e, folder: unknown) => planningDiscard.wipeDevhub(folder))
  ipcMain.handle(IPC.planning.overview, (_e, folders: unknown) => planning.overview(folders))
  ipcMain.handle(IPC.planning.checkRequirements, (_e, folder: unknown, id: unknown) =>
    checkRequirements(folder, id),
  )
  ipcMain.handle(
    IPC.planning.deleteArchived,
    (_e, folder: unknown, file: unknown, docs: unknown, id: unknown) =>
      planning.deleteArchived(folder, file, docs, id),
  )
  ipcMain.handle(IPC.planning.rootDocs, (_e, folder: unknown, id: unknown, file: unknown) =>
    planning.rootDocs(folder, id, file),
  )
  ipcMain.handle(IPC.planning.archived, (_e, folder: unknown, file: unknown) =>
    planning.readArchived(folder, file),
  )
  ipcMain.handle(IPC.planning.start, (_e, folder: unknown, scenario: unknown) =>
    planning.startSession(folder, scenario),
  )
  ipcMain.handle(IPC.planning.requirements, (_e, folder: unknown, id: unknown, value: unknown) =>
    planning.saveRequirements(folder, id, value),
  )
  ipcMain.handle(IPC.planning.advance, (_e, folder: unknown, id: unknown) => planning.advance(folder, id))
  ipcMain.handle(IPC.planning.back, (_e, folder: unknown, id: unknown, step: unknown) =>
    planning.backTo(folder, id, step),
  )
  ipcMain.handle(IPC.planning.pause, (_e, folder: unknown, id: unknown, paused: unknown) =>
    planning.setPaused(folder, id, paused),
  )
  ipcMain.handle(IPC.planning.archive, (_e, folder: unknown, id: unknown) =>
    planning.archiveSession(folder, id),
  )
  ipcMain.handle(IPC.planning.generate, (event, folder: unknown, id: unknown, request: unknown) =>
    planningAgent.generate(folder, id, request, (progress) => {
      if (!event.sender.isDestroyed()) event.sender.send(IPC.events.planningProgress, progress)
    }),
  )
  ipcMain.handle(IPC.planning.cancel, (_e, runId: unknown) => planningRuns.cancelRun(runId))
  ipcMain.handle(IPC.planning.execInfo, (_e, folder: unknown, id: unknown) =>
    planningExec.executionInfo(folder, id),
  )
  ipcMain.handle(IPC.planning.execStart, (_e, folder: unknown, id: unknown, branch: unknown) =>
    planningExec.startExecution(folder, id, branch),
  )
  ipcMain.handle(IPC.planning.execPauseEach, (_e, folder: unknown, id: unknown, value: unknown) =>
    planningExec.setPauseEachTask(folder, id, value),
  )
  ipcMain.handle(IPC.planning.execRun, (event, folder: unknown, id: unknown, runId: unknown) =>
    planningExec.runTask(folder, id, runId, (progress) => {
      if (!event.sender.isDestroyed()) event.sender.send(IPC.events.planningProgress, progress)
    }),
  )
  ipcMain.handle(IPC.planning.execMark, (_e, folder: unknown, id: unknown, task: unknown, action: unknown) =>
    planningExec.markTask(folder, id, task, action),
  )
  ipcMain.handle(
    IPC.planning.execRestore,
    (_e, folder: unknown, id: unknown, task: unknown, force: unknown) =>
      planningExec.restoreTask(folder, id, task, force),
  )
  ipcMain.handle(IPC.planning.execDiff, (_e, folder: unknown, id: unknown, task: unknown) =>
    planningExec.taskDiff(folder, id, task),
  )
  ipcMain.handle(IPC.planning.execReload, (_e, folder: unknown, id: unknown) =>
    planningExec.reloadTasks(folder, id),
  )
  ipcMain.handle(IPC.planning.bugs, (_e, folder: unknown, id: unknown) => planningExec.readBugs(folder, id))
  ipcMain.handle(IPC.planning.scripts, (_e, folder: unknown, id: unknown) =>
    planningExec.scriptsInfo(folder, id),
  )
  ipcMain.handle(IPC.planning.checksSet, (_e, folder: unknown, id: unknown, checks: unknown) =>
    planningExec.setChecks(folder, id, checks),
  )
  const planningSink = (sender: Electron.WebContents) => (progress: PlanningProgress) => {
    if (!sender.isDestroyed()) sender.send(IPC.events.planningProgress, progress)
  }
  ipcMain.handle(IPC.planning.checksRun, (e, folder: unknown, id: unknown, task: unknown, run: unknown) =>
    planningExec.checkNow(folder, id, task, run, planningSink(e.sender)),
  )
  ipcMain.handle(IPC.planning.taskFix, (e, folder: unknown, id: unknown, task: unknown, run: unknown) =>
    planningExec.fixTask(folder, id, task, run, planningSink(e.sender)),
  )
  ipcMain.handle(IPC.planning.install, (e, folder: unknown, id: unknown, item: unknown, run: unknown) =>
    planningExec.install(folder, id, item, run, planningSink(e.sender)),
  )
  ipcMain.handle(IPC.planning.installReject, (_e, folder: unknown, id: unknown, item: unknown) =>
    planningExec.rejectInstall(folder, id, item),
  )
  ipcMain.handle(IPC.planning.closingInfo, (_e, folder: unknown, id: unknown) =>
    planningClosing.closingInfo(folder, id),
  )
  ipcMain.handle(IPC.planning.validate, (_e, folder: unknown, id: unknown) =>
    planningClosing.validate(folder, id),
  )
  ipcMain.handle(IPC.planning.problem, (_e, folder: unknown, id: unknown, text: unknown) =>
    planningClosing.reportProblem(folder, id, text),
  )
  ipcMain.handle(IPC.planning.docSkip, (_e, folder: unknown, id: unknown, name: unknown) =>
    planningClosing.skipDoc(folder, id, name),
  )
  ipcMain.handle(IPC.planning.finish, (_e, folder: unknown, id: unknown, remove: unknown) =>
    planningClosing.finish(folder, id, remove),
  )
  ipcMain.handle(IPC.planning.draft, (_e, folder: unknown, id: unknown, name: unknown, content: unknown) =>
    planningDocs.saveDraft(folder, id, name, content),
  )
  ipcMain.handle(IPC.planning.answers, (_e, folder: unknown, id: unknown, answers: unknown) =>
    planningDocs.saveAnswers(folder, id, answers),
  )
  ipcMain.handle(IPC.planning.adopt, (_e, folder: unknown, id: unknown, name: unknown) =>
    planningDocs.adoptDoc(folder, id, name),
  )
  ipcMain.handle(IPC.planning.approve, (_e, folder: unknown, id: unknown, name: unknown, over: unknown) =>
    planningDocs.approveDoc(folder, id, name, over),
  )
  ipcMain.handle(IPC.ide.pickFolder, (event) => pickDirectory(event, 'Scegli la cartella di lavoro'))
  ipcMain.handle(IPC.ide.list, (_e, root: unknown, rel: unknown) => ideList(root, rel))
  ipcMain.handle(IPC.ide.create, (_e, root: unknown, parentRel: unknown, name: unknown, kind: unknown) =>
    ideCreate(root, parentRel, name, kind),
  )
  ipcMain.handle(IPC.ide.rename, (_e, root: unknown, rel: unknown, name: unknown) =>
    ideRename(root, rel, name),
  )
  ipcMain.handle(IPC.ide.copy, (_e, root: unknown, fromRel: unknown, toDirRel: unknown) =>
    ideCopy(root, fromRel, toDirRel),
  )
  ipcMain.handle(IPC.ide.trash, (_e, root: unknown, rel: unknown) => ideTrash(root, rel))
  ipcMain.handle(IPC.ide.delete, (_e, root: unknown, rel: unknown) => ideDelete(root, rel))
  ipcMain.handle(IPC.ide.read, (_e, root: unknown, rel: unknown) => ideRead(root, rel))
  ipcMain.handle(IPC.repoDocs.list, (_e, root: unknown) => listRepoDocs(root))
  ipcMain.handle(IPC.slides.start, (_e, root: unknown, rel: unknown, index: unknown) =>
    startSlides(root, rel, index),
  )
  ipcMain.handle(IPC.slides.state, (_e, id: unknown) => slideState(String(id)))
  ipcMain.handle(IPC.slides.go, (_e, id: unknown, index: unknown) => goSlide(String(id), index))
  ipcMain.handle(IPC.slides.end, (_e, id: unknown) => endSlides(String(id)))
  ipcMain.handle(IPC.slides.openComments, (_e, root: unknown, rel: unknown) => openSlideComments(root, rel))
  ipcMain.handle(IPC.slides.ai, (_e, request: unknown) => {
    if (!request || typeof request !== 'object') throw new Error('Richiesta non valida.')
    return runSlideAi(request as SlideAiRequest)
  })
  ipcMain.handle(IPC.slides.commentList, (_e, root: unknown, rel: unknown) =>
    listSlideComments(String(root), String(rel)),
  )
  ipcMain.handle(IPC.slides.commentSave, (_e, root: unknown, rel: unknown, input: unknown) => {
    if (!input || typeof input !== 'object') throw new Error('Commento non valido.')
    return addSlideComment(String(root), String(rel), input as SlideCommentInput)
  })
  ipcMain.handle(
    IPC.slides.commentResolve,
    (_e, root: unknown, rel: unknown, id: unknown, resolved: unknown) =>
      updateSlideComment(String(root), String(rel), String(id), { resolved: resolved === true }),
  )
  ipcMain.handle(IPC.slides.commentRemove, (_e, root: unknown, rel: unknown, id: unknown) =>
    updateSlideComment(String(root), String(rel), String(id), 'remove'),
  )
  ipcMain.handle(IPC.ide.save, (_e, root: unknown, rel: unknown, content: unknown, expected: unknown) =>
    ideSave(root, rel, content, expected),
  )
  ipcMain.handle(IPC.ide.scripts, (_e, root: unknown) => ideScripts(root))
  ipcMain.handle(IPC.ide.ai, (_e, input: unknown) => ideAiEdit(input))
  ipcMain.handle(IPC.ide.review, (_e, input: unknown) => ideAiReview(input))
  ipcMain.handle(IPC.ide.aiCancel, () => ideAiCancel())
  ipcMain.handle(IPC.ide.search, (_e, root: unknown, query: unknown, opts: unknown) =>
    ideSearch(root, query, opts),
  )
  ipcMain.handle(
    IPC.ide.replace,
    (_e, root: unknown, q: unknown, rep: unknown, opts: unknown, paths: unknown) =>
      ideReplace(root, q, rep, opts, paths),
  )
  ipcMain.handle(IPC.ide.claudeState, () => claudeExecState())
  ipcMain.handle(IPC.ide.script, async (event, root: unknown, name: unknown, input: unknown) =>
    startCommandTerminal(input, await ideScriptCommand(root, name), terminalOwner(event)),
  )
  ipcMain.handle(IPC.claudeCode.state, () => claudeCodeState())
  ipcMain.handle(IPC.claudeCode.projects, () => history.claudeProjects())
  ipcMain.handle(IPC.claudeCode.memory, (_e, id: unknown) => history.claudeMemory(id))
  ipcMain.handle(IPC.claudeCode.sessions, (_e, id: unknown) => history.claudeSessions(id))
  ipcMain.handle(IPC.claudeCode.deleteSession, (_e, id: unknown, sessionId: unknown) =>
    history.claudeDeleteSession(id, sessionId),
  )
  ipcMain.handle(IPC.claudeCode.session, (_e, id: unknown, sessionId: unknown) =>
    history.claudeSession(id, sessionId),
  )
  ipcMain.handle(IPC.nodePackages.install, (event, runId: string, spec: unknown) =>
    installGlobalPackage(String(runId ?? ''), spec, (out) => {
      if (!event.sender.isDestroyed()) event.sender.send(IPC.events.nodeInstallOutput, out)
    }),
  )
  ipcMain.handle(IPC.assist.init, (event) => assistInit(event.sender))
  ipcMain.handle(IPC.assist.run, (_e, req: unknown) => assistRun(req))
  ipcMain.handle(IPC.textToCode.sql, (_e, input: unknown) => sqlFromText(input))
  ipcMain.handle(IPC.textToCode.code, (_e, input: unknown) => codeFromText(input))
  ipcMain.handle(IPC.contextMenu.pick, (event, action: unknown) => contextMenuPick(event.sender, action))
  ipcMain.handle(IPC.contextMenu.close, (event) => contextMenuClose(event.sender))
  ipcMain.handle(IPC.contextMenu.fit, (event, height: unknown) => contextMenuFit(event.sender, height))
  ipcMain.handle(IPC.nodePackages.modulesList, () => nodeModulesList())
  ipcMain.handle(IPC.nodePackages.modulesSize, (_e, id: unknown) => nodeModulesSize(id))
  ipcMain.handle(IPC.nodePackages.modulesRemove, (_e, id: unknown) => nodeModulesRemove(id))
  ipcMain.handle(IPC.ports.list, () => listPorts())
  ipcMain.handle(IPC.ports.kill, (_e, pid: unknown) => killPort(pid))
  ipcMain.handle(IPC.nodePackages.stop, (_e, runId: string) => stopGlobalInstall(String(runId ?? '')))
  ipcMain.handle(IPC.nodeVersions.state, () => nodeVersionsState())
  ipcMain.handle(IPC.nodeVersions.refreshPath, () => nodeVersionsRefreshPath())
  ipcMain.handle(IPC.nodeVersions.installTools, (_e, manager: unknown, version: unknown, tools: unknown) =>
    nodeVersionsInstallTools(manager, version, tools),
  )
  ipcMain.handle(IPC.nodeVersions.toolStatus, (_e, manager: unknown, version: unknown) =>
    nodeVersionsToolStatus(manager, version),
  )
  ipcMain.handle(
    IPC.nodeVersions.updateTool,
    (_e, manager: unknown, version: unknown, name: unknown, to: unknown) =>
      nodeVersionsUpdateTool(manager, version, name, to),
  )
  ipcMain.handle(IPC.nodeVersions.available, (_e, manager: unknown) => nodeVersionsAvailable(manager))
  ipcMain.handle(IPC.nodeVersions.run, (_e, manager: unknown, action: NodeVersionAction, version: unknown) =>
    nodeVersionsRun(manager, action, version),
  )
  const runTray = createTrayRunner(showMainWindow)
  const trayIds = new Set(TRAY_ITEMS.map((i) => i.id))
  ipcMain.handle(IPC.quick.run, (_event, id: string) => {
    if (typeof id === 'string' && trayIds.has(id)) runTray(id)
  })
  ipcMain.handle(IPC.quick.ask, (_event, text: string) => {
    const question = String(text ?? '').trim()
    if (question) openMain({ view: 'chat', text: question.slice(0, 20_000) })
  })
  // ───── Allarmi (sveglie con notifica) ─────
  ipcMain.handle(IPC.timers.list, () => getStorage().listTimers())
  ipcMain.handle(IPC.timers.save, async (_event, timer: CountdownTimer) => {
    const saved = await getStorage().saveTimer(timer)
    await refreshTimers()
    return saved
  })
  ipcMain.handle(IPC.timers.remove, async (_event, id: string) => {
    await getStorage().removeTimer(String(id ?? ''))
    await refreshTimers()
  })
  // ───── Cronologia appunti (Strumenti) ─────
  // ───── Barra di sistema ─────
  ipcMain.handle(IPC.bar.state, () => currentBarSettings())
  ipcMain.handle(IPC.bar.run, (_event, id: unknown) => runBarAction(String(id ?? '')))
  ipcMain.handle(IPC.bar.displays, () => listBarDisplays())
  ipcMain.handle(IPC.barEvents.today, () => listTodayEvents())
  ipcMain.handle(IPC.barEvents.act, (_event, id: unknown) => actOnEvent(String(id ?? ''), showMainWindow))
  ipcMain.handle(IPC.barEvents.close, () => closeEventsPopover())
  ipcMain.handle(IPC.barEvents.openSection, (_event, section: unknown) => {
    if (!isBarSection(section)) throw new Error('Sezione non valida.')
    openBarSection(section, showMainWindow)
  })
  ipcMain.handle(IPC.barEvents.notifyRoute, () => readNotifyRoute())
  ipcMain.handle(IPC.barEvents.setNotifyRoute, async (_event, route: unknown) => {
    if (!isNotifyRoute(route)) throw new Error('Percorso delle notifiche non valido.')
    await writeNotifyRoute(route)
  })
  ipcMain.handle(IPC.barEvents.musicState, () => getMusicSnapshot())
  ipcMain.handle(IPC.barEvents.publishMusic, (_event, snapshot: unknown) => setMusicSnapshot(snapshot))
  ipcMain.handle(IPC.barEvents.recordingState, () => getRecordingSnapshot())
  ipcMain.handle(IPC.barEvents.publishRecording, (_event, snapshot: unknown) =>
    setRecordingSnapshot(snapshot),
  )
  ipcMain.handle(IPC.barEvents.recordingCommand, (_event, command: unknown) =>
    sendRecordingCommand(command, showMainWindow),
  )
  ipcMain.handle(IPC.barEvents.notices, () => recentNotices())
  ipcMain.handle(IPC.barEvents.fit, (event, height: unknown) => fitPopover(event.sender, Number(height)))
  ipcMain.handle(IPC.barEvents.capture, (_event, mode: unknown) => {
    if (!isBarCaptureKind(mode)) throw new Error('Tipo di cattura non valido.')
    return runCaptureFromBar(mode)
  })
  ipcMain.handle(IPC.barEvents.more, () => openBarMore())
  ipcMain.handle(IPC.barEvents.publishTerminals, (_event, terminals: unknown) => setBarTerminals(terminals))
  ipcMain.handle(IPC.barEvents.terminalsState, () => getBarTerminals())
  ipcMain.handle(IPC.barEvents.openTerminal, (_event, terminal: unknown) =>
    openBarTerminal(terminal, showMainWindow),
  )
  ipcMain.handle(IPC.barEvents.openSettings, (_event, category: unknown) => {
    if (!isSettingsCategory(category)) throw new Error('Sottosezione di Impostazioni non valida.')
    openBarSettings(category, showMainWindow)
  })
  ipcMain.handle(IPC.barEvents.moreItems, () => barMoreItems())
  ipcMain.handle(IPC.clipboardHistory.list, (_event, query: unknown) =>
    listClips(typeof query === 'string' ? query.slice(0, 200) : ''),
  )
  ipcMain.handle(IPC.clipboardHistory.copy, (_event, id: unknown) => copyClip(String(id ?? '')))
  ipcMain.handle(IPC.clipboardHistory.remove, (_event, id: unknown) => removeClipEntry(String(id ?? '')))
  ipcMain.handle(IPC.clipboardHistory.pin, (_event, id: unknown) => pinClip(String(id ?? '')))
  ipcMain.handle(IPC.clipboardHistory.clear, () => clearClipHistory())
  ipcMain.handle(IPC.clipboardHistory.prefs, (_event, prefs: unknown) => setClipPrefs(prefs))
  ipcMain.handle(IPC.diagrams.list, () => getStorage().listDiagrams())
  ipcMain.handle(IPC.diagrams.save, (_event, diagram: Diagram) => getStorage().saveDiagram(diagram))
  ipcMain.handle(IPC.diagrams.remove, (_event, id: string) => getStorage().removeDiagram(String(id ?? '')))
  ipcMain.handle(IPC.diagrams.ai, (_event, input: unknown) => generateDiagram(input))
  setRemoteListener(() => broadcast(IPC.events.remoteChanged))
  ipcMain.handle(IPC.remote.state, () => remoteState())
  ipcMain.handle(IPC.remote.start, (_event, input: RemoteStartInput) => startRemote(input, broadcast))
  ipcMain.handle(IPC.remote.stop, () => stopRemote())
  ipcMain.handle(IPC.remote.revoke, (_event, ip: string) => revokeClient(String(ip ?? '')))
  ipcMain.handle(IPC.remote.files, () => listInbox())
  ipcMain.handle(IPC.music.pickFolder, async (event) => {
    const win = parentOf(event)
    const options: Electron.OpenDialogOptions = {
      title: 'Scegli la cartella con gli MP3',
      properties: ['openDirectory'],
    }
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    return result.canceled ? null : (result.filePaths[0] ?? null)
  })
  ipcMain.handle(IPC.music.list, (_event, folder: unknown) => listMusicFolder(folder))
  ipcMain.handle(IPC.remote.readText, (_event, name: unknown) => readInboxText(String(name ?? '')))
  ipcMain.handle(IPC.remote.addFiles, async (event) => {
    const win = parentOf(event)
    const options: Electron.OpenDialogOptions = {
      title: 'File da rendere disponibili al dispositivo',
      properties: ['openFile', 'multiSelections'],
    }
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    if (!result.canceled) await copyToInbox(result.filePaths)
    return listInbox()
  })
  ipcMain.handle(IPC.remote.removeFile, async (_event, name: string) => {
    await removeFromInbox(String(name ?? ''))
    return listInbox()
  })
  ipcMain.handle(IPC.remote.openFolder, async () => {
    await listInbox()
    await shell.openPath(inboxDir())
  })
  ipcMain.handle(IPC.browser.sites, () => getStorage().listBrowserSites())
  ipcMain.handle(IPC.browser.saveSite, (_event, site: BrowserSite) => {
    const clean = normalizeBrowserSite(site ?? {})
    const error = siteError(clean)
    if (error) throw new Error(error)
    return getStorage().saveBrowserSite(clean)
  })
  ipcMain.handle(IPC.browser.removeSite, (event, id: string) => {
    const siteId = String(id ?? '')
    const win = parentOf(event)
    for (const t of listTabs(win)) if (t.siteId === siteId) closeTab(t.id, win)
    return getStorage().removeBrowserSite(siteId)
  })
  ipcMain.handle(IPC.browser.tabs, (event) => listTabs(parentOf(event)))
  ipcMain.handle(IPC.browser.open, (event, url: string, siteId: string | null) => {
    const win = parentOf(event)
    return win ? createTab(win, String(url ?? ''), typeof siteId === 'string' ? siteId : null) : null
  })
  ipcMain.handle(IPC.browser.show, (event, id: string | null, bounds: unknown) =>
    showTab(parentOf(event), typeof id === 'string' ? id : null, parseBounds(bounds)),
  )
  ipcMain.handle(IPC.browser.navigate, (event, id: string, url: string) =>
    navigateTab(parentOf(event), String(id ?? ''), String(url ?? '')),
  )
  ipcMain.handle(IPC.browser.control, (event, id: string, action: string) => {
    if (!isTabAction(action)) return
    controlTab(parentOf(event), String(id ?? ''), action)
  })
  ipcMain.handle(IPC.browser.close, (event, id: string) => {
    const win = parentOf(event)
    if (win) closeTab(String(id ?? ''), win)
  })
  ipcMain.handle(IPC.browser.clearData, () => clearBrowserData())
  ipcMain.handle(IPC.browser.bookmarks, () => getStorage().listBookmarks())
  ipcMain.handle(IPC.browser.saveBookmark, (_event, bookmark: BrowserSite) => {
    const clean = normalizeBrowserSite(bookmark ?? {})
    const error = siteError(clean)
    if (error) throw new Error(error)
    return getStorage().saveBookmark(clean)
  })
  ipcMain.handle(IPC.browser.removeBookmark, (_event, id: string) =>
    getStorage().removeBookmark(String(id ?? '')),
  )
  ipcMain.handle(IPC.browser.history, () => listHistory())
  ipcMain.handle(IPC.browser.removeHistory, (_event, id: string) => removeHistory(String(id ?? '')))
  ipcMain.handle(IPC.browser.clearHistory, () => clearHistory())
  ipcMain.handle(IPC.browser.mediaPermissions, () => listMediaPermissions())
  ipcMain.handle(IPC.browser.removeMediaPermission, (_event, origin: string) =>
    removeMediaPermission(String(origin ?? '')),
  )
  ipcMain.handle(IPC.browser.aiPreview, (event, tabId: string) =>
    previewBrowserAi(parentOf(event), String(tabId ?? '')),
  )
  ipcMain.handle(IPC.browser.ai, (event, request: unknown) => runBrowserAi(parentOf(event), request))
  ipcMain.handle(IPC.browser.aiSave, async (_event, title: string, url: string, text: string) => {
    const body = String(text ?? '').trim()
    if (!body) throw new Error('Niente da salvare.')
    const docTitle = summaryDocTitle(String(title ?? ''), String(url ?? ''))
    await getStorage().saveDocument(
      newDoc({
        title: docTitle,
        content: summaryDocContent(String(url ?? ''), body.slice(0, 200_000)),
        tags: ['browser', 'riassunto-ai'],
      }),
    )
    broadcast(IPC.events.dataDirChanged)
    return docTitle
  })
  ipcMain.handle(IPC.gcal.state, () => gcalState())
  ipcMain.handle(IPC.gcal.events, () => gcalEvents())
  ipcMain.handle(IPC.gcal.setOptions, (_event, enabled: boolean, interval: number) =>
    gcalSetOptions(enabled === true, Number(interval)),
  )
  ipcMain.handle(IPC.gcal.saveCalendar, (_event, input: GcalCalendarInput) => gcalSaveCalendar(input))
  ipcMain.handle(IPC.gcal.removeCalendar, (_event, id: string) => gcalRemoveCalendar(String(id ?? '')))
  ipcMain.handle(IPC.gcal.sync, () => gcalSync())
  ipcMain.handle(IPC.alarms.list, () => getStorage().listAlarms())
  ipcMain.handle(IPC.alarms.save, async (_event, alarm: Alarm) => {
    // Cambiare orario o giorni riarma la sveglia: l'ultimo squillo non vale più.
    const storage = getStorage()
    const previous = (await storage.listAlarms()).find((a) => a.id === alarm?.id)
    const changed =
      !previous ||
      previous.time !== alarm.time ||
      previous.date !== alarm.date ||
      previous.days.join() !== alarm.days.join() ||
      (!previous.enabled && alarm.enabled)
    return storage.saveAlarm({
      ...alarm,
      lastFiredAt: changed ? null : previous.lastFiredAt,
    })
  })
  ipcMain.handle(IPC.alarms.remove, (_event, id: string) => getStorage().removeAlarm(String(id ?? '')))
  ipcMain.handle(IPC.alarms.test, (_event, alarm: Alarm) => testAlarm(normalizeAlarm(alarm)))
  ipcMain.handle(IPC.updates.check, () => checkForUpdates(true))
  ipcMain.handle(IPC.quick.close, () => closeQuickWindow())
  ipcMain.handle(IPC.quick.open, () => openQuickWindow())
  ipcMain.handle(IPC.data.saveWeek, (_event, key: string, week) => getStorage().saveWeek(key, week))
  ipcMain.handle(IPC.data.deleteWeek, (_event, key: string) => getStorage().deleteWeek(key))

  // ───── Note ─────
  ipcMain.handle(IPC.notes.list, () => getStorage().listNotes())
  ipcMain.handle(IPC.notes.save, async (_event, note: Note) => {
    // Il main imposta updatedAt: il renderer non può falsificarlo.
    const saved = await getStorage().saveNote(note)
    if (saved.deletedAt) closeStickyWindow(saved.id) // una nota nel cestino non resta sul desktop
    broadcast(IPC.events.notesChanged)
    return saved
  })
  ipcMain.handle(IPC.notes.remove, async (_event, id: string) => {
    await getStorage().removeNote(id)
    await removeTaskAttachments(id).catch(() => undefined) // i file allegati vanno via con la nota
    closeStickyWindow(id) // chiude il post-it solo dopo che il file è stato eliminato
    broadcast(IPC.events.notesChanged)
  })

  // ───── AI ─────
  ipcMain.handle(IPC.ai.tools, (_event, kind: unknown, prompt: unknown) => runToolsAi(kind, prompt))
  ipcMain.handle(IPC.ai.engine, () => defaultEngine())
  ipcMain.handle(IPC.ai.setEngine, async (_e, value: unknown) => {
    const engine = await setAiEngine(value)
    broadcast(IPC.events.aiEngineChanged)
    return engine
  })
  ipcMain.handle(IPC.ai.status, async () => {
    const s = await getStorage().readSettings()
    return { hasKey: await hasAiKey(), model: s.ai.model }
  })
  ipcMain.handle(IPC.ai.testKey, () => (isLocalEngine(defaultEngine()) ? lmStudioTest() : ai.testKey()))
  ipcMain.handle(IPC.ai.models, () => ai.listModels())
  ipcMain.handle(IPC.ai.usage, () => aiUsage.readUsage())
  ipcMain.handle(IPC.ai.usageReset, () => aiUsage.resetUsage())
  ipcMain.handle(IPC.ai.estimate, (_event, input) => ai.estimateProject(input))
  ipcMain.handle(IPC.ai.summarizeAnalysis, (_event, markdown: unknown) => summarizeAnalysis(markdown))
  ipcMain.handle(IPC.ai.estimateTask, (_event, input: unknown) => estimateTask(input))
  ipcMain.handle(IPC.ai.rewriteTaskText, (_event, input: unknown) => rewriteTaskText(input))
  ipcMain.handle(IPC.ai.refineEstimate, (_event, input) => ai.refineEstimate(input))
  ipcMain.handle(IPC.ai.noteToTask, (_event, input) => ai.noteToTask(input))
  ipcMain.handle(IPC.ai.retrospective, (_event, input) => retrospective(input))
  ipcMain.handle(IPC.ai.planWeek, (_event, input) => ai.planWeek(input))

  // ───── Allegati dei task ─────
  ipcMain.handle(IPC.attachments.pick, async (event, taskId: string) => {
    const win = parentOf(event)
    const options: Electron.OpenDialogOptions = {
      title: 'Scegli i file da allegare',
      properties: ['openFile', 'multiSelections'],
    }
    const picked = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    return picked.canceled ? [] : addFromPaths(taskId, picked.filePaths)
  })
  ipcMain.handle(IPC.attachments.addData, (_event, taskId: string, name: string, data: Uint8Array) =>
    addAttachment(taskId, String(name), data),
  )
  ipcMain.handle(IPC.attachments.read, (_event, taskId: string, id: string) => readAttachment(taskId, id))
  ipcMain.handle(IPC.attachments.open, async (_event, taskId: string, id: string) => {
    const file = await attachmentPath(taskId, id)
    // I file eseguibili non si lanciano mai da qui: si mostrano in Esplora file.
    if (RISKY_EXTENSIONS.test(file)) return shell.showItemInFolder(file)
    const error = await shell.openPath(file)
    if (error) throw new Error(error)
  })
  ipcMain.handle(IPC.attachments.remove, (_event, taskId: string, id: string) => removeAttachment(taskId, id))
  ipcMain.handle(IPC.attachments.removeTask, (_event, taskId: string) => removeTaskAttachments(taskId))
  ipcMain.handle(IPC.attachments.listAll, () => listAllAttachments())
  ipcMain.handle(IPC.attachments.reveal, async (_event, ownerId: string, id: string) =>
    shell.showItemInFolder(await attachmentPath(ownerId, id)),
  )
  ipcMain.handle(IPC.attachments.copy, (_event, from: string, to: string, ids: unknown) =>
    copyAttachments(String(from), String(to), ids),
  )

  // ───── Backup ZIP di tutti i dati ─────
  ipcMain.handle(IPC.backup.exportZip, async (event): Promise<BackupResult> => {
    const { dataDir } = appState()
    if (!dataDir) return { ok: false, message: 'Nessuna cartella dati.' }
    const win = parentOf(event)
    const options: Electron.SaveDialogOptions = {
      title: 'Esporta i dati di Dev Hub',
      defaultPath: backupFileName(),
      filters: [{ name: 'Archivio ZIP', extensions: ['zip'] }],
    }
    const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) return { ok: false, message: '' }
    try {
      const { data, files } = await createBackupZip(dataDir)
      await writeFile(result.filePath, data)
      return {
        ok: true,
        message: `Esportati ${files} file in ${path.basename(result.filePath)}.`,
      }
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : 'Esportazione non riuscita.',
      }
    }
  })
  ipcMain.handle(IPC.backup.importZip, async (event): Promise<BackupResult> => {
    const { dataDir } = appState()
    if (!dataDir) return { ok: false, message: 'Nessuna cartella dati.' }
    const win = parentOf(event)
    const options: Electron.OpenDialogOptions = {
      title: 'Importa i dati di Dev Hub',
      properties: ['openFile'],
      filters: [{ name: 'Archivio ZIP', extensions: ['zip'] }],
    }
    const picked = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    const file = picked.canceled ? undefined : picked.filePaths[0]
    if (!file) return { ok: false, message: '' }
    try {
      const { files } = await restoreBackupZip(dataDir, new Uint8Array(await readFile(file)))
      broadcast(IPC.events.dataDirChanged)
      broadcast(IPC.events.notesChanged)
      return {
        ok: true,
        message: `Importati ${files} file. I dati precedenti sono in backups/prima-import-….`,
      }
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : 'Importazione non riuscita.',
      }
    }
  })

  // ───── File di testo (export/import .ics, .md) ─────
  ipcMain.handle(
    IPC.files.saveText,
    async (event, defaultName: string, content: string, filterName: string, ext: string) => {
      const win = parentOf(event)
      const options: Electron.SaveDialogOptions = {
        defaultPath: defaultName,
        filters: [{ name: filterName, extensions: [ext] }],
      }
      const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options)
      if (result.canceled || !result.filePath) return false
      await writeFile(result.filePath, content, 'utf-8')
      return true
    },
  )
  ipcMain.handle(IPC.files.openText, async (event, filterName: string, exts: string[]) => {
    const win = parentOf(event)
    const options: Electron.OpenDialogOptions = {
      properties: ['openFile'],
      filters: [{ name: filterName, extensions: exts }],
    }
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    const file = result.canceled ? undefined : result.filePaths[0]
    if (!file) return null
    return {
      name: path.basename(file),
      content: await readFile(file, 'utf-8'),
    }
  })

  // ───── Post-it ─────
  ipcMain.handle(IPC.sticky.open, (_event, id: string) => openStickyWindow(id))
  ipcMain.handle(IPC.sticky.toggleCollapse, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    return win ? toggleCollapse(win) : false
  })
  ipcMain.handle(IPC.sticky.convertToTask, (_event, id: string) => {
    if (typeof id !== 'string' || !ID_PATTERN.test(id)) throw new Error('ID nota non valido.')
    const win = showMainWindow()
    win.webContents.send(IPC.events.convertNote, id)
  })
  ipcMain.handle(IPC.sticky.isCollapsed, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    return win ? isCollapsed(win) : false
  })
}
