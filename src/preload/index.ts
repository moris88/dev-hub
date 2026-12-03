import { type DesktopApi, IPC } from '@shared/ipc'
import { contextBridge, ipcRenderer } from 'electron'

const invoke = <T>(channel: string, ...args: unknown[]): Promise<T> => ipcRenderer.invoke(channel, ...args)

const subscribe = (channel: string, listener: () => void) => {
  const handler = () => listener()
  ipcRenderer.on(channel, handler)
  return () => {
    ipcRenderer.removeListener(channel, handler)
  }
}

// Espone solo le funzioni previste. Il renderer non ottiene ipcRenderer né Node.
const api: DesktopApi = {
  app: {
    getState: () => invoke(IPC.app.getState),
    pickDirectory: () => invoke(IPC.app.pickDirectory),
    setDataDir: (dir) => invoke(IPC.app.setDataDir, dir),
    openDataDir: () => invoke(IPC.app.openDataDir),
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
    testKey: () => invoke(IPC.ai.testKey),
    estimate: (input) => invoke(IPC.ai.estimate, input),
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
  docs: {
    list: () => invoke(IPC.docs.list),
  },
  colorPicker: {
    pick: () => invoke(IPC.colorPicker.pick),
    shot: () => invoke(IPC.colorPicker.shot),
    done: (hex) => invoke(IPC.colorPicker.done, hex),
  },
  updates: {
    check: () => invoke(IPC.updates.check),
  },
  quick: {
    saveNote: (text) => invoke(IPC.quick.saveNote, text),
    saveTask: (title) => invoke(IPC.quick.saveTask, title),
    close: () => invoke(IPC.quick.close),
    open: () => invoke(IPC.quick.open),
  },
  onNotesChanged: (listener) => subscribe(IPC.events.notesChanged, listener),
  onDataDirChanged: (listener) => subscribe(IPC.events.dataDirChanged, listener),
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
