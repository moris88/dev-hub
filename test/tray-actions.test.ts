import { beforeEach, describe, expect, it, vi } from 'vitest'

const sent: [string, unknown][] = []
const saved: { notes: unknown[]; docs: unknown[]; timers: unknown[] } = {
  notes: [],
  docs: [],
  timers: [],
}
const sticky: string[] = []
let hasData = true

vi.mock('electron', () => ({
  clipboard: { write: async (i: unknown) => void sent.push(['clipboard', i]) },
  ClipboardItem: class {},
  Notification: Object.assign(
    class {
      show() {
        sent.push(['notify', null])
      }
    },
    { isSupported: () => true },
  ),
  BrowserWindow: {
    getFocusedWindow: () => null,
    getAllWindows: () => [
      {
        isDestroyed: () => false,
        isVisible: () => true,
        isMinimized: () => false,
        webContents: { send: (c: string) => sent.push([c, null]) },
      },
    ],
  },
}))
vi.mock('../src/main/services/app-config', () => ({
  hasStorage: () => hasData,
  getStorage: () => ({
    saveNote: async (n: { id: string }) => {
      saved.notes.push(n)
      return n
    },
    saveTimer: async (t: unknown) => {
      saved.timers.push(t)
      return t
    },
    saveDocument: async (d: { id: string }) => {
      saved.docs.push(d)
      return d
    },
  }),
}))
vi.mock('../src/main/services/attachments', () => ({
  addAttachment: async (owner: string, name: string) => {
    sent.push(['allegato', `${owner}/${name}`])
    return {
      id: 'file-1',
      name,
      mime: 'image/png',
      size: 3,
      addedAt: '2026-12-05T10:00:00.000Z',
    }
  },
}))
vi.mock('../src/main/services/quick-capture', () => ({
  openQuickWindow: () => sent.push(['quick', null]),
}))
vi.mock('../src/main/services/screen-capture', () => ({
  capture: async (m: { kind: string }) =>
    m.kind === 'region' ? [] : [{ name: 'tray-test-cattura.png', png: Buffer.from([1, 2, 3]) }],
}))
vi.mock('../src/main/services/timers', () => ({
  refreshTimers: async () => undefined,
}))
vi.mock('../src/main/services/sticky-manager', () => ({
  openStickyWindow: (id: string) => sticky.push(id),
}))

import { createTrayRunner } from '../src/main/services/tray-actions'

const flush = () => new Promise((r) => setTimeout(r, 0))

describe('azioni del menu dell’area di notifica', () => {
  const main = {
    webContents: { send: (c: string, t: unknown) => sent.push([c, t]) },
  }
  let run: (id: string) => void
  beforeEach(() => {
    sent.length = 0
    saved.notes = []
    saved.docs = []
    saved.timers = []
    sticky.length = 0
    hasData = true
    run = createTrayRunner(() => main as never)
  })

  it('«Apri …» manda l’app sulla sezione giusta', () => {
    run('open-git')
    expect(sent).toContainEqual(['events:quick-open', { view: 'git' }])
  })
  it('nuova nota: la salva e apre il post-it', async () => {
    run('new-note')
    await flush()
    expect(saved.notes).toHaveLength(1)
    expect(sticky).toEqual([(saved.notes[0] as { id: string }).id])
  })
  it('nuovo documento: lo salva e apre la sezione Documenti su quel documento', async () => {
    run('new-doc')
    await flush()
    const id = (saved.docs[0] as { id: string }).id
    expect(sent).toContainEqual(['events:quick-open', { view: 'docs', id }])
  })
  it('cattura: salva negli Allegati, copia negli appunti e apre la sezione; se annulli non fa nulla', async () => {
    run('capture-region')
    await flush()
    expect(sent.some(([c]) => c === 'notify')).toBe(false)
    run('capture-all')
    await new Promise((r) => setTimeout(r, 30))
    expect(sent.map(([c]) => c)).toEqual(expect.arrayContaining(['clipboard', 'notify']))
    expect(sent).toContainEqual(['allegato', 'catture/tray-test-cattura.png'])
    expect(sent).toContainEqual(['events:quick-open', { view: 'attachments', id: 'file-1' }])
  })
  it('timer: parte un countdown della durata scelta e le finestre si aggiornano', async () => {
    run('timer-15')
    await flush()
    await flush()
    const t = saved.timers[0] as { durationSec: number; state: string }
    expect(t.durationSec).toBe(900)
    expect(t.state).toBe('running')
    expect(sent.map(([c]) => c)).toContain('events:alarms-changed')
  })
  it('senza cartella dati non crea nulla', async () => {
    hasData = false
    run('new-note')
    await flush()
    expect(saved.notes).toHaveLength(0)
  })
})
