// @vitest-environment jsdom

import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { getDefaultStore } from 'jotai'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DataStorage } from '../src/main/services/storage'
import { App } from '../src/renderer/src/App'
import { QuickCapture } from '../src/renderer/src/modules/quick/QuickCapture'
import { viewAtom } from '../src/renderer/src/store/atoms'
import { newNote, newTask } from '../src/shared/factories'
import { DEFAULT_GIT_SETTINGS } from '../src/shared/git'
import { DEFAULT_MASCOT } from '../src/shared/mascot'
import { DEFAULT_SETTINGS } from '../src/shared/planner/scheduler'
import { DEFAULT_REMINDERS } from '../src/shared/types'

const snapshot = {
  settings: {
    ai: { hasKey: true, model: 'm', systemPrompt: '' },
    planner: DEFAULT_SETTINGS,
    reminders: DEFAULT_REMINDERS,
    tray: { items: ['open-app', 'quick'] },
    mascot: DEFAULT_MASCOT,
    retrospectiveAlertWeek: '',
    git: DEFAULT_GIT_SETTINGS,
  },
  projects: [],
  sprints: [],
  tasks: [],
  estimates: [],
  notes: [],
  weeks: {},
}

let snap: unknown = snapshot
let quickListener: ((t: { view: string; id?: string; text?: string }) => void) | null = null

function desktop() {
  const noop = () => () => undefined
  return new Proxy(
    {
      app: {
        getState: async () => ({
          dataDir: 'C:/x',
          dataDirOk: true,
          suggestedDir: 'C:/y',
          version: '0.1.0',
          buildDate: '2026-12-04T10:00:00.000Z',
        }),
      },
      data: {
        loadAll: async () => snap,
        writeCollection: async () => undefined,
        saveSettings: async () => snapshot.settings,
        saveWeek: async () => undefined,
        deleteWeek: async () => undefined,
      },
      notes: { list: async () => [] },
      analyses: {
        list: async () => [],
        save: async (a: unknown) => a,
        remove: async () => undefined,
      },
      // I metodi dell'AI restano finti (undefined) come per le aree non simulate.
      ai: new Proxy({ engine: async () => 'api' } as Record<string, unknown>, {
        get: (t, k: string) => (k in t ? t[k] : async () => undefined),
      }),
      browser: {
        mediaPermissions: async () => [],
        removeMediaPermission: async () => [],
        sites: async () => [],
        bookmarks: async () => [],
        history: async () => [],
        tabs: async () => [],
        show: async () => undefined,
        onTab: noop,
        onOpened: noop,
      },
      onNotesChanged: noop,
      onCloseRequest: noop,
      onMascotBubble: noop,
      onDataDirChanged: noop,
      barEvents: {
        today: async () => [],
        publishMusic: async () => undefined,
        publishRecording: async () => undefined,
        publishTerminals: async () => undefined,
        onMusic: noop,
        onRecordingChanged: noop,
        onTerminals: noop,
        onOpen: noop,
      },
      onMusicCommand: () => noop,
      onRecordingCommand: () => noop,
      onAiEngineChanged: noop,
      onAlarmsChanged: noop,
      onGcalChanged: noop,
      gcal: {
        state: async () => ({
          enabled: false,
          intervalMinutes: 0,
          calendars: [],
          lastSyncAt: null,
          lastErrors: [],
          lastCount: 0,
          lastSkipped: 0,
        }),
        events: async () => [],
        setOptions: async () => undefined,
        saveCalendar: async () => undefined,
        removeCalendar: async () => undefined,
        sync: async () => ({ count: 0, skipped: 0, errors: [] }),
      },
      onConvertNote: noop,
      onQuickOpen: (l: typeof quickListener) => {
        quickListener = l
        return () => undefined
      },
    },
    {
      get: (t, k) => (k in t ? (t as never)[k] : new Proxy({}, { get: () => async () => undefined })),
    },
  )
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  // lo stato Jotai è condiviso: una sezione lasciata aperta non deve entrare nel test successivo
  getDefaultStore().set(viewAtom, 'dashboard')
})

async function oldFormatSnapshot() {
  // Dati salvati da una versione precedente: task senza timeEntries/recurrence/attachments.
  const dir = mkdtempSync(join(tmpdir(), 'devhub-'))
  const old = {
    id: 't1',
    title: 'Vecchio task',
    description: '',
    completed: false,
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: null,
    completedAt: null,
    dueDate: '2026-12-05',
    notify: true,
    priority: 'high',
    status: 'progress',
    projectId: 'p1',
    sprintId: 's1',
    estimateMinutes: 90,
    noteId: null,
    estimateId: null,
    deletedAt: null,
  }
  writeFileSync(join(dir, 'tasks.json'), JSON.stringify({ schemaVersion: 1, items: [old] }))
  writeFileSync(
    join(dir, 'projects.json'),
    JSON.stringify({
      schemaVersion: 1,
      items: [
        {
          id: 'p1',
          name: 'Prog',
          description: '',
          color: '#338ced',
          status: 'active',
          plannerPriority: 'P1',
          createdAt: '2026-11-01T10:00:00.000Z',
          updatedAt: null,
          deletedAt: null,
        },
      ],
    }),
  )
  writeFileSync(
    join(dir, 'sprints.json'),
    JSON.stringify({
      schemaVersion: 1,
      items: [
        {
          id: 's1',
          projectId: 'p1',
          name: 'Sprint 1',
          status: 'active',
          startDate: '2026-11-25',
          endDate: '2026-12-09',
          createdAt: '2026-11-01T10:00:00.000Z',
          deletedAt: null,
        },
      ],
    }),
  )
  const storage = new DataStorage(dir)
  await storage.init()
  return storage.loadAll()
}

// La presentazione all'avvio (3,6 s) è disattivata nei test: l'app appare subito.
vi.mock('../src/renderer/src/lib/startup', () => ({
  INTRO_MS: 0,
  VIEWS_DELAY_MS: 0,
  useIntroDone: () => true,
}))

vi.mock('@xterm/xterm', () => ({
  Terminal: class {
    cols = 80
    rows = 24
    options = {}
    element?: HTMLElement
    loadAddon() {}
    attachCustomKeyEventHandler() {}
    onData() {}
    onResize() {}
    open(host: HTMLElement) {
      this.element = host
    }
    write() {}
    focus() {}
    dispose() {}
  },
}))
vi.mock('@xterm/addon-fit', () => ({
  FitAddon: class {
    fit() {}
  },
}))

/** Apre un menu a tendina (es. «Altro» della repo Git) e sceglie una voce. */
async function pickSync(entry: RegExp) {
  await act(
    async () =>
      void fireEvent.click(
        screen.getByRole('button', {
          name: /^Sincronizza|^(Fetch|Pull|Push)…/,
        }),
      ),
  )
  await act(
    async () =>
      void fireEvent.click(
        screen.getByRole(/Solo|Rebase|Merge/.test(entry.source) ? 'menuitemradio' : 'menuitem', {
          name: entry,
        }),
      ),
  )
}

async function githubEntry() {
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: /^Apri in…/ })))
  return screen.getByRole('menuitem', { name: /^GitHub/ }) as HTMLButtonElement
}

/** Sceglie la cartella di lavoro dal popup della barra laterale («Sfoglia…»). */
async function pickWorkFolder(dir: string) {
  const d = (window as unknown as { desktop: Record<string, unknown> }).desktop
  d.ide = { pickFolder: async () => dir }
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Cartella di lavoro' })))
  await act(
    async () =>
      void fireEvent.click(
        within(screen.getByRole('dialog')).getByRole('button', {
          name: 'Sfoglia…',
        }),
      ),
  )
  await act(async () => void (await new Promise((r) => setTimeout(r, 0))))
}

async function pickMenu(menu: string, entry: RegExp) {
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${menu}`) })))
  await act(async () => void fireEvent.click(screen.getByRole('menuitem', { name: entry })))
}

describe('smoke: l’app si avvia e mostra le viste', () => {
  it.each(['vuoto', 'dati vecchi'])(
    'rende ogni vista senza errori (%s)',
    async (kind) => {
      snap = kind === 'vuoto' ? snapshot : await oldFormatSnapshot()
      const errors: unknown[] = []
      vi.spyOn(console, 'error').mockImplementation((...a) => errors.push(a))
      ;(window as unknown as { desktop: unknown }).desktop = desktop()
      window.matchMedia ??= (() => ({
        matches: false,
        addEventListener() {},
        removeEventListener() {},
      })) as never
      Element.prototype.scrollIntoView ??= () => undefined
      await act(async () => {
        render(<App />)
      })
      await act(async () => {
        await new Promise((r) => setTimeout(r, 50))
      })
      expect(document.body.textContent?.length).toBeGreaterThan(20)
      for (const name of [
        /stime/i,
        /progetti|task/i,
        /calendario|planner/i,
        /note/i,
        /impostazioni/i,
        /dashboard/i,
      ]) {
        const btn = screen.queryAllByRole('button', { name })[0]
        if (btn)
          await act(async () => {
            fireEvent.click(btn)
          })
        expect(document.body.textContent?.length).toBeGreaterThan(20)
      }
      expect(errors).toEqual([])
    },
    20_000,
  )
})

describe('ferie inserite in anticipo', () => {
  it('aggiunge un periodo di ferie tra tre settimane e lo elenca', async () => {
    snap = snapshot
    ;(window as unknown as { desktop: unknown }).desktop = desktop()
    window.matchMedia ??= (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    })) as never
    Element.prototype.scrollIntoView ??= () => undefined
    await act(async () => {
      render(<App />)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    await act(async () => {
      fireEvent.click(
        screen.getAllByRole('button', {
          name: /calendario/i,
        })[0] as HTMLElement,
      )
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /permessi e ferie/i }))
    })
    const future = new Date()
    future.setDate(future.getDate() + 21)
    const iso = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const end = new Date(future)
    end.setDate(end.getDate() + 6)
    const dates = document.querySelectorAll('input[type="date"]')
    await act(async () => {
      fireEvent.change(dates[0] as HTMLInputElement, {
        target: { value: iso(future) },
      })
      fireEvent.change(dates[1] as HTMLInputElement, {
        target: { value: iso(end) },
      })
      fireEvent.change(screen.getByPlaceholderText(/vacanze di natale/i), {
        target: { value: 'Vacanze test' },
      })
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^aggiungi/i }))
    })
    const items = screen.getAllByText('Vacanze test')
    expect(items.length).toBeGreaterThanOrEqual(3) // almeno 3 giorni lavorativi su 7
  })
})

describe('meeting ed emergenze inseriti in anticipo', () => {
  const setup = async (view: RegExp) => {
    snap = snapshot
    ;(window as unknown as { desktop: unknown }).desktop = desktop()
    window.matchMedia ??= (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    })) as never
    Element.prototype.scrollIntoView ??= () => undefined
    await act(async () => {
      render(<App />)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    await act(async () => {
      fireEvent.click(
        screen.getAllByRole('button', {
          name: /calendario/i,
        })[0] as HTMLElement,
      )
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: view }))
    })
    const future = new Date()
    future.setDate(future.getDate() + 28)
    while (![2, 3, 4].includes(future.getDay())) future.setDate(future.getDate() + 1)
    const iso = `${future.getFullYear()}-${String(future.getMonth() + 1).padStart(2, '0')}-${String(future.getDate()).padStart(2, '0')}`
    return iso
  }

  it('programma un meeting tra quattro settimane con un titolo libero', async () => {
    const iso = await setup(/^meeting/i)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^nuovo meeting$/i }))
    })
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Giorno meeting'), {
        target: { value: iso },
      })
      fireEvent.change(screen.getByLabelText('Titolo meeting'), {
        target: { value: '__altro__' },
      })
    })
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Titolo libero del meeting'), {
        target: { value: 'Meeting futuro' },
      })
    })
    expect(screen.queryByLabelText('Ripetizioni settimanali')).toBeNull()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^aggiungi$/i }))
    })
    // Il meeting è in un'altra settimana: «Eventi Programmati» mostra solo quella selezionata.
    expect(screen.queryAllByText('Meeting futuro').length).toBe(0)
  })

  it('il calendario non ha «Modifica con AI» né l’interruttore API / Claude Code della proposta', async () => {
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date(2026, 11, 2, 10, 0, 0),
    })
    await setup(/^priorità progetti/i)
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /^calendario$/i }).at(-1) as HTMLElement)
    })
    expect(screen.queryByRole('button', { name: /modifica con ai/i })).toBeNull()
    expect(screen.getByRole('button', { name: /proponi la settimana con ai/i })).toBeTruthy()
    expect(screen.queryByRole('switch', { name: /claude code/i })).toBeNull()
    vi.useRealTimers()
  }, 20_000)

  it('le emergenze sono una card della kanban con i loro task', async () => {
    // Un mercoledì mattina: la settimana corrente è modificabile.
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date(2026, 11, 2, 10, 0, 0),
    })
    await setup(/^priorità progetti/i)
    expect(screen.queryByRole('button', { name: /^emergenze$/i })).toBeNull()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Sposta Emergenze in P1' }))
    })
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Titolo del task di emergenza'), {
        target: { value: 'Server giù' },
      })
      fireEvent.change(screen.getByLabelText('Ore del task di emergenza'), {
        target: { value: '1' },
      })
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Aggiungi il task di emergenza' }))
    })
    expect(screen.getByLabelText('Ore di Server giù')).toBeTruthy()
    vi.useRealTimers()
  })
})

describe('priorità progetti', () => {
  it('mostra la kanban Da pianificare / P1 / P2 / P3, senza titolo e descrizione', async () => {
    snap = snapshot
    ;(window as unknown as { desktop: unknown }).desktop = desktop()
    window.matchMedia ??= (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    })) as never
    Element.prototype.scrollIntoView ??= () => undefined
    await act(async () => {
      render(<App />)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    await act(async () => {
      fireEvent.click(
        screen.getAllByRole('button', {
          name: /calendario/i,
        })[0] as HTMLElement,
      )
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /priorità progetti/i }))
    })
    expect(screen.getByRole('region', { name: /da pianificare/i })).toBeTruthy()
    for (const priority of ['P1', 'P2', 'P3'])
      expect(screen.getByRole('region', { name: new RegExp(`^${priority} ·`) })).toBeTruthy()
    expect(screen.queryByText(/nome progetto/i)).toBeNull()
    expect(screen.queryByText(/descrizione \/ note/i)).toBeNull()
  })
})

describe('priorità progetti: scelta dei progetti', () => {
  // Data fissa (lunedì mattina): dopo la fine dell'ultimo giorno lavorativo la settimana è in sola lettura.
  afterEach(() => vi.useRealTimers())

  it('qualsiasi progetto attivo è scegliibile in P1', async () => {
    // Il venerdì sera la settimana corrente si chiude (sola lettura): si fissa un mercoledì a metà mattina.
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date(2026, 11, 2, 10, 0, 0),
    })
    const { newProject, newTask } = await import('../src/shared/factories')
    const sito = { ...newProject({ name: 'Sito' }), status: 'active' as const }
    snap = {
      ...snapshot,
      projects: [sito],
      tasks: [
        newTask({
          title: 'Analisi',
          projectId: sito.id,
          estimateMinutes: 120,
          priority: 'low',
        }),
        newTask({ title: 'Bugfix', projectId: sito.id, priority: 'urgent' }),
      ],
    }
    ;(window as unknown as { desktop: unknown }).desktop = desktop()
    window.matchMedia ??= (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    })) as never
    Element.prototype.scrollIntoView ??= () => undefined
    await act(async () => {
      render(<App />)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    await act(async () => {
      fireEvent.click(
        screen.getAllByRole('button', {
          name: /calendario/i,
        })[0] as HTMLElement,
      )
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /priorità progetti/i }))
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Sposta Sito in P1' }))
    })
    expect(screen.getAllByText('Sito').length).toBeGreaterThan(0)
    expect(screen.getByLabelText('Ore settimanali Sito')).toBeTruthy()
    // Niente creazione né ore a mano: si scelgono i task del progetto, in ordine di priorità.
    expect(screen.queryByLabelText('Titolo del nuovo task')).toBeNull()
    const pick = screen.getByLabelText('Aggiungi un task del progetto') as HTMLSelectElement
    expect(pick.options[1]?.textContent).toContain('[Urgente] Bugfix · 30min')
    const analisi = [...pick.options].find((o) => o.textContent?.includes('Analisi'))?.value ?? ''
    await act(async () => {
      fireEvent.change(pick, { target: { value: analisi } })
    })
    expect(screen.getByText('Analisi')).toBeTruthy()
    // Budget di 1 h con 2 h di stime: avviso.
    await act(async () => {
      const budget = screen.getByLabelText('Ore settimanali Sito')
      fireEvent.change(budget, { target: { value: '1' } })
      fireEvent.blur(budget)
    })
    expect(screen.getByRole('alert').textContent).toContain('superano il budget di 1h')
  })
})

describe('form progetto', () => {
  it('permette di inserire i tag, non chiede priorità né sprint', async () => {
    snap = snapshot
    ;(window as unknown as { desktop: unknown }).desktop = desktop()
    window.matchMedia ??= (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    })) as never
    Element.prototype.scrollIntoView ??= () => undefined
    await act(async () => {
      render(<App />)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    await act(async () => {
      fireEvent.click(
        screen.getAllByRole('button', {
          name: /progetti e task/i,
        })[0] as HTMLElement,
      )
    })
    const tab =
      screen.queryByRole('tab', { name: /^progetti/i }) ??
      screen.queryByRole('button', { name: /^progetti$/i })
    if (tab)
      await act(async () => {
        fireEvent.click(tab)
      })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /nuovo progetto/i }))
    })
    expect(screen.queryByText(/priorità di pianificazione/i)).toBeNull()
    expect(screen.getByText(/tag \(separati da virgola\)/i)).toBeTruthy()
    expect(screen.queryByLabelText('Nome sprint')).toBeNull()
  })
})

describe('progetti salvati senza tag', () => {
  it('la scheda Progetti non va in errore', async () => {
    const { newProject } = await import('../src/shared/factories')
    const old = { ...newProject({ name: 'Vecchio' }) } as Record<string, unknown>
    old.tags = undefined
    snap = { ...snapshot, projects: [old] }
    const errors: unknown[] = []
    vi.spyOn(console, 'error').mockImplementation((...a) => errors.push(a))
    ;(window as unknown as { desktop: unknown }).desktop = desktop()
    window.matchMedia ??= (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    })) as never
    Element.prototype.scrollIntoView ??= () => undefined
    await act(async () => {
      render(<App />)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    await act(async () => {
      fireEvent.click(
        screen.getAllByRole('button', {
          name: /progetti e task/i,
        })[0] as HTMLElement,
      )
    })
    const tab = screen.getAllByRole('button').find((button) => button.textContent?.trim() === 'Progetti')
    if (tab)
      await act(async () => {
        fireEvent.click(tab)
      })
    expect(screen.getByText('Vecchio')).toBeTruthy()
    expect(errors).toEqual([])
  })
})

describe('allegati nelle note', () => {
  it('l’editor della nota mostra gli allegati anche per note vecchie senza il campo', async () => {
    const { newNote } = await import('../src/shared/factories')
    const old = { ...newNote({ title: 'Vecchia nota' }) } as Record<string, unknown>
    old.attachments = undefined
    snap = { ...snapshot, notes: [old] }
    const errors: unknown[] = []
    vi.spyOn(console, 'error').mockImplementation((...a) => errors.push(a))
    ;(window as unknown as { desktop: unknown }).desktop = desktop()
    window.matchMedia ??= (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    })) as never
    Element.prototype.scrollIntoView ??= () => undefined
    await act(async () => {
      render(<App />)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /^note/i })[0] as HTMLElement)
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /nuova nota/i }))
    })
    expect(screen.getByRole('region', { name: 'Allegati' })).toBeTruthy()
    expect(errors).toEqual([])
  })
})

describe('note con scadenza nel calendario', () => {
  it('mostra un badge nel giorno di scadenza', async () => {
    const { newNote } = await import('../src/shared/factories')
    const wed = new Date()
    wed.setDate(wed.getDate() - ((wed.getDay() + 6) % 7) + 2)
    const iso = `${wed.getFullYear()}-${String(wed.getMonth() + 1).padStart(2, '0')}-${String(wed.getDate()).padStart(2, '0')}`
    snap = {
      ...snapshot,
      notes: [newNote({ title: 'Da fare', dueDate: iso })],
    }
    ;(window as unknown as { desktop: unknown }).desktop = desktop()
    window.matchMedia ??= (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    })) as never
    Element.prototype.scrollIntoView ??= () => undefined
    await act(async () => {
      render(<App />)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    await act(async () => {
      fireEvent.click(
        screen.getAllByRole('button', {
          name: /calendario/i,
        })[0] as HTMLElement,
      )
    })
    expect(screen.getByRole('button', { name: `1 note in scadenza il ${iso}` })).toBeTruthy()
  })
})

describe('stime: nuovi campi', () => {
  it('mostra caselle di inclusione, percentuale di AI, allegati e placeholder', async () => {
    snap = snapshot
    ;(window as unknown as { desktop: unknown }).desktop = desktop()
    window.matchMedia ??= (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    })) as never
    Element.prototype.scrollIntoView ??= () => undefined
    await act(async () => {
      render(<App />)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /^stime/i })[0] as HTMLElement)
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Stime' }))
    })
    await act(async () => {
      fireEvent.click(
        screen.getAllByRole('button', {
          name: /nuova stima/i,
        })[0] as HTMLElement,
      )
    })
    expect(screen.getByRole('option', { name: 'Senior (−20%)' })).toBeTruthy()
    const testing = screen.getByRole('checkbox', {
      name: /includi testing/i,
    }) as HTMLInputElement
    expect(testing.checked).toBe(true)
    await act(async () => {
      fireEvent.click(testing)
    })
    expect(testing.checked).toBe(false)
    expect((screen.getAllByPlaceholderText('es. 15')[0] as HTMLInputElement).disabled).toBe(true)
    expect(screen.getByRole('checkbox', { name: /includi buffer imprevisti/i })).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: /includi richieste di modifica/i })).toBeTruthy()
    expect(screen.getByText(/percentuale di ai nel progetto/i)).toBeTruthy()
    expect(screen.getByText(/stima precedente molto simile/i)).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /allega/i }).length).toBeGreaterThanOrEqual(3)
    for (const textarea of document.querySelectorAll('textarea'))
      expect((textarea as HTMLTextAreaElement).placeholder).not.toBe('')
  })
})

describe('stime: elenco allineato alle altre sezioni', () => {
  it('ha intestazione con azione, ricerca e elenco filtrabile', async () => {
    const est = (id: string, name: string, hours: number) => ({
      id,
      name,
      projectId: null,
      input: {},
      result: { totalHours: hours, sprints: [], tasks: [] },
      model: 'm',
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
      appliedSprintIds: id === 'e1' ? ['s1'] : [],
      deletedAt: null,
    })
    snap = {
      ...snapshot,
      estimates: [est('e1', 'Widget ordini Zoho', 120), est('e2', 'Sito vetrina', 40)],
    }
    ;(window as unknown as { desktop: unknown }).desktop = desktop()
    window.matchMedia ??= (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    })) as never
    Element.prototype.scrollIntoView ??= () => undefined
    await act(async () => {
      render(<App />)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /^stime/i })[0] as HTMLElement)
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Stime' }))
    })
    expect(screen.getByRole('heading', { name: 'Stime e Analisi' })).toBeTruthy()
    const list = screen.getByRole('list', { name: 'Elenco stime' })
    expect(within(list).getByText('Widget ordini Zoho')).toBeTruthy()
    expect(within(list).getByText(/120 h .* applicata/)).toBeTruthy()
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Cerca nelle stime'), {
        target: { value: 'vetrina' },
      })
    })
    expect(within(list).queryByText('Widget ordini Zoho')).toBeNull()
    expect(within(list).getByText('Sito vetrina')).toBeTruthy()
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Cerca nelle stime'), {
        target: { value: 'zzz' },
      })
    })
    expect(within(list).getByText('Nessun risultato.')).toBeTruthy()
  })
})

describe('strumenti', () => {
  it('la sezione Strumenti formatta un JSON', async () => {
    snap = snapshot
    ;(window as unknown as { desktop: unknown }).desktop = desktop()
    window.matchMedia ??= (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    })) as never
    Element.prototype.scrollIntoView ??= () => undefined
    await act(async () => {
      render(<App />)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    await act(async () => {
      fireEvent.click(
        screen.getAllByRole('button', {
          name: /^strumenti/i,
        })[0] as HTMLElement,
      )
    })
    for (const name of [
      /^base64/i,
      /^jwt/i,
      /^timestamp/i,
      /^uuid/i,
      /^hash/i,
      /^regex/i,
      /^colori/i,
      /^maiuscole/i,
      /^confronto/i,
      /^json/i,
    ])
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name }))
      })
    await act(async () => {
      fireEvent.change(screen.getByLabelText('JSON'), {
        target: { value: '{"a":{"b":[1,2,777]},"c":"x"}' },
      })
    })
    // Di default c'è l'albero: i livelli profondi sono chiusi e si aprono a mano.
    const tree = screen.getByRole('region', { name: 'Albero JSON' })
    expect(tree.textContent).toContain('"c"')
    expect(tree.textContent).not.toContain('777')
    await act(async () => {
      fireEvent.click(within(tree).getByRole('button', { name: 'Apri b' }))
    })
    expect(tree.textContent).toContain('777')
    await act(async () => {
      fireEvent.click(within(tree).getByRole('button', { name: 'Chiudi a' }))
    })
    expect(tree.textContent).not.toContain('"b"')
    await act(async () => {
      fireEvent.click(within(tree).getByRole('button', { name: 'Espandi 5 livelli' }))
    })
    expect(tree.textContent).toContain('"b"')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Formatta' }))
    })
    expect(screen.queryByRole('region', { name: 'Albero JSON' })).toBeNull()
    expect((screen.getByLabelText('Risultato') as HTMLTextAreaElement).value).toContain('"a": {')
  })
})

describe('strumenti: validatori e generatore di testo', () => {
  async function openTool(name: RegExp) {
    snap = snapshot
    ;(window as unknown as { desktop: unknown }).desktop = desktop()
    window.matchMedia ??= (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    })) as never
    await act(async () => {
      render(<App />)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    await act(async () => {
      fireEvent.click(
        screen.getAllByRole('button', {
          name: /^strumenti/i,
        })[0] as HTMLElement,
      )
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name }))
    })
  }
  const type = (label: string, value: string) =>
    act(async () => {
      fireEvent.change(screen.getByLabelText(label), { target: { value } })
    })

  it('validatore: YAML valido e non valido, XML, HTML', async () => {
    await openTool(/^validatori/i)
    await type('YAML', 'a: 1\nb: [1, 2\n')
    expect(screen.getByText(/YAML non valido/)).toBeTruthy()
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0)
    await type('YAML', 'a:   1\n')
    expect(screen.getByText(/YAML valido/)).toBeTruthy()
    expect((screen.getByLabelText('Versione formattata') as HTMLTextAreaElement).value).toBe('a: 1\n')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'XML' }))
    })
    await type('XML', '<a><b></a>')
    expect(screen.getByText(/XML non valido/)).toBeTruthy()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'HTML' }))
    })
    await type('HTML', '<div><p>ciao</div>')
    expect(screen.getByText(/HTML valido/)).toBeTruthy()
    await type('HTML', '<div><span>ciao</div>')
    expect(screen.getByText(/HTML non valido/)).toBeTruthy()
  })

  it('validatore SQL con dialetto', async () => {
    await openTool(/^validatori/i)
    await act(async () => {
      fireEvent.click(
        screen
          .getAllByRole('button', { name: 'SQL' })
          .find((b) => b.hasAttribute('aria-pressed')) as HTMLElement,
      )
    })
    await type('SQL', 'SELECT * FROM')
    // Il parser SQL si carica alla prima richiesta: sotto carico può superare un’attesa fissa.
    expect(await screen.findByText(/SQL non valido/, undefined, { timeout: 15_000 })).toBeTruthy()
    await type('SQL', 'SELECT 1 FROM utenti')
    expect(await screen.findByText(/SQL valido/, undefined, { timeout: 15_000 })).toBeTruthy()
    expect(screen.getByText(/tabelle: utenti/)).toBeTruthy()
  })

  it('generatore: sceglie unità e quantità', async () => {
    await openTool(/^generatore di testo/i)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Parole' }))
    })
    await type('Quantità', '12')
    expect(screen.getByText(/^12 parole/)).toBeTruthy()
    const out = (screen.getByLabelText('Testo generato') as HTMLTextAreaElement).value
    expect(out.startsWith('Lorem ipsum dolor sit amet')).toBe(true)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Paragrafi' }))
    })
    await type('Quantità', '2')
    expect((screen.getByLabelText('Testo generato') as HTMLTextAreaElement).value.split('\n\n')).toHaveLength(
      2,
    )
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^HTML/ }))
    })
    expect((screen.getByLabelText('Testo generato') as HTMLTextAreaElement).value.startsWith('<p>')).toBe(
      true,
    )
  })
})

describe('strumenti: schedulazione AWS', () => {
  it('spiega un cron e ne elenca le prossime esecuzioni', async () => {
    snap = snapshot
    ;(window as unknown as { desktop: unknown }).desktop = desktop()
    window.matchMedia ??= (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    })) as never
    Element.prototype.scrollIntoView ??= () => undefined
    await act(async () => {
      render(<App />)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    await act(async () => {
      fireEvent.click(
        screen.getAllByRole('button', {
          name: /^strumenti/i,
        })[0] as HTMLElement,
      )
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /schedulazione aws/i }))
    })
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Espressione AWS'), {
        target: { value: 'cron(30 7 ? * MON-FRI *)' },
      })
    })
    expect(screen.getByText(/^Nei giorni della settimana.*alle 07:30 UTC/)).toBeTruthy()
    expect(document.querySelectorAll('table[aria-label="Prossime esecuzioni"] tbody tr').length).toBe(10)
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Espressione AWS'), {
        target: { value: 'cron(0 8 * * * *)' },
      })
    })
    expect(screen.getByRole('alert').textContent).toMatch(/uno dei due deve essere/)
  })
})

describe('strumenti: contagocce colori', () => {
  it('preleva un colore dallo schermo e lo mette nel campo', async () => {
    snap = snapshot
    ;(window as unknown as { desktop: unknown }).desktop = desktop()
    window.matchMedia ??= (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    })) as never
    Element.prototype.scrollIntoView ??= () => undefined
    const written: string[] = []
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (t: string) => void written.push(t) },
    })
    ;(window as unknown as { desktop: { colorPicker: unknown } }).desktop.colorPicker = {
      pick: async () => '#123456',
    }
    await act(async () => {
      render(<App />)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    await act(async () => {
      fireEvent.click(
        screen.getAllByRole('button', {
          name: /^strumenti/i,
        })[0] as HTMLElement,
      )
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^colori/i }))
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /preleva dallo schermo/i }))
    })
    expect((screen.getByLabelText('Colore') as HTMLInputElement).value).toBe('#123456')
    expect(written).toEqual(['#123456'])
    expect(screen.getByRole('button', { name: 'Usa #123456' })).toBeTruthy()
  })
})

describe('sezione documenti', () => {
  const store: Record<string, unknown>[] = []
  const aiCalls: { kind: string; text: string; hint?: string }[] = []

  async function openDocs(initial: Record<string, unknown>[] = []) {
    store.length = 0
    store.push(...initial)
    aiCalls.length = 0
    snap = { ...snapshot, documents: [...initial] }
    const d = desktop() as unknown as Record<string, unknown>
    d.documents = {
      list: async () => [...store],
      save: async (doc: Record<string, unknown>) => {
        const saved = { ...doc, updatedAt: '2026-12-03T10:00:00.000Z' }
        const at = store.findIndex((x) => x.id === doc.id)
        if (at >= 0) store[at] = saved
        else store.unshift(saved)
        return saved
      },
      remove: async () => undefined,
      pickFiles: async () => [{ name: 'guida.md', content: '# Guida import\n\ntesto' }],
      exportToFolder: async () => null,
      ai: async (req: { kind: string; text: string; hint?: string }) => {
        aiCalls.push(req)
        return {
          text: req.kind === 'summarize' ? '- Sintesi dei punti' : 'Testo riscritto meglio',
          redactions: { EMAIL: 1 },
        }
      },
    }
    d.ai = {
      engine: async () => 'api',
      status: async () => ({ hasKey: true, model: 'm' }),
    }
    ;(window as unknown as { desktop: unknown }).desktop = d
    window.matchMedia ??= (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    })) as never
    await act(async () => {
      render(<App />)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    await act(async () => {
      fireEvent.click(
        screen.getAllByRole('button', {
          name: /^documenti/i,
        })[0] as HTMLElement,
      )
    })
  }

  const doc = (id: string, title: string, content: string) => ({
    id,
    title,
    content,
    tags: ['guida'],
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-02T10:00:00.000Z',
    deletedAt: null,
  })

  it('parte vuota e invita a creare il primo documento', async () => {
    await openDocs()
    expect(screen.getByText(/Nessun documento/)).toBeTruthy()
  })

  it('mostra i documenti, li cerca e li visualizza in Markdown', async () => {
    await openDocs([doc('a', 'Alfa', '# Titolo alfa\n\nTesto alfa'), doc('b', 'Beta', 'Testo beta')])
    expect(screen.getByText('Testo alfa')).toBeTruthy()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Beta/ }))
    })
    expect(screen.getByText('Testo beta')).toBeTruthy()
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Cerca nei documenti'), {
        target: { value: 'alfa' },
      })
    })
    expect(screen.queryByRole('button', { name: /^Beta/ })).toBeNull()
  })

  it('filtra i documenti per tag', async () => {
    const x = { ...doc('a', 'Alfa', 'uno'), tags: ['ops'] }
    const y = { ...doc('b', 'Beta', 'due'), tags: ['frontend'] }
    await openDocs([x, y])
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'ops' }))
    })
    expect(screen.queryByRole('button', { name: /^Beta/ })).toBeNull()
    expect(screen.getByRole('button', { name: /^Alfa/ })).toBeTruthy()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'ops' }))
    })
    expect(screen.getByRole('button', { name: /^Beta/ })).toBeTruthy()
  })

  it('riassume in modifica e crea il documento nuovo solo su richiesta, lasciando intatto il corrente', async () => {
    await openDocs([doc('a', 'Alfa', 'Testo lungo da riassumere')])
    expect(screen.queryByRole('button', { name: /riassumi/i })).toBeNull() // in lettura non ci sono i pulsanti AI
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^modifica/i }))
    })
    expect(screen.queryByLabelText("Indicazioni per l'AI")).toBeNull()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /riassumi/i }))
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(aiCalls).toEqual([
      {
        kind: 'summarize',
        text: 'Testo lungo da riassumere',
        hint: '',
      },
    ])
    const panel = screen.getByLabelText("Risultato dell'AI")
    expect(panel.textContent).toMatch(/Sintesi dei punti/)
    expect(panel.textContent).toMatch(/1 email/)
    expect(screen.getByRole('button', { name: /sostituisci il testo/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /aggiungi in fondo/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /copia/i })).toBeTruthy()
    expect(store).toHaveLength(1) // niente creazione automatica
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /crea nuovo documento/i }))
    })
    expect(screen.queryByLabelText("Risultato dell'AI")).toBeNull()
    expect(store).toHaveLength(2)
    expect(store[0]).toMatchObject({
      title: 'Riassunto: Alfa',
      content: '- Sintesi dei punti',
      tags: ['guida'],
    })
    expect(store.find((d) => d.id === 'a')).toMatchObject({
      title: 'Alfa',
      content: 'Testo lungo da riassumere',
    })
  })

  it('in modifica riscrive solo la selezione e la sostituisce nella bozza', async () => {
    await openDocs([doc('a', 'Alfa', 'Prima parte. Seconda parte da migliorare. Fine.')])
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^modifica/i }))
    })
    const area = screen.getByLabelText('Contenuto Markdown') as HTMLTextAreaElement
    area.setSelectionRange(13, 41)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /riscrivi meglio/i }))
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(aiCalls[0]).toMatchObject({
      kind: 'rewrite',
      text: 'Seconda parte da migliorare.',
    })
    expect(store).toHaveLength(1)
    // finché non scegli, la bozza in corso e l'originale restano come prima
    expect((screen.getByLabelText('Contenuto Markdown') as HTMLTextAreaElement).value).toBe(
      'Prima parte. Seconda parte da migliorare. Fine.',
    )
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /sostituisci la selezione/i }))
    })
    expect((screen.getByLabelText('Contenuto Markdown') as HTMLTextAreaElement).value).toBe(
      'Prima parte. Testo riscritto meglio Fine.',
    )
    // la sostituzione vale nella bozza solo dopo «Salva»; l'originale è intatto
    expect(store.find((d) => d.id === 'a')?.content).toBe('Prima parte. Seconda parte da migliorare. Fine.')
  })

  it('con una selezione «Crea nuovo documento» salva il testo intero con la parte riscritta', async () => {
    await openDocs([doc('a', 'Alfa', 'Prima parte. Seconda parte da migliorare. Fine.')])
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^modifica/i }))
    })
    ;(screen.getByLabelText('Contenuto Markdown') as HTMLTextAreaElement).setSelectionRange(13, 41)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /riscrivi meglio/i }))
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /crea nuovo documento/i }))
    })
    expect(store).toHaveLength(2)
    expect(store[0]).toMatchObject({
      title: 'Riscrittura: Alfa',
      content: 'Prima parte. Testo riscritto meglio Fine.',
    })
    expect(store.find((d) => d.id === 'a')?.content).toBe('Prima parte. Seconda parte da migliorare. Fine.')
    expect((screen.getByLabelText('Contenuto Markdown') as HTMLTextAreaElement).value).toBe(
      'Prima parte. Seconda parte da migliorare. Fine.',
    )
  })

  it('crea un documento nuovo con anteprima', async () => {
    await openDocs()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /nuovo documento/i }))
    })
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Titolo del documento'), {
        target: { value: 'Note riunione' },
      })
      fireEvent.change(screen.getByLabelText('Tag del documento'), {
        target: { value: 'team, riunione, team' },
      })
      fireEvent.change(screen.getByLabelText('Contenuto Markdown'), {
        target: { value: '## Punti\n\n- uno' },
      })
    })
    expect(screen.queryByLabelText('Anteprima')).toBeNull()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^salva/i }))
    })
    expect(store).toHaveLength(1)
    expect(store[0]).toMatchObject({
      title: 'Note riunione',
      tags: ['team', 'riunione'],
      deletedAt: null,
    })
    expect(screen.getByRole('heading', { name: 'Note riunione' })).toBeTruthy()
  })

  it('modifica e manda nel cestino', async () => {
    await openDocs([doc('a', 'Alfa', 'Testo alfa')])
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /modifica/i }))
    })
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Contenuto Markdown'), {
        target: { value: 'Testo nuovo' },
      })
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^salva/i }))
    })
    expect(store[0]?.content).toBe('Testo nuovo')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /elimina/i }))
    })
    expect(store[0]?.deletedAt).toBeTruthy()
    expect(screen.getByText(/Nessun documento/)).toBeTruthy()
  })

  it('importa un file .md usando la prima intestazione come titolo', async () => {
    await openDocs()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /importa \.md/i }))
    })
    expect(store[0]).toMatchObject({
      title: 'Guida import',
      content: '# Guida import\n\ntesto',
    })
  })
})

describe('sezione email', () => {
  const store: Record<string, unknown>[] = []
  const aiCalls: { kind: string; input: Record<string, string> }[] = []

  async function openEmail(initial: Record<string, unknown>[] = [], hasKey = true) {
    store.length = 0
    store.push(...initial)
    aiCalls.length = 0
    snap = { ...snapshot, emails: [...initial] }
    const d = desktop() as unknown as Record<string, unknown>
    d.emails = {
      list: async () => [...store],
      save: async (e: Record<string, unknown>) => {
        const saved = { ...e, updatedAt: '2026-12-03T10:00:00.000Z' }
        const at = store.findIndex((x) => x.id === e.id)
        if (at >= 0) store[at] = saved
        else store.unshift(saved)
        return saved
      },
      remove: async () => undefined,
      ai: async (req: { kind: string; input: Record<string, string> }) => {
        aiCalls.push(req)
        if (req.kind === 'subject') return { text: 'Conferma riunione', redactions: {} }
        if (req.kind === 'title') return { text: 'Titolo AI', redactions: {} }
        if (req.kind === 'revise') return { text: 'Versione più breve', redactions: {} }
        return {
          text: 'Buongiorno,\n\nconfermo la **riunione**.',
          redactions: { EMAIL: 1 },
        }
      },
    }
    d.documents = { list: async () => [] }
    d.ai = {
      engine: async () => 'api',
      status: async () => ({ hasKey, model: 'm' }),
    }
    ;(window as unknown as { desktop: unknown }).desktop = d
    window.matchMedia ??= (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    })) as never
    await act(async () => {
      render(<App />)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /^email/i })[0] as HTMLElement)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    await act(async () => {
      fireEvent.click(screen.getByText('Bozze AI'))
    })
  }

  async function pick(title: string) {
    await act(async () => {
      fireEvent.click(
        screen.getAllByRole('button', {
          name: new RegExp(title),
        })[0] as HTMLElement,
      )
    })
  }

  let emailSeq = 0
  const email = (over: Record<string, unknown> = {}) => ({
    id: `e${++emailSeq}`,
    title: 'Risposta al cliente',
    context: 'Puoi confermare?',
    mode: 'refine',
    draft: 'Confermo la riunione',
    instructions: '',
    persona: 'dev',
    tone: 'friendly',
    detail: 'balanced',
    language: 'it',
    structure: 'paragraphs',
    keywords: '',
    generateSubject: true,
    subject: '',
    result: '',
    resultSource: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-02T10:00:00.000Z',
    deletedAt: null,
    reply: null,
    ...over,
  })

  it('parte vuota e crea una bozza nuova', async () => {
    await openEmail()
    expect(screen.getByText(/Nessuna email/)).toBeTruthy()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /nuova email/i }))
    })
    expect(store).toHaveLength(1)
    expect(screen.getByLabelText('Titolo della bozza')).toBeTruthy()
  })

  it("genera l'email, l'oggetto e mostra cosa è stato oscurato", async () => {
    await openEmail([email()])
    await pick('Risposta al cliente')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /genera email/i }))
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(aiCalls.map((c) => c.kind)).toEqual(['generate', 'subject'])
    expect(aiCalls[0]?.input).toMatchObject({
      mode: 'refine',
      draft: 'Confermo la riunione',
      language: 'it',
    })
    expect(screen.getByText('riunione').tagName).toBe('STRONG')
    expect((screen.getByLabelText('Oggetto') as HTMLInputElement).value).toBe('Conferma riunione')
    expect(screen.getAllByRole('status').some((n) => /1 email/.test(n.textContent ?? ''))).toBe(true)
  })

  it('senza chiave API non si può generare', async () => {
    await openEmail([email()], false)
    await pick('Risposta al cliente')
    expect(
      (
        screen.getByRole('button', {
          name: /genera email/i,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true)
  })

  it('modifica con istruzioni, annulla e controlla localmente', async () => {
    await openEmail([
      email({
        result: 'Testo originale',
        subject: 'Oggetto',
        resultSource: 'refine',
      }),
    ])
    await pick('Risposta al cliente')
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Istruzioni di modifica'), {
        target: { value: 'più breve' },
      })
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /applica/i }))
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(screen.getByText('Versione più breve')).toBeTruthy()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /annulla modifica/i }))
    })
    expect(screen.getByText('Testo originale')).toBeTruthy()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^controlla/i }))
    })
    expect(screen.getByRole('list', { name: 'Esito dei controlli' })).toBeTruthy()
  })

  it('salva da sola le modifiche e manda nel cestino', async () => {
    await openEmail([email()])
    await pick('Risposta al cliente')
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Bozza'), {
        target: { value: 'Testo nuovo della bozza' },
      })
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 800))
    })
    expect(store[0]?.draft).toBe('Testo nuovo della bozza')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^elimina/i }))
    })
    expect(store[0]?.deletedAt).toBeTruthy()
  })
})

describe('impostazioni per categorie e tema', () => {
  async function openSettings() {
    ;(window as unknown as { desktop: unknown }).desktop = desktop()
    window.matchMedia ??= (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    })) as never
    window.localStorage.clear()
    await act(async () => {
      render(<App />)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    await act(async () => {
      fireEvent.click(
        screen.getAllByRole('button', {
          name: /^impostazioni/i,
        })[0] as HTMLElement,
      )
    })
  }

  it('Terminale (sezione): parte da solo, mostra l’output e si chiude', async () => {
    await openSettings()
    const d = (window as unknown as { desktop: Record<string, Record<string, unknown>> }).desktop
    const started: string[] = []
    const stopped: string[] = []
    d.terminal = {
      shells: async () => [{ id: 'powershell', label: 'Windows PowerShell' }],
      start: async (input: { id: string }) => void started.push(input.id),
      write: async () => undefined,
      resize: async () => undefined,
      stop: async (id: string) => void stopped.push(id),
      onData: () => () => undefined,
      onExit: () => () => undefined,
    }
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Terminale/ }))
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    // la sezione non avvia la shell da sola
    expect(started).toHaveLength(0)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Nuovo terminale/ }))
      await new Promise((r) => setTimeout(r, 50))
    })
    expect(started).toHaveLength(1)
    expect(screen.getByRole('tab', { name: /Terminale 1/ })).toBeTruthy()
    // uscendo e rientrando la shell resta quella
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Strumenti' }))
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'JSON' }))
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Terminale/ }))
    })
    expect(started).toHaveLength(1)
    expect(stopped).toHaveLength(0)
    // da un'altra sezione la barra laterale dice che è aperto, ci riporta e lo chiude
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^impostazioni/i }))
    })
    const open = screen.getByRole('region', {
      name: 'Terminali in esecuzione',
    })
    expect(open.textContent).toContain('1 terminale aperto')
    await act(async () => {
      fireEvent.click(
        within(open).getByRole('button', {
          name: 'Vai a Terminale 1 (cartella utente)',
        }),
      )
    })
    // la shell sta nel menu «Altro» del Terminale
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Altro' }))
    })
    expect(screen.getByRole('menuitemradio', { name: /Windows PowerShell/ })).toBeTruthy()
    await act(async () => {
      fireEvent.keyDown(document, { key: 'Escape' })
    })
    expect(started).toHaveLength(1)
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', {
          name: 'Termina Terminale 1 (cartella utente)',
        }),
      )
    })
    await act(async () => {
      fireEvent.click(
        within(screen.getByRole('dialog')).getByRole('button', {
          name: 'Termina',
        }),
      )
    })
    expect(stopped).toHaveLength(1)
    expect(screen.queryByRole('region', { name: 'Terminali in esecuzione' })).toBeNull()
  })

  it('Claude: senza cartella non si avvia; scelta la cartella parte nel terminale dell’app', async () => {
    await openSettings()
    const d = (window as unknown as { desktop: Record<string, Record<string, unknown>> }).desktop
    const started: { shell: string; cwd: string }[] = []
    d.claudeCode = {
      state: async () => ({ installed: true, version: '2.1.0' }),
    }
    d.terminal = {
      start: async (input: { shell: string; cwd: string }) => void started.push(input),
      write: async () => undefined,
      resize: async () => undefined,
      stop: async () => undefined,
      onData: () => () => undefined,
      onExit: () => () => undefined,
    }
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Claude' }))
    })
    // senza cartella il pulsante «Nuova istanza» della barra delle schede non avvia nulla
    const start = screen.getByRole('button', { name: 'Nuova istanza' })
    await act(async () => {
      fireEvent.click(start)
    })
    expect(started).toEqual([])
    await pickWorkFolder('E:/Progetti/app')
    // scegliere la cartella di lavoro non avvia nulla: serve il pulsante
    expect(started).toEqual([])
    await act(async () => {
      fireEvent.click(start)
      await new Promise((r) => setTimeout(r, 50))
    })
    expect(started).toMatchObject([{ shell: 'claude', cwd: 'E:/Progetti/app' }])
    expect(screen.getByRole('tab', { name: /Claude 1/ })).toBeTruthy()
    expect(
      screen.getByRole('button', {
        name: 'Vai a Claude 1 (E:/Progetti/app)',
      }),
    ).toBeTruthy()
  })

  it('Notifiche: il menu dell’icona si ordina, si toglie e si aggiunge', async () => {
    await openSettings()
    const d = (window as unknown as { desktop: Record<string, Record<string, unknown>> }).desktop
    const saved: Record<string, unknown>[] = []
    ;(d.data as Record<string, unknown>).saveSettings = async (p: Record<string, unknown>) => {
      saved.push(p)
      return { ...snapshot.settings, tray: p.tray }
    }
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^notifiche/i }))
    })
    const sec = screen.getByRole('region', { name: /Menu dell'icona/ })
    await act(async () => {
      fireEvent.click(within(sec).getByRole('button', { name: /^Sposta giù Apri Dev Hub/ }))
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(saved[0]).toEqual({ tray: { items: ['quick', 'open-app'] } })
    await act(async () => {
      fireEvent.click(within(sec).getByRole('button', { name: /^Togli Apri Dev Hub/ }))
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(saved[1]).toEqual({ tray: { items: ['quick'] } })
  })

  it('«+» della sidebar: crea un elemento al volo, avvia un timer, apre l’aggiunta rapida', async () => {
    await openSettings()
    const d = (window as unknown as { desktop: Record<string, Record<string, unknown>> }).desktop
    const ran: string[] = []
    d.quick = { run: async (id: string) => void ran.push(id) }
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Aggiunta rapida' }))
    })
    const menu = screen.getByRole('menu', { name: 'Aggiunta rapida' })
    await act(async () => {
      fireEvent.click(within(menu).getByRole('menuitem', { name: 'Nuovo documento' }))
    })
    expect(screen.queryByRole('menu', { name: 'Aggiunta rapida' })).toBeNull()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Aggiunta rapida' }))
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('menuitem', { name: 'Timer di 25 minuti' }))
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Aggiunta rapida' }))
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('menuitem', { name: /Avvia menu veloce/ }))
    })
    expect(ran).toEqual(['new-doc', 'timer-25', 'quick'])
  })

  it('Strumenti → Node.js: elenca le versioni, cambia, installa e rimuove con conferma', async () => {
    await openSettings()
    const d = (window as unknown as { desktop: Record<string, Record<string, unknown>> }).desktop
    const calls: string[] = []
    const mgr = {
      id: 'fnm',
      label: 'fnm (Fast Node Manager)',
      managerVersion: '1.37.0',
      installed: [
        { version: '20.11.0', current: true },
        { version: '18.19.1', current: false },
      ],
    }
    d.nodeVersions = {
      state: async () => ({ managers: [mgr], active: '20.11.0' }),
      available: async () => ['22.1.0', '20.11.0'],
      run: async (m: string, a: string, v: string) => void calls.push(`${m}:${a}:${v}`),
      toolStatus: async () => [],
    }
    await act(async () => {
      fireEvent.click(
        screen.getAllByRole('button', {
          name: /^strumenti/i,
        })[0] as HTMLElement,
      )
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Node\.js/ }))
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    const card = screen.getByRole('region', {
      name: 'fnm (Fast Node Manager)',
    })
    expect(within(card).getByText('in uso')).toBeTruthy()
    await act(async () => {
      fireEvent.click(within(card).getByRole('button', { name: 'Usa 18.19.1' }))
    })
    expect(calls).toContain('fnm:use:18.19.1')
    await act(async () => {
      fireEvent.click(within(card).getByRole('button', { name: 'Versioni disponibili' }))
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    expect((within(card).getByLabelText('Versione da installare') as HTMLSelectElement).value).toBe('22.1.0')
    await act(async () => {
      fireEvent.click(within(card).getByRole('button', { name: 'Installa' }))
    })
    expect(calls).toContain('fnm:install:22.1.0')
    await act(async () => {
      fireEvent.click(within(card).getByRole('button', { name: 'Rimuovi Node 18.19.1' }))
    })
    await act(async () => {
      fireEvent.click(
        within(screen.getByRole('dialog')).getByRole('button', {
          name: 'Rimuovi',
        }),
      )
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(calls).toContain('fnm:uninstall:18.19.1')

    let send: (e: { runId: string; text: string }) => void = () => undefined
    d.nodePackages = {
      onOutput: (l: typeof send) => {
        send = l
        return () => undefined
      },
      install: async (runId: string, spec: string) => {
        calls.push(`global:${spec}`)
        send({ runId, text: 'added 1 package\n' })
        return {
          exitCode: 0,
          stopped: false,
          timedOut: false,
          durationMs: 1200,
        }
      },
      stop: async () => undefined,
    }
    const global = screen.getByRole('region', { name: 'Pacchetti globali' })
    fireEvent.change(within(global).getByLabelText('Nome del pacchetto globale'), {
      target: { value: 'typescript' },
    })
    await act(async () => {
      fireEvent.click(within(global).getByRole('button', { name: 'Installa globale' }))
    })
    expect(calls).toContain('global:typescript')
    expect(within(global).getByRole('log').textContent).toContain('added 1 package')
    expect(within(global).getByRole('status').textContent).toContain('Installato globalmente')
  })

  it('Strumenti → Docker: disabilitato se manca, poi container con azioni e conferma di eliminazione', async () => {
    await openSettings()
    const d = (window as unknown as { desktop: Record<string, Record<string, unknown>> }).desktop
    const calls: string[] = []
    let up = false
    d.docker = {
      state: async () =>
        up
          ? {
              available: true,
              reason: '',
              version: '27.0.1',
              containers: [
                {
                  id: 'abc123',
                  name: 'web',
                  image: 'nginx',
                  state: 'running',
                  status: 'Up',
                  ports: '80/tcp',
                },
              ],
              volumes: [{ name: 'dati', driver: 'local' }],
              networks: [],
              images: [],
            }
          : {
              available: false,
              reason: 'Il comando «docker» non è installato o non è nel PATH.',
              version: '',
              containers: [],
              volumes: [],
              networks: [],
              images: [],
            },
      run: async (k: string, a: string, r: string) => void calls.push(`${k}:${a}:${r}`),
      logs: async () => '',
      composeFile: async () => null,
      compose: async () => '',
    }
    await act(async () => {
      fireEvent.click(
        screen.getAllByRole('button', {
          name: /^strumenti/i,
        })[0] as HTMLElement,
      )
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Docker/ }))
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(screen.getByText(/Docker non è disponibile/)).toBeTruthy()
    up = true
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Riprova' }))
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Ferma web' }))
    })
    expect(calls).toContain('container:stop:abc123')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Elimina web' }))
    })
    await act(async () => {
      fireEvent.click(
        within(screen.getByRole('dialog')).getByRole('button', {
          name: 'Elimina',
        }),
      )
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(calls).toContain('container:remove:abc123')
  })

  it('Bacheca: task di oggi e post-it con scadenza; il post-it si trascina e la posizione resta', async () => {
    const now = new Date()
    const p2 = (n: number) => String(n).padStart(2, '0')
    const today = `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())}`
    snap = {
      ...snapshot,
      tasks: [newTask({ title: 'Chiamare il cliente', dueDate: today })],
      notes: [
        newNote({
          title: 'Rinnovo dominio',
          content: 'entro stasera',
          dueDate: today,
        }),
        newNote({ title: 'Senza scadenza' }),
      ],
    }
    await openSettings()
    snap = snapshot
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /^bacheca/i })[0] as HTMLElement)
    })
    expect(
      within(screen.getByRole('region', { name: 'Task di oggi' })).getByText('Chiamare il cliente'),
    ).toBeTruthy()
    const sticky = screen.getByRole('article', {
      name: 'Post-it Rinnovo dominio',
    })
    expect(screen.queryByText('Senza scadenza')).toBeNull()
    const before = sticky.style.left
    const handle = within(sticky).getByText('Rinnovo dominio').closest('header') as HTMLElement
    handle.setPointerCapture = () => undefined
    await act(async () => {
      const ptr = (type: string, x: number, y: number) =>
        fireEvent(handle, new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }))
      ptr('pointerdown', 10, 10)
      ptr('pointermove', 60, 40)
      ptr('pointerup', 60, 40)
    })
    const after = screen.getByRole('article', {
      name: 'Post-it Rinnovo dominio',
    }).style.left
    expect(after).not.toBe(before)
    expect(window.localStorage.getItem('dev-hub:board-layout')).toContain('"x"')
  })

  it('Calendario: le modifiche (es. un festivo) si salvano in automatico', async () => {
    await openSettings()
    const d = (window as unknown as { desktop: Record<string, Record<string, unknown>> }).desktop
    const saved: Record<string, unknown>[] = []
    ;(d.data as Record<string, unknown>).saveSettings = async (p: Record<string, unknown>) => {
      saved.push(p)
      return {}
    }
    await act(async () => {
      fireEvent.click(
        within(
          screen.getByRole('navigation', {
            name: 'Categorie delle impostazioni',
          }),
        ).getByRole('button', {
          name: /^calendario/i,
        }),
      )
    })
    const section = screen.getByRole('region', { name: 'Calendario' })
    const date = section.querySelector('input[type="date"]') as HTMLInputElement
    await act(async () => {
      fireEvent.change(date, { target: { value: '2026-12-24' } })
    })
    await act(async () => {
      fireEvent.click(within(section).getByRole('button', { name: /^aggiungi$/i }))
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 400))
    })
    const planner = saved.at(-1)?.planner as { holidays: string[] } | undefined
    expect(planner?.holidays).toContain('2026-12-24')
  })

  it('IA: il pannello Utilizzo token mostra i totali e salva il tetto mensile', async () => {
    await openSettings()
    const d = (window as unknown as { desktop: Record<string, Record<string, unknown>> }).desktop
    const now = new Date()
    const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    const saved: Record<string, unknown>[] = []
    d.ai = {
      engine: async () => 'api',
      status: async () => ({ hasKey: true, model: 'm' }),
      usage: async () => ({
        schemaVersion: 1,
        days: {
          [day]: {
            'modello-x|chat': {
              calls: 3,
              input: 1000,
              output: 500,
              cacheWrite: 0,
              cacheRead: 9000,
            },
          },
        },
      }),
    }
    ;(d.data as Record<string, unknown>).saveSettings = async (p: Record<string, unknown>) => {
      saved.push(p)
      return snapshot.settings
    }
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^intelligenza artificiale/i }))
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    const panel = screen.getByRole('region', { name: 'Utilizzo token' })
    expect(within(panel).getAllByText('1,5 k').length).toBeGreaterThan(0)
    expect(within(panel).getByText('Token usati')).toBeTruthy()
    expect(within(panel).getByText('Assistente AI')).toBeTruthy()
    expect(within(panel).getByText('modello-x')).toBeTruthy()
    await act(async () => {
      fireEvent.change(within(panel).getByRole('textbox'), {
        target: { value: '2000' },
      })
    })
    await act(async () => {
      fireEvent.click(within(panel).getByRole('button', { name: 'Salva tetto' }))
    })
    expect(saved).toEqual([{ aiMonthlyTokenBudget: 2000 }])
  })

  it('sidebar: Dashboard in alto, Strumenti in fondo, Impostazioni accanto all’Assistente AI', async () => {
    await openSettings()
    const nav = screen.getByRole('navigation', { name: 'Sezioni' })
    const top = within(nav).getByRole('list', {
      name: 'Sezioni fisse in alto',
    })
    expect(within(top).getAllByRole('button')[0]?.textContent?.trim()).toMatch(/^Dashboard/)
    const bottom = within(nav).getByRole('list', {
      name: 'Sezioni fisse in fondo',
    })
    expect(within(bottom).getAllByRole('button')).toHaveLength(2)
    expect(within(bottom).getByRole('button', { name: /^Aiuto/ })).toBeTruthy()
    expect(within(nav).getByRole('button', { name: /^Chat AI/ })).toBeTruthy()
    expect(within(nav).getByRole('button', { name: 'Impostazioni' })).toBeTruthy()
  })

  it('Generale mostra versione e data di build', async () => {
    await openSettings()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^generale/i }))
    })
    const info = screen.getByRole('region', { name: 'Informazioni' })
    expect(within(info).getByText('0.1.0')).toBeTruthy()
    expect(within(info).getByText('4 dicembre 2026')).toBeTruthy()
  })

  it('mostra le categorie e cambia contenuto', async () => {
    await openSettings()
    const nav = screen.getByRole('navigation', {
      name: 'Categorie delle impostazioni',
    })
    expect(nav.querySelectorAll('button')).toHaveLength(15)
    expect(screen.getByRole('group', { name: 'Modalità del tema' })).toBeTruthy()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /intelligenza artificiale/i }))
    })
    expect(screen.getByLabelText('Chiave API Anthropic')).toBeTruthy()
    expect(screen.getByLabelText('Testo delle istruzioni di sistema')).toBeTruthy()
    expect(screen.queryByRole('group', { name: 'Modalità del tema' })).toBeNull()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /dati e backup/i }))
    })
    expect(screen.getByRole('button', { name: /esporta zip/i })).toBeTruthy()
  })

  it('in Git imposta lingua e verifica dei messaggi di commit', async () => {
    await openSettings()
    const d = (window as unknown as { desktop: Record<string, unknown> }).desktop
    d.git = {
      repos: { list: async () => [], update: async (r: unknown) => r },
      github: {
        token: {
          status: async () => ({
            available: true,
            configured: false,
            login: null,
          }),
          save: async () => ({
            available: true,
            configured: true,
            login: 'maurizio',
          }),
          clear: async () => ({
            available: true,
            configured: false,
            login: null,
          }),
        },
      },
    }
    await act(async () => {
      fireEvent.click(
        within(
          screen.getByRole('navigation', {
            name: 'Categorie delle impostazioni',
          }),
        ).getByRole('button', {
          name: /^git/i,
        }),
      )
    })
    expect(screen.getByLabelText('Lingua dei messaggi di commit')).toBeTruthy()
    expect(screen.getByLabelText(/Verifica che i messaggi seguano/)).toBeTruthy()
    // token di GitHub: si verifica e si salva, poi risulta collegato
    await act(
      async () =>
        void fireEvent.change(screen.getByLabelText('Token di GitHub'), {
          target: { value: 'ghp_abcdefghijklmnopqrstuvwxyz0123456789' },
        }),
    )
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Verifica e salva' })))
    expect(screen.getByText(/Collegato come maurizio/)).toBeTruthy()
    expect(screen.queryByLabelText('Token di GitHub')).toBeNull()
  })

  it('in Generale mostra l’autore con il link al sito', async () => {
    await openSettings()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^generale/i }))
    })
    const link = screen.getByRole('link', { name: 'Maurizio Tolomeo' })
    expect(link.getAttribute('href')).toBe('https://mauriziotolomeo.it')
    expect(link.parentElement?.textContent).toContain('Sviluppato da Maurizio Tolomeo')
    expect(screen.getByRole('link', { name: 'Repo GitHub' }).getAttribute('href')).toBe(
      'https://github.com/moris88/dev-hub',
    )
    expect(screen.getByRole('link', { name: 'Segnala un bug o una miglioria' }).getAttribute('href')).toBe(
      'https://github.com/moris88/dev-hub/issues',
    )
    expect(screen.getByRole('link', { name: 'MIT' }).getAttribute('href')).toBe(
      'https://github.com/moris88/dev-hub/blob/main/LICENSE',
    )
    expect(
      screen
        .getByRole('link', {
          name: 'sostieni lo sviluppo con una donazione su PayPal',
        })
        .getAttribute('href'),
    ).toBe('https://www.paypal.com/paypalme/MaurizioTolomeo')
  })

  it('applica tema chiaro e colore primario e li ricorda', async () => {
    await openSettings()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Chiaro' }))
    })
    expect(document.documentElement.classList.contains('light')).toBe(true)
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    // Con un tema stagionale in corso il colore è bloccato: per scegliere un colore lo disattiviamo.
    await act(async () => {
      fireEvent.click(screen.getByRole('switch', { name: 'Temi stagionali' }))
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Rosa' }))
    })
    expect(document.documentElement.style.getPropertyValue('--accent')).not.toBe('')
    const saved = JSON.parse(window.localStorage.getItem('devhub.theme') ?? '{}')
    expect(saved).toMatchObject({ mode: 'light', accent: '#fb7185' })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Scuro' }))
    })
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })
})

describe('assistente AI', () => {
  const baseUsage = {
    dataTokens: 1000,
    conversationTokens: 50,
    totalTokens: 1050,
    contextWindow: 200000,
    ratio: 0.005,
    level: 'ok' as const,
  }
  const state = (over: Record<string, unknown> = {}) => ({
    schemaVersion: 1,
    id: 'c1',
    title: '',
    createdAt: '',
    summary: '',
    messages: [],
    updatedAt: '',
    usage: baseUsage,
    ...over,
  })

  async function openChat(
    chat: Record<string, (...a: never[]) => Promise<unknown>>,
    hasKey = true,
    extra: Record<string, unknown> = {},
  ) {
    snap = { ...snapshot, ...extra }
    const d = desktop() as unknown as Record<string, unknown>
    d.chat = {
      list: async () => [
        {
          id: 'c1',
          title: 'Prima',
          updatedAt: '2026-12-03T10:00:00.000Z',
          messageCount: 0,
        },
        {
          id: 'c2',
          title: 'Seconda',
          updatedAt: '2026-12-02T10:00:00.000Z',
          messageCount: 2,
        },
      ],
      create: async () => state({ id: 'c3' }),
      remove: async () => undefined,
      ...chat,
    }
    d.documents = { list: async () => [] } // la vista corrente può restare 'docs' dal test precedente
    d.ai = {
      engine: async () => 'api',
      status: async () => ({ hasKey, model: 'm' }),
    }
    ;(window as unknown as { desktop: unknown }).desktop = d
    window.matchMedia ??= (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    })) as never
    await act(async () => {
      render(<App />)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    await act(async () => {
      fireEvent.click(
        screen.getAllByRole('button', {
          name: /^chat ai/i,
        })[0] as HTMLElement,
      )
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
  }

  it('invia una domanda e mostra la risposta', async () => {
    const sent: string[] = []
    await openChat({
      load: async () => state(),
      send: async (_id, t) => {
        sent.push(t)
        return state({
          messages: [
            { id: '1', role: 'user', content: t, createdAt: '' },
            {
              id: '2',
              role: 'assistant',
              content: 'Hai 3 task aperti',
              createdAt: '',
            },
          ],
        })
      },
    })
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Messaggio'), {
        target: { value: 'Quanti task ho?' },
      })
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Invia' }))
    })
    expect(sent).toEqual(['Quanti task ho?'])
    expect(screen.getByText('Hai 3 task aperti')).toBeTruthy()
  })

  it('sceglie singoli elementi e gruppi di elementi nel contesto', async () => {
    const calls: { sources: unknown; picks: Record<string, string[]> }[] = []
    const t1 = {
      ...newTask({ title: 'Scrivere API', tags: ['ops'] }),
      id: 'tk1',
    }
    const t2 = {
      ...newTask({ title: 'Fare grafica', tags: ['ui'] }),
      id: 'tk2',
    }
    const t3 = { ...newTask({ title: 'Deploy', tags: ['ops'] }), id: 'tk3' }
    await openChat(
      {
        load: async () => state(),
        setSources: async (_id: never, s: never, p: never) => {
          calls.push({ sources: s, picks: p })
          return state({ sources: s, picks: p } as never)
        },
      },
      true,
      { tasks: [t1, t2, t3] },
    )
    expect(screen.getByText('tutti (3)')).toBeTruthy()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /scegli gli elementi: task/i }))
    })
    // Togliendo un task restano solo gli altri due.
    await act(async () => {
      fireEvent.click(screen.getByLabelText(/Fare grafica/))
    })
    expect(calls.at(-1)?.picks).toEqual({ tasks: ['tk1', 'tk3'] })
    expect(screen.getByText('2 di 3')).toBeTruthy()
    // Il gruppo «tag: ui» rimette dentro quel task: essendo di nuovo tutti, la selezione sparisce.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /tag: ui/ }))
    })
    expect(calls.at(-1)?.picks).toEqual({})
    // «Nessuno» + gruppo «tag: ops» = solo i due task ops.
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: 'Nessuno' })[0] as HTMLElement)
    })
    expect(calls.at(-1)?.picks).toEqual({ tasks: [] })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /tag: ops/ }))
    })
    expect(calls.at(-1)?.picks).toEqual({ tasks: ['tk1', 'tk3'] })
  })

  it("passa da una conversazione all'altra, ne crea una nuova e ne elimina una", async () => {
    const loaded: string[] = []
    const removed: string[] = []
    await openChat({
      load: async (id) => {
        loaded.push(id)
        return state({
          id,
          messages: [
            {
              id: 'm',
              role: 'assistant',
              content: `Contenuto di ${id}`,
              createdAt: '',
            },
          ],
        })
      },
      remove: async (id) => {
        removed.push(id)
      },
    })
    expect(screen.getByText('Contenuto di c1')).toBeTruthy()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Seconda/ }))
    })
    expect(loaded.at(-1)).toBe('c2')
    expect(screen.getByText('Contenuto di c2')).toBeTruthy()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /nuova conversazione/i }))
    })
    expect(screen.queryByText('Contenuto di c2')).toBeNull()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Elimina: Seconda' }))
    })
    expect(removed).toEqual([])
    const dialog = screen.getByRole('dialog', {
      name: 'Elimina conversazione',
    })
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Elimina' }))
    })
    expect(removed).toEqual(['c2'])
  })

  it('suggerisce i comandi scrivendo /', async () => {
    await openChat({ load: async () => state(), send: async () => state() })
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Messaggio'), {
        target: { value: '/co' },
      })
    })
    expect(screen.getByText('/compact')).toBeTruthy()
    expect(screen.queryByText('/clear')).toBeNull()
  })

  it('avvisa quando il contesto è grande e propone di compattare', async () => {
    const sent: string[] = []
    await openChat({
      load: async () =>
        state({
          messages: [{ id: '1', role: 'user', content: 'x', createdAt: '' }],
          usage: {
            ...baseUsage,
            conversationTokens: 100000,
            totalTokens: 130000,
            ratio: 0.65,
            level: 'large',
          },
        }),
      send: async (_id, t) => {
        sent.push(t)
        return state()
      },
    })
    expect(screen.getByRole('alert').textContent).toMatch(/molto grande/)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /compatta ora/i }))
    })
    expect(sent).toEqual(['/compact'])
  })

  it('invia in una nuova conversazione la domanda arrivata dalla cattura rapida', async () => {
    const calls: string[] = []
    await openChat({
      load: async () => state(),
      create: async () => {
        calls.push('create')
        return state({ id: 'c9' })
      },
      send: async (id: never, t: never) => {
        calls.push(`send:${id}:${t}`)
        return state({ id: 'c9' })
      },
    })
    await act(async () => {
      quickListener?.({ view: 'chat', text: 'Che task ho oggi?' })
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    expect(calls).toEqual(['create', 'send:c9:Che task ho oggi?'])
  })

  it('allega un PDF, lo mostra come chip e lo rimuove', async () => {
    const att = {
      id: 'att-1',
      name: 'specifiche.pdf',
      kind: 'pdf' as const,
      text: 'testo',
      chars: 5,
      truncated: false,
      pages: 4,
      addedAt: '',
    }
    const calls: string[] = []
    await openChat({
      load: async () => state(),
      attach: async (id: never) => {
        calls.push(`attach:${id}`)
        return state({ attachments: [att] })
      },
      detach: async (_id: never, aid: never) => {
        calls.push(`detach:${aid}`)
        return state()
      },
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Allega PDF o Markdown' }))
    })
    expect(calls[0]).toMatch(/^attach:/)
    const list = screen.getByRole('list', { name: 'Allegati' })
    expect(list.textContent).toContain('specifiche.pdf')
    expect(list.textContent).toContain('4 pag.')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Rimuovi allegato specifiche.pdf' }))
    })
    expect(calls[1]).toBe('detach:att-1')
    expect(screen.queryByRole('list', { name: 'Allegati' })).toBeNull()
  })

  it('senza chiave API invita a configurarla', async () => {
    await openChat({ load: async () => state(), send: async () => state() }, false)
    expect(screen.getByText(/Manca la chiave API/)).toBeTruthy()
  })
})

describe('sezioni Snippets e API', () => {
  const snippetStore: Record<string, unknown>[] = []
  const requestStore: Record<string, unknown>[] = []
  const calls: {
    run: string[]
    send: Record<string, unknown>[]
    stop: number
  } = {
    run: [],
    send: [],
    stop: 0,
  }
  let outputListener: ((e: { runId: string; stream: 'stdout' | 'stderr'; text: string }) => void) | null =
    null

  async function openSection(
    label: RegExp,
    snippets: Record<string, unknown>[] = [],
    requests: Record<string, unknown>[] = [],
  ) {
    snippetStore.length = 0
    snippetStore.push(...snippets)
    requestStore.length = 0
    requestStore.push(...requests)
    calls.run = []
    calls.send = []
    calls.stop = 0
    outputListener = null
    snap = { ...snapshot, snippets: [...snippets], requests: [...requests] }
    const d = desktop() as unknown as Record<string, unknown>
    const crud = (store: Record<string, unknown>[]) => ({
      list: async () => [...store],
      save: async (e: Record<string, unknown>) => {
        const saved = { ...e, updatedAt: '2026-12-03T10:00:00.000Z' }
        const at = store.findIndex((x) => x.id === e.id)
        if (at >= 0) store[at] = saved
        else store.unshift(saved)
        return saved
      },
      remove: async () => undefined,
    })
    d.snippets = {
      ...crud(snippetStore),
      run: async (runId: string, code: string) => {
        calls.run.push(code)
        outputListener?.({ runId, stream: 'stdout', text: 'ciao dal nodo\n' })
        return {
          exitCode: 0,
          timedOut: false,
          stopped: false,
          truncated: false,
          durationMs: 12,
        }
      },
      stop: async () => {
        calls.stop++
      },
      onOutput: (l: typeof outputListener) => {
        outputListener = l
        return () => {
          outputListener = null
        }
      },
    }
    d.apiCollections = crud([])
    d.apiEnvironments = crud([])
    d.requests = {
      ...crud(requestStore),
      send: async (_id: string, r: Record<string, unknown>) => {
        calls.send.push(r)
        return {
          status: 201,
          statusText: 'Created',
          durationMs: 42,
          sizeBytes: 17,
          headers: [['content-type', 'application/json']],
          body: '{"ok":true,"n":1}',
          isText: true,
          truncated: false,
          url: 'https://api.test/x',
        }
      },
      cancel: async () => undefined,
    }
    d.documents = { list: async () => [] }
    d.ai = {
      engine: async () => 'api',
      status: async () => ({ hasKey: true, model: 'm' }),
    }
    ;(window as unknown as { desktop: unknown }).desktop = d
    window.matchMedia ??= (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    })) as never
    await act(async () => {
      render(<App />)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    await act(async () => {
      fireEvent.click(
        screen.getAllByRole('button', {
          name: /^strumenti/i,
        })[0] as HTMLElement,
      )
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: label })[0] as HTMLElement)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
  }

  const wait = (ms = 30) =>
    act(async () => {
      await new Promise((r) => setTimeout(r, ms))
    })

  const snippet = (over: Record<string, unknown> = {}) => ({
    id: 'sn1',
    title: 'Prova',
    code: 'console.log(1)',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-02T10:00:00.000Z',
    deletedAt: null,
    ...over,
  })

  const apiReq = (over: Record<string, unknown> = {}) => ({
    id: 'rq1',
    title: 'Crea utente',
    method: 'POST',
    url: 'https://api.test/x',
    params: [],
    pathVars: [],
    headers: [],
    bodyType: 'json',
    body: '{"a":1}',
    form: [],
    auth: { type: 'none', token: '', username: '', password: '' },
    timeoutSec: 30,
    followRedirects: true,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-02T10:00:00.000Z',
    deletedAt: null,
    ...over,
  })

  it('Snippets: parte vuoto e crea uno snippet', async () => {
    await openSection(/^snippets/i)
    expect(screen.getByText(/Nessuno snippet/)).toBeTruthy()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /nuovo snippet/i }))
    })
    expect(snippetStore).toHaveLength(1)
    expect(screen.getByLabelText('Codice')).toBeTruthy()
  })

  it('Snippets: esegue e mostra output e stato', async () => {
    await openSection(/^snippets/i, [snippet()])
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^esegui/i }))
    })
    await wait()
    expect(calls.run).toEqual(['console.log(1)'])
    expect(screen.getByRole('log', { name: 'Output' }).textContent).toContain('ciao dal nodo')
    const toggle = screen.getByRole('button', { name: /chiudi l'output/i })
    await act(async () => {
      fireEvent.click(toggle)
    })
    expect(screen.getByRole('button', { name: /apri l'output/i }).getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('log', { name: 'Output' })).toBeNull()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /apri l'output/i }))
    })
    expect(screen.getByRole('log', { name: 'Output' }).textContent).toContain('ciao dal nodo')
  })

  it('Snippets: elimina lo snippet mandandolo nel cestino', async () => {
    await openSection(/^snippets/i, [snippet()])
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^elimina/i }))
    })
    await wait()
    expect(snippetStore[0]).toMatchObject({ id: 'sn1' })
    expect(snippetStore[0]?.deletedAt).toBeTruthy()
  })

  it('API: parte vuota e crea una richiesta', async () => {
    await openSection(/^api/i)
    expect(screen.getByText(/Nessuna richiesta/)).toBeTruthy()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /nuova richiesta/i }))
    })
    expect(requestStore).toHaveLength(1)
    expect(screen.getByLabelText('URL')).toBeTruthy()
  })

  it('API: invia la richiesta e mostra stato, corpo formattato e header', async () => {
    await openSection(/^api/i, [], [apiReq()])
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^invia/i }))
    })
    await wait()
    expect(calls.send[0]).toMatchObject({
      method: 'POST',
      url: 'https://api.test/x',
      body: '{"a":1}',
    })
    expect(screen.getByText(/201 Created/)).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Corpo della risposta' }).textContent).toContain('"ok": true')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /header \(1\)/i }))
    })
    expect(screen.getByText('content-type')).toBeTruthy()
  })

  it('API: aggiunge un parametro e lo salva', async () => {
    await openSection(/^api/i, [], [apiReq()])
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /aggiungi riga/i }))
    })
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Parametri: chiave 1'), {
        target: { value: 'page' },
      })
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 800))
    })
    const params = requestStore[0]?.params as { key: string }[]
    expect(params[0]?.key).toBe('page')
  })

  it("API: variabili di percorso (:id) dall'URL, con valore usato nell'invio", async () => {
    await openSection(
      /^api/i,
      [],
      [
        apiReq({
          id: 'rq-path',
          title: 'Post per id',
          method: 'GET',
          bodyType: 'none',
          url: 'https://api.test/posts/:id',
        }),
      ],
    )
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Valore di :id'), {
        target: { value: '9' },
      })
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^invia/i }))
    })
    await wait()
    const sent = calls.send[0] as {
      pathVars: { key: string; value: string }[]
    }
    expect(sent.pathVars[0]).toMatchObject({ key: 'id', value: '9' })
  })

  it('API: elimina la richiesta mandandola nel cestino', async () => {
    await openSection(/^api/i, [], [apiReq()])
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^elimina/i }))
    })
    await wait()
    expect(requestStore[0]?.deletedAt).toBeTruthy()
  })
})

describe('sezione SQL', () => {
  const queries: Record<string, unknown>[] = []
  const csvFiles: Record<string, unknown>[] = []
  const conns: Record<string, unknown>[] = []
  const runs: { source: string; sql: string; allowWrite: boolean }[] = []

  async function openSql(
    initialQueries: Record<string, unknown>[] = [],
    csv: Record<string, unknown>[] = [],
  ) {
    queries.length = 0
    queries.push(...initialQueries)
    csvFiles.length = 0
    csvFiles.push(...csv)
    conns.length = 0
    runs.length = 0
    snap = { ...snapshot }
    const d = desktop() as unknown as Record<string, unknown>
    d.sql = {
      queries: {
        list: async () => [...queries],
        save: async (q: Record<string, unknown>) => {
          const saved = { ...q, updatedAt: '2026-12-03T10:00:00.000Z' }
          const at = queries.findIndex((x) => x.id === q.id)
          if (at >= 0) queries[at] = saved
          else queries.unshift(saved)
          return saved
        },
        remove: async (id: string) => {
          const at = queries.findIndex((x) => x.id === id)
          if (at >= 0) queries.splice(at, 1)
        },
      },
      csv: {
        list: async () => [...csvFiles],
        add: async () => {
          const f = {
            id: 'csv-new',
            path: 'C:/dati/vendite.csv',
            table: 'vendite',
            delimiter: '',
            header: true,
            createdAt: '',
            updatedAt: '',
          }
          csvFiles.push(f)
          return [f]
        },
        save: async (f: Record<string, unknown>) => f,
        remove: async () => undefined,
      },
      connections: {
        list: async () => [...conns],
        save: async (c: unknown) => c,
        remove: async () => undefined,
      },
      schema: async () => [
        {
          name: 'vendite',
          columns: [
            { name: 'id', type: 'INTEGER' },
            { name: 'cliente', type: 'TEXT' },
          ],
        },
      ],
      run: async (source: string, sql: string, allowWrite: boolean) => {
        runs.push({ source, sql, allowWrite })
        if (/delete/i.test(sql))
          return {
            columns: [],
            rows: [],
            rowCount: 0,
            truncated: false,
            affected: 2,
            durationMs: 3,
            kind: 'write',
          }
        return {
          columns: ['id', 'cliente'],
          rows: [
            [1, 'Anna'],
            [2, null],
          ],
          rowCount: 2,
          truncated: false,
          affected: null,
          durationMs: 5,
          kind: 'read',
        }
      },
      test: async () => undefined,
      pickDbFile: async () => null,
    }
    d.documents = { list: async () => [] }
    d.ai = {
      engine: async () => 'api',
      status: async () => ({ hasKey: true, model: 'm' }),
    }
    ;(window as unknown as { desktop: unknown }).desktop = d
    window.matchMedia ??= (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    })) as never
    await act(async () => {
      render(<App />)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    await act(async () => {
      fireEvent.click(
        screen.getAllByRole('button', {
          name: /^strumenti/i,
        })[0] as HTMLElement,
      )
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /^sql/i })[0] as HTMLElement)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30))
    })
  }

  const query = (over: Record<string, unknown> = {}) => ({
    id: 'q1',
    title: 'Vendite per cliente',
    sql: 'SELECT * FROM vendite',
    source: 'csv',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-02T10:00:00.000Z',
    deletedAt: null,
    ...over,
  })

  const wait = (ms = 30) =>
    act(async () => {
      await new Promise((r) => setTimeout(r, ms))
    })

  it('parte vuota e crea una query', async () => {
    await openSql()
    expect(screen.getByText(/Nessuna query/)).toBeTruthy()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /nuova query/i }))
    })
    await wait()
    expect(queries).toHaveLength(1)
    expect(screen.getByLabelText('Query SQL')).toBeTruthy()
  })

  it('esegue una SELECT, mostra la tabella e NULL', async () => {
    await openSql([query()])
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^esegui/i }))
    })
    await wait()
    expect(runs).toEqual([{ source: 'csv', sql: 'SELECT * FROM vendite', allowWrite: false }])
    const table = screen.getByRole('table', { name: 'Risultati' })
    expect(table.textContent).toContain('Anna')
    expect(table.textContent).toContain('NULL')
    expect(screen.getByText(/2 righe/)).toBeTruthy()
  })

  it('una DELETE chiede conferma prima di partire', async () => {
    await openSql([query({ id: 'q-del', sql: 'DELETE FROM vendite' })])
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^esegui/i }))
    })
    expect(runs).toHaveLength(0)
    expect(screen.getByRole('dialog', { name: /modificare i dati/i })).toBeTruthy()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^annulla/i }))
    })
    expect(runs).toHaveLength(0)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^esegui/i }))
    })
    await act(async () => {
      fireEvent.click(
        within(screen.getByRole('dialog')).getByRole('button', {
          name: /^esegui/i,
        }),
      )
    })
    await wait()
    expect(runs).toEqual([{ source: 'csv', sql: 'DELETE FROM vendite', allowWrite: true }])
    expect(screen.getByText(/2 righe interessate/)).toBeTruthy()
  })

  it('i risultati si chiudono e riaprono; la tabella dello schema inserisce un SELECT', async () => {
    await openSql([query({ id: 'q-schema', sql: '' })])
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^esegui/i }))
    })
    await wait()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'vendite' }))
    })
    expect((screen.getByLabelText('Query SQL') as HTMLTextAreaElement).value).toBe(
      'SELECT * FROM vendite LIMIT 100;',
    )
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /chiudi i risultati/i }))
    })
    expect(screen.getByRole('button', { name: /apri i risultati/i }).getAttribute('aria-expanded')).toBe(
      'false',
    )
  })

  it('«Carica CSV» aggiunge il file come tabella', async () => {
    await openSql([query({ id: 'q-csv' })])
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /carica csv/i }))
    })
    await wait()
    expect(csvFiles).toHaveLength(1)
    expect(screen.getByText(/ora sono tabelle/)).toBeTruthy()
  })

  it('elimina la query dopo conferma', async () => {
    await openSql([query({ id: 'q-rm' })])
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Elimina:/ }))
    })
    await act(async () => {
      fireEvent.click(
        within(screen.getByRole('dialog')).getByRole('button', {
          name: /^elimina/i,
        }),
      )
    })
    await wait()
    expect(queries).toHaveLength(0)
  })
})

describe('sezione Backup', () => {
  const calls: {
    compress: Record<string, unknown>[]
    extract: Record<string, unknown>[]
  } = {
    compress: [],
    extract: [],
  }

  async function openBackup(extractError?: string) {
    calls.compress = []
    calls.extract = []
    snap = { ...snapshot }
    const d = desktop() as unknown as Record<string, unknown>
    d.archive = {
      pickFolder: async (title: string) => (/destinazione/i.test(title) ? 'C:/dest' : 'C:/progetti/app'),
      pickZip: async () => 'C:/backup/app.zip',
      pickSaveZip: async (name: string) => `C:/backup/${name}`,
      listFolder: async () => [
        { name: 'src', isDirectory: true },
        { name: '.env', isDirectory: false },
        { name: 'README.md', isDirectory: false },
      ],
      compress: async (req: Record<string, unknown>) => {
        calls.compress.push(req)
        return {
          outputPath: req.outputPath,
          password: 'Pa55!word#xyz12',
          sizeBytes: 2048,
          fileCount: 3,
        }
      },
      extract: async (req: Record<string, unknown>) => {
        calls.extract.push(req)
        if (extractError)
          throw new Error(`Error invoking remote method 'archive:extract': Error: ${extractError}`)
        return { extractedTo: 'C:/dest/extracted_app_1', fileCount: 3 }
      },
      onProgress: () => () => undefined,
    }
    // la vista aperta dal test precedente (atomo globale) potrebbe essere SQL: serve almeno uno stub
    d.sql = {
      queries: { list: async () => [] },
      csv: { list: async () => [] },
      connections: { list: async () => [] },
      schema: async () => [],
    }
    d.documents = { list: async () => [] }
    d.ai = {
      engine: async () => 'api',
      status: async () => ({ hasKey: true, model: 'm' }),
    }
    ;(window as unknown as { desktop: unknown }).desktop = d
    window.matchMedia ??= (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    })) as never
    await act(async () => {
      render(<App />)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /^backup/i })[0] as HTMLElement)
    })
  }

  const wait = (ms = 30) =>
    act(async () => {
      await new Promise((r) => setTimeout(r, ms))
    })

  it('comprime: sceglie la cartella, seleziona, crea e mostra la password una volta sola', async () => {
    await openBackup()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /seleziona cartella/i }))
    })
    await wait()
    expect(
      within(screen.getByRole('region', { name: 'Elementi da archiviare' })).getByRole('status').textContent,
    ).toBe('0 di 3 selezionati')
    expect(
      (
        screen.getByRole('button', {
          name: /crea backup/i,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /seleziona tutto/i }))
    })
    expect(screen.getByText('3 di 3 selezionati')).toBeTruthy()
    // opzioni per sviluppatori: 6 su 11 incluse di default
    expect(screen.getByText('6/11 incluse')).toBeTruthy()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /crea backup/i }))
    })
    await wait()
    expect(calls.compress[0]).toMatchObject({
      sourceDir: 'C:/progetti/app',
      items: ['src', '.env', 'README.md'],
      outputPath: expect.stringMatching(/^C:\/backup\/backup_\d{4}-\d{2}-\d{2}\.zip$/),
    })
    expect((calls.compress[0] as { excludedFilters: string[] }).excludedFilters.sort()).toEqual([
      'build',
      'git',
      'logs',
      'next',
      'nodeModules',
    ])
    const dialog = screen.getByRole('dialog', { name: /backup completato/i })
    expect(dialog.textContent).toContain('Pa55!word#xyz12')
    const close = within(dialog)
      .getAllByRole('button', { name: /^chiudi/i })
      .at(-1) as HTMLButtonElement
    expect(close.disabled).toBe(true)
    await act(async () => {
      fireEvent.click(
        within(dialog).getByRole('checkbox', {
          name: /ho salvato la password/i,
        }),
      )
    })
    await act(async () => {
      fireEvent.click(close)
    })
    expect(screen.queryByRole('dialog', { name: /backup completato/i })).toBeNull()
  })

  it('estrae con la password e mostra la cartella creata', async () => {
    await openBackup()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Estrai' }))
    })
    const go = () => screen.getByRole('button', { name: /decomprimi/i }) as HTMLButtonElement
    expect(go().disabled).toBe(true)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /scegli zip/i }))
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /scegli cartella/i }))
    })
    await wait()
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Password'), {
        target: { value: 'segreta' },
      })
    })
    await act(async () => {
      fireEvent.click(go())
    })
    await wait()
    expect(calls.extract[0]).toEqual({
      zipPath: 'C:/backup/app.zip',
      destinationDir: 'C:/dest',
      password: 'segreta',
    })
    expect(screen.getByText(/Estrazione completata \(3 file\) in: C:\/dest\/extracted_app_1/)).toBeTruthy()
    expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe('')
  })

  it('password errata: mostra l’errore senza il prefisso tecnico', async () => {
    await openBackup('Estrazione fallita (password errata?): Incorrect password')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Estrai' }))
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /scegli zip/i }))
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /scegli cartella/i }))
    })
    await wait()
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Password'), {
        target: { value: 'no' },
      })
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /decomprimi/i }))
    })
    await wait()
    expect(screen.getByRole('alert').textContent).toBe(
      'Estrazione fallita (password errata?): Incorrect password',
    )
  })
})

describe('cattura rapida', () => {
  const setup = () => {
    const calls: [string, unknown][] = []
    const rec =
      (name: string) =>
      async (...a: unknown[]) => {
        calls.push([name, a.length > 1 ? a : a[0]])
      }
    ;(window as unknown as { desktop: unknown }).desktop = {
      quick: {
        saveNote: rec('note'),
        saveTask: rec('task'),
        create: rec('create'),
        ask: rec('ask'),
        close: rec('close'),
      },
    }
    render(<QuickCapture />)
    return calls
  }
  const type = (text: string) =>
    fireEvent.change(screen.getByLabelText('Testo'), {
      target: { value: text },
    })
  const enter = () => fireEvent.keyDown(screen.getByLabelText('Testo'), { key: 'Enter' })

  it('offre sei tipi e Tab li scorre', () => {
    setup()
    const kinds = ['Nota', 'Task', 'Documento', 'Snippets', 'API', 'AI']
    for (const k of kinds) expect(screen.getByRole('button', { name: new RegExp(k) })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Nota/ }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.keyDown(screen.getByLabelText('Testo'), { key: 'Tab' })
    expect(screen.getByRole('button', { name: /Task/ }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.keyDown(screen.getByLabelText('Testo'), {
      key: 'Tab',
      shiftKey: true,
    })
    fireEvent.keyDown(screen.getByLabelText('Testo'), {
      key: 'Tab',
      shiftKey: true,
    })
    expect(screen.getByRole('button', { name: /AI/ }).getAttribute('aria-pressed')).toBe('true')
  })

  it('salva codice, richiesta API e domanda', async () => {
    const run = async (kind: RegExp, text: string, method?: string) => {
      cleanup() // la finestra vera si chiude dopo il salvataggio: ne apro una nuova per ogni caso
      const calls = setup()
      fireEvent.click(screen.getByRole('button', { name: kind }))
      if (method)
        fireEvent.change(screen.getByLabelText('Metodo HTTP'), {
          target: { value: method },
        })
      type(text)
      await act(async () => enter())
      return calls[0]
    }
    expect(await run(/Documento/, '# Titolo')).toEqual(['create', { kind: 'doc', text: '# Titolo' }])
    expect(await run(/Snippets/, 'console.log(1)')).toEqual([
      'create',
      { kind: 'code', text: 'console.log(1)' },
    ])
    expect(await run(/API/, 'https://api.test/x', 'POST')).toEqual([
      'create',
      { kind: 'api', text: 'https://api.test/x', method: 'POST' },
    ])
    expect(await run(/AI/, 'Che giorno è?')).toEqual(['ask', 'Che giorno è?'])
  })

  it('salva il task con titolo (prima riga) e descrizione (il resto)', async () => {
    const calls = setup()
    fireEvent.click(screen.getByRole('button', { name: /Task/ }))
    type('Chiamare il fornitore\nVerificare il contratto\nentro venerdì')
    await act(async () => enter())
    expect(calls[0]).toEqual(['task', ['Chiamare il fornitore', 'Verificare il contratto\nentro venerdì']])
  })

  it('non salva testo vuoto e Esc chiude', async () => {
    const calls = setup()
    await act(async () => enter())
    fireEvent.keyDown(screen.getByLabelText('Testo'), { key: 'Escape' })
    expect(calls).toEqual([['close', undefined]])
  })
})

describe('sezione Allarmi', () => {
  const stored: Record<string, unknown>[] = []
  const timerStore: Record<string, unknown>[] = []
  const calls: string[] = []
  async function openAlarms(list: Record<string, unknown>[] = []) {
    timerStore.length = 0
    stored.length = 0
    stored.push(...list)
    calls.length = 0
    snap = snapshot
    const d = desktop() as unknown as Record<string, unknown>
    d.timers = {
      list: async () => [...timerStore],
      save: async (t: Record<string, unknown>) => {
        calls.push(`timer:${t.durationSec}:${t.state}:${t.label}`)
        const i = timerStore.findIndex((x) => x.id === t.id)
        if (i >= 0) timerStore[i] = t
        else timerStore.push(t)
        return t
      },
      remove: async (id: string) => {
        calls.push(`timer-remove:${id}`)
        timerStore.splice(
          timerStore.findIndex((x) => x.id === id),
          1,
        )
      },
    }
    d.alarms = {
      list: async () => [...stored],
      save: async (a: Record<string, unknown>) => {
        calls.push(`save:${a.time}:${a.enabled}:${(a.days as number[]).join('')}:${a.date ?? ''}`)
        const i = stored.findIndex((x) => x.id === a.id)
        if (i >= 0) stored[i] = a
        else stored.push(a)
        return a
      },
      remove: async (id: string) => {
        calls.push(`remove:${id}`)
        stored.splice(
          stored.findIndex((x) => x.id === id),
          1,
        )
      },
      test: async (a: Record<string, unknown>) => {
        calls.push(`test:${a.time}`)
      },
    }
    ;(window as unknown as { desktop: unknown }).desktop = d
    window.matchMedia ??= (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    })) as never
    await act(async () => {
      render(<App />)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^allarmi/i }))
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30))
    })
  }
  const alarm = (over: Record<string, unknown> = {}) => ({
    id: 'al-1',
    label: 'Standup',
    time: '09:30',
    days: [1, 2, 3, 4, 5],
    date: null,
    enabled: true,
    sound: true,
    lastFiredAt: null,
    createdAt: '',
    updatedAt: '',
    ...over,
  })

  it('mostra le sveglie, la prossima e la ripetizione', async () => {
    await openAlarms([alarm()])
    expect(screen.getByRole('heading', { name: 'Allarmi' })).toBeTruthy()
    expect(screen.getByText('Standup')).toBeTruthy()
    expect(screen.getByText('Lun–Ven')).toBeTruthy()
    expect(screen.getByText('Prossima sveglia')).toBeTruthy()
  })

  it('attiva e disattiva, prova ed elimina', async () => {
    await openAlarms([alarm()])
    await act(async () => {
      fireEvent.click(screen.getByRole('switch', { name: /disattiva la sveglia 09:30/i }))
    })
    expect(calls).toContain('save:09:30:false:12345:')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Prova la notifica' }))
    })
    expect(calls).toContain('test:09:30')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Elimina la sveglia' }))
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Elimina' }))
    })
    expect(calls).toContain('remove:al-1')
  })

  it('crea una sveglia ricorrente dai giorni scelti', async () => {
    await openAlarms([])
    expect(screen.getByText(/Premi «Nuova sveglia»/)).toBeTruthy()
    await act(async () => {
      fireEvent.click(
        screen.getAllByRole('button', {
          name: /nuova sveglia/i,
        })[0] as HTMLElement,
      )
    })
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Orario'), {
        target: { value: '06:45' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Lun–Ven' }))
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Salva' }))
    })
    expect(calls).toContain('save:06:45:true:12345:')
  })

  it('avvia un countdown dai tempi pronti e lo mette in pausa', async () => {
    await openAlarms([])
    const presets = screen.getByRole('group', { name: 'Tempi pronti' })
    for (const label of ['5 min', '10 min', '15 min', '30 min', '60 min'])
      expect(within(presets).getByRole('button', { name: label })).toBeTruthy()
    await act(async () => {
      fireEvent.click(within(presets).getByRole('button', { name: /10 min/ }))
    })
    expect(calls).toContain('timer:600:running:')
    const card = screen.getByRole('article', { name: /Countdown 10 min/ })
    expect(within(card).getByRole('timer').getAttribute('aria-label')).toMatch(/(9:5\d|10:0\d)/)
    await act(async () => {
      fireEvent.click(within(card).getByRole('button', { name: /Pausa/ }))
    })
    expect(calls).toContain('timer:600:paused:')
    expect(
      within(screen.getByRole('article', { name: /Countdown 10 min/ })).getByText(/In pausa/),
    ).toBeTruthy()
  })

  it('avvia un countdown personalizzato con nome e lo elimina', async () => {
    await openAlarms([])
    const start = screen.getByRole('button', {
      name: 'Avvia',
    }) as HTMLButtonElement
    expect(start.disabled).toBe(true)
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Minuti'), {
        target: { value: '2' },
      })
      fireEvent.change(screen.getByLabelText('Secondi'), {
        target: { value: '30' },
      })
      fireEvent.change(screen.getByLabelText('Nome del countdown'), {
        target: { value: 'Pizza' },
      })
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Avvia' }))
    })
    expect(calls).toContain('timer:150:running:Pizza')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Elimina il countdown' }))
    })
    expect(calls.some((c) => c.startsWith('timer-remove:'))).toBe(true)
  })
})

describe('sezione Git', () => {
  const calls: string[] = []
  const repo = (id: string, name: string, over: Record<string, unknown> = {}) => ({
    id,
    name,
    path: `C:/repo/${name}`,
    lastOpenedAt: null,
    description: '',
    tags: [],
    aiBlocked: false,
    commitInstructions: '',
    aiExclude: [],
    pullStrategy: 'ff-only',
    pushBlockedBranches: [],
    hooks: { preCommit: [], commitMsg: [], prePush: [] },
    hooksTrust: '',
    createdAt: '',
    updatedAt: '',
    ...over,
  })
  const commit = (n: number) => ({
    hash: String(n).padStart(40, 'a'),
    shortHash: String(n).padStart(7, 'a'),
    parents: n === 1 ? [String(2).padStart(40, 'a')] : [],
    author: 'Maurizio',
    email: 'm@x.it',
    date: '2026-12-03T10:00:00+01:00',
    subject: `feat: commit ${n}`,
    refs: n === 1 ? ['HEAD → main'] : [],
  })
  const baseStatus = {
    branch: 'main',
    head: 'abc1234',
    upstream: 'origin/main',
    ahead: 2,
    behind: 0,
    operation: null,
    truncated: false,
    files: [
      { path: 'src/a.ts', index: null, worktree: 'modified', conflict: false },
      { path: 'src/b.ts', index: 'added', worktree: null, conflict: false },
      {
        path: 'nuovo.txt',
        index: null,
        worktree: 'untracked',
        conflict: false,
      },
    ],
  }

  async function openGit(
    options: {
      repos?: Record<string, unknown>[]
      info?: Record<string, unknown>
      status?: (id: string) => Promise<unknown>
      commit?: (input: Record<string, unknown>) => Promise<unknown>
      aiPreview?: Record<string, unknown>
      aiSuggest?: Record<string, unknown>
      pull?: (input: Record<string, unknown>) => Promise<unknown>
      push?: (input: Record<string, unknown>) => Promise<unknown>
      removeBranch?: (name: string, force: boolean) => Promise<unknown>
      ghToken?: boolean
      ghRemote?: boolean
      rebaseState?: Record<string, unknown>
      readme?: Record<string, unknown> | null
      onGitOutput?: (listener: (e: Record<string, string>) => void) => () => void
      /** Parte dall'elenco delle repo invece che dalla repo ricordata. */
      showList?: boolean
    } = {},
  ) {
    calls.length = 0
    snap = snapshot
    localStorage.clear()
    const repos = options.repos ?? [repo('r1', 'dev-hub'), repo('r2', 'altro')]
    // chi usa già l'app ha una repo ricordata: si apre quella, non l'elenco
    if (repos[0] && !options.showList) localStorage.setItem('devhub.git.repo', String(repos[0].id))
    const d = desktop() as unknown as Record<string, unknown>
    // La vista aperta in precedenza (atomi condivisi tra i test) può essere Allarmi: servono i suoi dati.
    d.timers = {
      list: async () => [],
      save: async (t: unknown) => t,
      remove: async () => undefined,
    }
    d.alarms = {
      list: async () => [],
      save: async (a: unknown) => a,
      remove: async () => undefined,
    }
    d.git = {
      info: async () =>
        options.info ?? {
          available: true,
          version: '2.43.0',
          supported: true,
          problem: '',
        },
      repos: {
        list: async () => [...repos],
        folderProbe: async (dir: string) => ({ folder: dir, isRepo: true }),
        hasOrigin: async () => true,
        add: async () => {
          calls.push('add')
          return null
        },
        relink: async (id: string) => {
          calls.push(`relink:${id}`)
          return null
        },
        update: async (r: Record<string, unknown>) => {
          calls.push(`update:${r.id}:${r.aiBlocked}`)
          if (r.tags) calls.push(`details:${r.id}:${r.description}:${(r.tags as string[]).join('|')}`)
          const i = repos.findIndex((x) => x.id === r.id)
          repos[i] = r
          return r
        },
        remove: async (id: string) => {
          calls.push(`remove:${id}`)
          repos.splice(
            repos.findIndex((x) => x.id === id),
            1,
          )
        },
        open: async (id: string) => repos.find((r) => r.id === id),
        reveal: async () => undefined,
        readme: async (id: string) => {
          calls.push(`readme:${id}`)
          return options.readme === undefined
            ? {
                name: 'README.md',
                content: '# Dev Hub\n\nApp desktop **personale**.\n\n![logo](x.png)',
                truncated: false,
                markdown: true,
              }
            : options.readme
        },
        globalIdentity: async () => ({
          name: 'Maurizio',
          email: 'm@example.it',
        }),
        openTerminal: async (id: string) => void calls.push(`terminal:${id}`),
        openVscode: async (id: string) => void calls.push(`vscode:${id}`),
      },
      status:
        options.status ??
        (async (id: string) => {
          calls.push(`status:${id}`)
          return baseStatus
        }),
      branches: async () => ['main', 'feature/x'],
      fileDiff: async (_id: string, req: Record<string, unknown>) => {
        calls.push(`diff:${req.kind}:${req.path}`)
        return {
          patch: '@@ -1 +1 @@\n-prima\n+dopo',
          truncated: false,
          binary: false,
        }
      },
      stage: async (_id: string, paths: string[] | null) => {
        calls.push(`stage:${paths ? paths.join(',') : '*'}`)
      },
      unstage: async (_id: string, paths: string[] | null) => {
        calls.push(`unstage:${paths ? paths.join(',') : '*'}`)
      },
      discard: async (_id: string, paths: string[]) => {
        calls.push(`discard:${paths.join(',')}`)
      },
      commit: async (_id: string, input: Record<string, unknown>) => {
        calls.push(`commit:${input.message}:${input.skipHooks}`)
        return options.commit
          ? options.commit(input)
          : { ok: true, hash: 'b'.repeat(40), subject: 'feat: x', hooks: [] }
      },
      sync: {
        fetch: async () => {
          calls.push('fetch')
          return { ok: true, message: 'Fetch completato.', hooks: [] }
        },
        pull: async (_id: string, input: Record<string, unknown>) => {
          calls.push(`pull:${input.autostash}`)
          return options.pull ? options.pull(input) : { ok: true, message: 'Pull completato.', hooks: [] }
        },
        push: async (_id: string, input: Record<string, unknown>) => {
          calls.push(`push:${input.forceWithLease}`)
          return options.push ? options.push(input) : { ok: true, message: 'Push completato.', hooks: [] }
        },
      },
      branch: {
        list: async () => [
          {
            name: 'main',
            remote: false,
            remoteName: '',
            current: true,
            upstream: 'origin/main',
            ahead: 1,
            behind: 0,
            gone: false,
            shortHash: 'abc1234',
            subject: 'feat: uno',
            date: '',
            merged: true,
          },
          {
            name: 'feature/x',
            remote: false,
            remoteName: '',
            current: false,
            upstream: '',
            ahead: 0,
            behind: 0,
            gone: false,
            shortHash: 'def5678',
            subject: 'wip',
            date: '',
            merged: false,
          },
          {
            name: 'origin/main',
            remote: true,
            remoteName: 'origin',
            current: false,
            upstream: '',
            ahead: 0,
            behind: 0,
            gone: false,
            shortHash: 'abc1234',
            subject: 'feat: uno',
            date: '',
            merged: true,
          },
        ],
        create: async (_id: string, i: Record<string, unknown>) => {
          calls.push(`branch-create:${i.name}:${i.from}:${i.switchTo}`)
          return i.name
        },
        switch: async (_id: string, i: Record<string, unknown>) => {
          calls.push(`branch-switch:${i.name}:${i.stash}:${i.reapply}`)
          return {
            branch: i.name,
            stashKept: false,
            message: `Ora sei su «${i.name}».`,
          }
        },
        rename: async (_id: string, from: string, to: string) =>
          void calls.push(`branch-rename:${from}:${to}`),
        mergePreview: async (_id: string, source: string) => ({
          target: 'main',
          source,
          count: 2,
          commits: [
            { hash: 'aaa1111', subject: 'feat: uno' },
            { hash: 'bbb2222', subject: 'fix: due' },
          ],
          fastForward: true,
          upToDate: false,
          blocked: null,
        }),
        merge: async (_id: string, i: Record<string, unknown>) => {
          calls.push(`branch-merge:${i.source}:${i.mode}`)
          return {
            ok: true,
            fastForward: true,
            message: `«${i.source}» integrato in «main».`,
          }
        },
        mergeAbort: async () => void calls.push('branch-merge-abort'),
        remove: async (_id: string, name: string, force: boolean) => {
          calls.push(`branch-remove:${name}:${force}`)
          if (options.removeBranch) await options.removeBranch(name, force)
        },
        removeRemote: async () => undefined,
      },
      stash: {
        list: async () => [
          {
            index: 0,
            ref: 'stash@{0}',
            message: 'lavoro a metà',
            branch: 'main',
            date: '2026-12-03T10:00:00+01:00',
          },
        ],
        push: async (_id: string, i: Record<string, unknown>) => {
          calls.push(`stash-push:${i.message}:${i.includeUntracked}`)
          return 'ok'
        },
        apply: async (_id: string, n: number) => {
          calls.push(`stash-apply:${n}`)
          return { message: 'Applicato.', conflicts: false }
        },
        pop: async (_id: string, n: number) => {
          calls.push(`stash-pop:${n}`)
          return { message: 'Ripristinato.', conflicts: false }
        },
        drop: async (_id: string, n: number) => void calls.push(`stash-drop:${n}`),
        show: async () => ({ patch: '@@ -1 +1 @@\n-a\n+b', truncated: false }),
        branch: async (_id: string, n: number, name: string) => void calls.push(`stash-branch:${n}:${name}`),
      },
      github: {
        releases: {
          list: async () => ({
            items: [
              {
                id: 7,
                tag: 'v1.0.0',
                name: 'Prima release',
                body: 'Note',
                draft: false,
                prerelease: false,
                target: 'main',
                author: 'm',
                url: 'https://github.com/o/r/releases/tag/v1.0.0',
                createdAt: '2026-11-01T10:00:00Z',
                publishedAt: '2026-11-01T10:00:00Z',
              },
            ],
            hasMore: false,
          }),
          create: async (_id: string, i: { tag: string; name: string }) => {
            calls.push(`gh-release-create:${i.tag}:${i.name}`)
            return {}
          },
          update: async () => ({}),
          remove: async () => undefined,
          generateNotes: async () => ({ name: 'x', body: 'y' }),
          rewrite: async (_id: string, _n: string, b: string) => b,
        },
        state: async () => ({
          remote: options.ghRemote === false ? null : { owner: 'o', repo: 'r' },
          token: {
            available: true,
            configured: options.ghToken !== false,
            login: 'maurizio',
          },
        }),
        token: {
          status: async () => ({
            available: true,
            configured: false,
            login: null,
          }),
          save: async (t: string) => {
            calls.push(`gh-token-save:${t}`)
            return { available: true, configured: true, login: 'maurizio' }
          },
          clear: async () => {
            calls.push('gh-token-clear')
            return { available: true, configured: false, login: null }
          },
        },
        open: async (u: string) => void calls.push(`gh-open:${u}`),
        repoInfo: async () => ({
          fullName: 'o/r',
          defaultBranch: 'main',
          private: false,
          url: 'https://github.com/o/r',
          hasIssues: true,
        }),
        meta: async () => ({
          labels: [
            { name: 'bug', color: 'ff0000' },
            { name: 'ui', color: '00ff00' },
          ],
          assignees: ['maurizio'],
          milestones: [{ number: 2, title: 'v1.0' }],
        }),
        pulls: {
          review: async (_id: string, n: number) => {
            calls.push(`pr-review:${n}`)
            return {
              number: n,
              title: 'Sistema il form',
              state: 'open',
              draft: false,
              author: 'ann',
              assignees: [],
              head: 'fix/form',
              base: 'main',
              headSha: 'a'.repeat(40),
              body: '',
              url: 'https://github.com/o/r/pull/4',
              files: [
                {
                  path: 'src/form.ts',
                  previousPath: '',
                  status: 'modified',
                  additions: 1,
                  deletions: 1,
                  patch: '@@ -1,2 +1,2 @@\n uno\n-due\n+DUE',
                },
              ],
              comments: [
                {
                  id: 5,
                  author: 'bob',
                  body: 'Perché maiuscolo?',
                  createdAt: '2026-12-01T10:00:00Z',
                  path: 'src/form.ts',
                  line: 2,
                  side: 'RIGHT',
                  inReplyTo: null,
                },
              ],
            }
          },
          submitReview: async (
            _id: string,
            input: { event: string; body: string; comments: unknown[] },
            sha: string,
          ) =>
            void calls.push(`pr-submit:${input.event}:${input.body}:${input.comments.length}:${sha.length}`),
          reply: async (_id: string, n: number, c: number, body: string) =>
            void calls.push(`pr-reply:${n}:${c}:${body}`),
          list: async (_id: string, state: string) => ({
            items: [
              {
                number: 4,
                title: 'Sistema il form',
                state: 'open',
                draft: false,
                author: 'ann',
                assignees: [],
                head: 'fix/form',
                base: 'main',
                url: 'https://github.com/o/r/pull/4',
                updatedAt: '',
              },
            ],
            hasMore: state === 'x',
          }),
          preview: async (_id: string, base: string) => {
            calls.push(`pr-preview:${base}`)
            return {
              included: [
                {
                  path: 'src/a.ts',
                  additions: 3,
                  deletions: 1,
                  truncated: false,
                },
              ],
              excluded: [],
              secrets: [],
              tokens: 800,
              base,
              head: 'feature/x',
              commits: 2,
              hasTemplate: true,
              published: true,
              unpushed: 0,
            }
          },
          draft: async (_id: string, base: string, ex: string[]) => {
            calls.push(`pr-draft:${base}:${ex.join(',')}`)
            return {
              title: 'feat(ui): aggiunge il form',
              body: '## Cosa cambia\nIl form.',
              notes: 'Mancano i test',
            }
          },
          create: async (_id: string, input: Record<string, unknown>) => {
            calls.push(
              `pr-create:${input.base}:${input.title}:${input.draft}:${(input.labels as string[]).join(',')}`,
            )
            return {
              pull: {
                number: 9,
                title: String(input.title),
                state: 'open',
                draft: input.draft === true,
                author: 'm',
                assignees: [],
                head: 'feature/x',
                base: String(input.base),
                url: 'https://github.com/o/r/pull/9',
                updatedAt: '',
              },
              warnings: [],
            }
          },
        },
        issues: {
          list: async (_id: string, f: Record<string, unknown>) => {
            calls.push(`issues:${f.state}:${f.label}:${f.text}`)
            return {
              items: [
                {
                  number: 3,
                  title: 'Il pulsante non risponde',
                  state: 'open',
                  stateReason: null,
                  body: 'Dettagli',
                  author: 'ann',
                  labels: [{ name: 'bug', color: 'ff0000' }],
                  assignees: [],
                  milestone: null,
                  comments: 1,
                  url: 'https://github.com/o/r/issues/3',
                  createdAt: '2026-12-01T10:00:00Z',
                  updatedAt: '',
                },
              ],
              hasMore: false,
            }
          },
          get: async (_id: string, n: number) => ({
            issue: {
              number: n,
              title: 'Il pulsante non risponde',
              state: 'open',
              stateReason: null,
              body: 'Dettagli del problema',
              author: 'ann',
              labels: [],
              assignees: [],
              milestone: null,
              comments: 1,
              url: 'https://github.com/o/r/issues/3',
              createdAt: '2026-12-01T10:00:00Z',
              updatedAt: '',
            },
            comments: [
              {
                id: 1,
                author: 'bob',
                body: 'Confermo',
                createdAt: '2026-12-02T10:00:00Z',
              },
            ],
          }),
          create: async (_id: string, input: Record<string, unknown>) => {
            calls.push(
              `issue-create:${input.title}:${(input.labels as string[]).join(',')}:${(input.assignees as string[]).join(',')}:${input.milestone}`,
            )
            return {
              number: 11,
              title: String(input.title),
              state: 'open',
              stateReason: null,
              body: '',
              author: 'm',
              labels: [],
              assignees: [],
              milestone: null,
              comments: 0,
              url: '',
              createdAt: '',
              updatedAt: '',
            }
          },
          setState: async (_id: string, n: number, state: string) => {
            calls.push(`issue-state:${n}:${state}`)
            return {
              number: n,
              title: 't',
              state: 'closed',
              stateReason: state,
              body: '',
              author: 'a',
              labels: [],
              assignees: [],
              milestone: null,
              comments: 0,
              url: '',
              createdAt: '',
              updatedAt: '',
            }
          },
          comment: async (_id: string, n: number, body: string) => {
            calls.push(`issue-comment:${n}:${body}`)
            return { id: 2, author: 'm', body, createdAt: '' }
          },
          draft: async (_id: string, text: string) => {
            calls.push(`issue-draft:${text}`)
            return {
              title: 'Il pulsante Salva non risponde',
              body: '## Problema\nNon fa nulla.',
              labels: ['bug'],
            }
          },
        },
      },
      release: {
        tags: async (_id: string, remote: boolean) => {
          calls.push(`tags:${remote}`)
          return [
            {
              name: 'v1.0.0',
              kind: 'annotated',
              commit: 'a'.repeat(40),
              shortCommit: 'aaaaaaa',
              date: '2026-11-01T10:00:00Z',
              subject: 'Prima versione',
              pushed: remote ? true : null,
            },
            {
              name: 'bozza',
              kind: 'lightweight',
              commit: 'b'.repeat(40),
              shortCommit: 'bbbbbbb',
              date: '2026-11-02T10:00:00Z',
              subject: 'wip',
              pushed: remote ? false : null,
            },
          ]
        },
        createTag: async (_id: string, i: Record<string, unknown>) => {
          calls.push(`tag-create:${i.name}:${i.commit}:${i.message}`)
          return {
            tag: {
              name: i.name,
              kind: 'annotated',
              commit: 'c'.repeat(40),
              shortCommit: 'ccccccc',
              date: '',
              subject: '',
              pushed: null,
            },
            warnings: ['Il commit non è ancora pubblicato'],
          }
        },
        deleteTag: async (_id: string, name: string, remote: boolean) =>
          void calls.push(`tag-delete:${name}:${remote}`),
        pushTag: async (_id: string, name: string | null) => {
          calls.push(`tag-push:${name}`)
          return 'ok'
        },
        context: async () => ({
          branch: 'main',
          defaultBranch: 'main',
          lastTag: 'v1.0.0',
          prefix: 'v',
          commits: [
            {
              hash: 'a'.repeat(40),
              shortHash: 'aaaaaaa',
              subject: 'feat: form',
              body: '',
            },
          ],
          truncated: false,
          suggestion: {
            version: 'v1.1.0',
            bump: 'minor',
            reason: 'Ci sono nuove funzioni: sale il minor.',
            conventional: true,
          },
          checks: [
            { id: 'clean', ok: true, text: 'Albero di lavoro pulito.' },
            { id: 'branch', ok: false, text: 'Sei su «feature/x».' },
          ],
        }),
        aiPreview: async (_id: string, ex: string[]) => {
          calls.push(`release-ai-preview:${ex.join(',')}`)
          return {
            commits: 1,
            withDiff: 0,
            included: [
              {
                path: 'src/form.tsx',
                additions: 2,
                deletions: 0,
                truncated: false,
              },
            ],
            excluded: [],
            secrets: [],
            tokens: 300,
          }
        },
        notes: async (_id: string, i: { version: string }) => {
          calls.push(`release-notes:${i.version}`)
          return {
            title: 'Nuovo form',
            summary: 'Il form è nuovo.',
            sections: [
              {
                key: 'feature',
                label: 'Nuove funzioni',
                items: [{ text: 'Nuovo form', commits: ['a'.repeat(40)], pr: null }],
              },
            ],
            breaking: [],
            warnings: [],
            message: `${i.version} — Nuovo form`,
          }
        },
        aiVersion: async () => {
          calls.push('release-ai-version')
          return {
            version: 'v1.2.0',
            reason: 'Nuova funzione senza rotture.',
            message: 'v1.2.0 — form',
          }
        },
        changelogInfo: async () => ({
          exists: true,
          duplicate: false,
          entry: '',
        }),
        step: async (
          _id: string,
          i: {
            step: string
            version: string
            changelogEntry: string
            updatePackageJson: boolean
          },
        ) => {
          calls.push(
            `release-step:${i.step}:${i.version}:${i.changelogEntry ? 'cl' : 'nocl'}:${i.updatePackageJson}`,
          )
          return { step: i.step, message: `fatto ${i.step}`, commit: null }
        },
      },
      rebase: {
        ontoPreview: async (_id: string, base: string) => {
          calls.push(`rebase-onto-preview:${base}`)
          return {
            branch: 'feature/x',
            base,
            commits: [
              {
                hash: 'a'.repeat(40),
                shortHash: 'aaaaaaa',
                subject: 'feat: form',
              },
              {
                hash: 'b'.repeat(40),
                shortHash: 'bbbbbbb',
                subject: 'fix typo',
              },
            ],
            behind: 3,
            upToDate: false,
            publishedCount: 1,
            protectedBranch: false,
            dirty: false,
            hasMerges: false,
          }
        },
        onto: async (_id: string, i: { base: string; allowPublished: boolean }) => {
          calls.push(`rebase-onto:${i.base}:${i.allowPublished}`)
          return {
            done: true,
            conflicts: [],
            message: 'Rebase completato.',
            backupRef: 'refs/devhub/backup/x',
          }
        },
        list: async (_id: string, range: Record<string, unknown>) => {
          calls.push(`rebase-list:${range.kind}:${range.count ?? range.base ?? ''}`)
          return {
            branch: 'feature/x',
            onto: 'f'.repeat(40),
            commits: ['a', 'b', 'c'].map((ch, i) => ({
              hash: ch.repeat(40),
              shortHash: ch.repeat(7),
              subject: ['feat: form', 'wip', 'fix typo'][i],
              body: '',
              published: false,
            })),
            publishedCount: 0,
            protectedBranch: false,
            dirty: false,
          }
        },
        aiPreview: async (_id: string, _range: unknown, ex: string[]) => {
          calls.push(`rebase-ai-preview:${ex.join(',')}`)
          return {
            included: [
              {
                path: 'src/form.tsx',
                additions: 3,
                deletions: 0,
                truncated: false,
              },
            ],
            excluded: [],
            secrets: [],
            tokens: 500,
            commits: 3,
          }
        },
        propose: async () => {
          calls.push('rebase-propose')
          return {
            items: [
              { hash: 'a'.repeat(40), action: 'pick', message: '' },
              { hash: 'b'.repeat(40), action: 'drop', message: '' },
              { hash: 'c'.repeat(40), action: 'fixup', message: '' },
            ],
            summary: 'Unisco il fix e tolgo il wip',
            warnings: [],
          }
        },
        start: async (_id: string, input: { plan: { action: string }[]; allowPublished: boolean }) => {
          calls.push(`rebase-start:${input.plan.map((p) => p.action).join(',')}:${input.allowPublished}`)
          return {
            done: true,
            conflicts: [],
            message: 'Rebase completato.',
            backupRef: 'refs/devhub/backup/feature-x-1',
          }
        },
        state: async () =>
          options.rebaseState ?? {
            inProgress: false,
            step: 0,
            total: 0,
            conflicts: [],
            backups: [],
          },
        continue: async () => {
          calls.push('rebase-continue')
          return {
            done: true,
            conflicts: [],
            message: 'Rebase completato.',
            backupRef: null,
          }
        },
        skip: async () => {
          calls.push('rebase-skip')
          return { done: true, conflicts: [], message: 'ok', backupRef: null }
        },
        abort: async () => {
          calls.push('rebase-abort')
          return {
            done: true,
            conflicts: [],
            message: 'Annullato',
            backupRef: null,
          }
        },
        openFile: async (_id: string, f: string) => void calls.push(`rebase-open:${f}`),
      },
      review: {
        preview: async (_id: string, scope: Record<string, unknown>, o: Record<string, unknown>) => {
          calls.push(`review-preview:${scope.kind}:${scope.base ?? scope.hash ?? ''}:${o.includeFiles}`)
          return {
            included: [
              {
                path: 'src/a.tsx',
                additions: 4,
                deletions: 1,
                truncated: false,
              },
            ],
            excluded: [],
            secrets: [],
            tokens: 900,
            scopeLabel: 'modifiche in stage',
            groups: 1,
            notReviewed: [],
            withFiles: o.includeFiles === true,
          }
        },
        run: async (_id: string, scope: Record<string, unknown>, o: Record<string, unknown>) => {
          calls.push(`review-run:${scope.kind}:${(o.excludePaths as string[]).join(',')}`)
          return {
            summary: 'Cambia il form.',
            verdict: 'Due rilievi',
            groups: 1,
            notReviewed: [],
            patches: { 'src/a.tsx': '@@ -1 +1 @@\n-<input>\n+<input id="x">' },
            findings: [
              {
                category: 'accessibility',
                severity: 'high',
                file: 'src/a.tsx',
                line: 3,
                title: 'Campo senza etichetta',
                explanation: 'Manca la label.',
                suggestion: '<label htmlFor="x">Nome</label>',
              },
              {
                category: 'duplication',
                severity: 'low',
                file: 'src/a.tsx',
                line: 9,
                title: 'Blocco ripetuto',
                explanation: 'Due blocchi uguali.',
                suggestion: 'Estrai un componente.',
              },
            ],
          }
        },
      },
      commitAi: {
        preview: async (_id: string, ex: string[]) => {
          calls.push(`ai-preview:${ex.join(',')}`)
          return {
            included: [
              {
                path: 'src/b.ts',
                additions: 2,
                deletions: 0,
                truncated: false,
              },
            ],
            excluded: [{ path: 'pnpm-lock.yaml', reason: 'lockfile' }],
            secrets: [],
            tokens: 1234,
            promptTokens: 1400,
            outputTokens: 3000,
            engine: 'api',
            contextTokens: null,
            rulesFrom: [],
            ...options.aiPreview,
          }
        },
        suggest: async (_id: string, ex: string[]) => {
          calls.push(`ai-suggest:${ex.join(',')}`)
          return {
            message: 'feat(git): aggiunge la cosa',
            notes: 'Mancano i test',
            split: [],
            warnings: [],
            sent: { files: 1, tokens: 1234 },
            ...options.aiSuggest,
          }
        },
      },
      hooks: {
        save: async (_id: string, hooks: { preCommit: { command: string }[] }) => {
          calls.push(`hooks-save:${hooks.preCommit.map((h) => h.command).join('|')}`)
          return repos[0]
        },
        trust: async () => {
          calls.push('hooks-trust')
          return repos[0]
        },
        test: async () => ({ stage: 'preCommit', ok: true, results: [] }),
      },
      log: async (id: string, q: Record<string, unknown>) => {
        calls.push(`log:${id}:${q.search ?? ''}:${q.ref ?? ''}`)
        calls.push(`topo:${q.topo}`)
        return { commits: [commit(1), commit(2)], hasMore: false }
      },
      show: async (_id: string, hash: string) => ({
        ...commit(Number(hash.replace(/a/g, '')) || 1),
        hash,
        body: 'Corpo del commit',
        files: [{ path: 'src/a.ts', status: 'M', additions: 3, deletions: 1 }],
        patch: 'diff --git a/src/a.ts b/src/a.ts\n@@ -1 +1 @@\n-vecchio\n+nuovo',
        truncated: false,
      }),
    }
    d.onGitOutput = options.onGitOutput ?? (() => () => undefined)
    ;(window as unknown as { desktop: unknown }).desktop = d
    window.matchMedia ??= (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    })) as never
    await act(async () => {
      render(<App />)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^git/i }))
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30))
    })
  }

  it('senza repo invita ad aggiungerne una', async () => {
    await openGit({ repos: [] })
    expect(screen.getByText(/Nessuna repo: aggiungine una/)).toBeTruthy()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Aggiungi repository/ }))
    })
    expect(calls).toContain('add')
  })

  it('mostra stato e file della repo attiva', async () => {
    await openGit()
    expect(screen.getByText('main')).toBeTruthy()
    expect(screen.getByText(/origin\/main: ↑2 ↓0/)).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'In stage' })).getByText('src/b.ts')).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Modificati' })).getByText('src/a.ts')).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Non tracciati' })).getByText('nuovo.txt')).toBeTruthy()
    expect(calls).toContain('status:r1')
  })

  it('mostra la cronologia, cerca e apre il dettaglio di un commit', async () => {
    await openGit()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Cronologia' }))
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30))
    })
    const list = screen.getByRole('list', { name: 'Commit' })
    expect(within(list).getByText('feat: commit 1')).toBeTruthy()
    expect(within(list).getByText('HEAD → main')).toBeTruthy()
    await act(async () => {
      fireEvent.click(within(list).getByText('feat: commit 2'))
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30))
    })
    const detail = screen.getByRole('article', { name: /Commit/ })
    expect(within(detail).getByText('Corpo del commit')).toBeTruthy()
    expect(within(detail).getByText('src/a.ts')).toBeTruthy()
    expect(within(detail).getByText('+nuovo')).toBeTruthy()
    // il dettaglio occupa lo spazio: si torna alla lista per cercare
    await click(screen.getByRole('button', { name: 'Torna alla cronologia' }))
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Cerca nei messaggi'), {
        target: { value: 'fix' },
      })
      await new Promise((r) => setTimeout(r, 400))
    })
    // di default tutti i rami (come git log --all); con la ricerca niente ordine topologico
    expect(calls).toContain('log:r1:fix:all')
    expect(calls).toContain('topo:false')
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Ramo'), {
        target: { value: '' },
      })
      await new Promise((r) => setTimeout(r, 400))
    })
    expect(calls).toContain('log:r1:fix:')
  })

  it('cronologia: disegna il grafo e permette di agire sul commit', async () => {
    await openGit()
    const d = (window as unknown as { desktop: Record<string, Record<string, unknown>> }).desktop
    d.git.commitOps = {
      cherryPick: async (_id: string, h: string) => {
        calls.push(`cherry:${h.slice(0, 3)}`)
        return { message: 'Applicato.', conflicts: false }
      },
      revert: async (_id: string, h: string) => {
        calls.push(`revert:${h.slice(0, 3)}`)
        return { message: 'Annullato.', conflicts: false }
      },
    }
    await click(screen.getByRole('button', { name: 'Cronologia' }))
    await tick()
    expect(calls).toContain('topo:true')
    const list = screen.getByRole('list', { name: 'Commit' })
    expect(list.querySelectorAll('svg')).toHaveLength(2)
    expect(list.querySelectorAll('circle')).toHaveLength(2)
    await click(within(list).getByText('feat: commit 2'))
    await tick()
    const actions = screen.getByRole('group', { name: 'Azioni sul commit' })
    await click(within(actions).getByRole('button', { name: /Cherry-pick/ }))
    expect(calls.some((c) => c.startsWith('cherry:'))).toBe(false)
    await click(
      within(screen.getByRole('dialog', { name: 'Cherry-pick' })).getByRole('button', { name: 'Applica' }),
    )
    await tick()
    expect(calls).toContain('cherry:aaa')
    await click(within(actions).getByRole('button', { name: /Annulla \(revert\)/ }))
    await click(
      within(screen.getByRole('dialog', { name: 'Annulla il commit' })).getByRole('button', {
        name: 'Annulla il commit',
      }),
    )
    await tick()
    expect(calls).toContain('revert:aaa')
    await click(within(actions).getByRole('button', { name: /Crea ramo qui/ }))
    const dlg = screen.getByRole('dialog', {
      name: 'Crea un ramo da questo commit',
    })
    await act(
      async () =>
        void fireEvent.change(within(dlg).getByLabelText('Nome del ramo'), {
          target: { value: 'fix/da-qui' },
        }),
    )
    await click(within(dlg).getByRole('button', { name: 'Crea ramo' }))
    await tick()
    expect(calls.some((c) => c.startsWith('branch-create:fix/da-qui:aaa'))).toBe(true)
    await click(within(actions).getByRole('button', { name: /Crea tag qui/ }))
    const tdlg = screen.getByRole('dialog', {
      name: 'Crea un tag su questo commit',
    })
    await act(
      async () =>
        void fireEvent.change(within(tdlg).getByLabelText(/Nome del tag/), {
          target: { value: 'v9.0.0' },
        }),
    )
    await click(within(tdlg).getByRole('button', { name: 'Crea tag' }))
    await tick()
    expect(calls.some((c) => c.startsWith('tag-create:v9.0.0'))).toBe(true)
  })

  it('scheda Claude: modello per un file nuovo, salvataggio e pianificazione a domande', async () => {
    await openGit()
    const d = (window as unknown as { desktop: { git: Record<string, unknown> } }).desktop
    const saved: Record<string, unknown>[] = []
    d.git.claude = {
      list: async () => [
        {
          kind: 'claude-md',
          name: '',
          path: 'CLAUDE.md',
          exists: false,
          size: 0,
        },
        { kind: 'plan', name: '', path: 'PLAN.md', exists: false, size: 0 },
      ],
      read: async (_id: string, kind: string) => ({
        kind,
        name: '',
        path: kind === 'plan' ? 'PLAN.md' : 'CLAUDE.md',
        exists: kind === 'claude-md' && saved.length > 0,
        content: kind === 'plan' ? '# Piano\n' : saved.length > 0 ? '# Generato\n' : '# Progetto\n',
        template: !(kind === 'claude-md' && saved.length > 0),
      }),
      save: async (_id: string, i: Record<string, unknown>) => {
        saved.push(i)
        return { path: 'CLAUDE.md', warning: '' }
      },
      preview: async () => ({
        files: [{ path: 'README.md', chars: 10 }],
        excluded: [],
        tree: 3,
        tokens: 20,
      }),
      generate: async () => ({
        content: '# Generato\n',
        notes: '',
        problem: null,
      }),
      plan: async (_id: string, i: { round: number }) =>
        i.round === 1
          ? { kind: 'questions', questions: ['Quale database?'] }
          : { kind: 'document', content: '# Piano finito\n', notes: '' },
    }
    await pickWorkFolder('C:\\repo\\dev-hub\\src')
    await openTab('Claude')
    await openTab('Impostazioni repo')
    await screen.findByText(/dalla cartella di lavoro/)
    await tick()
    await click(await screen.findByRole('button', { name: /CLAUDE\.md/ }))
    await tick()
    const editor = screen.getByLabelText('Contenuto del file') as HTMLTextAreaElement
    expect(editor.value).toBe('# Progetto\n')
    await click(screen.getByRole('button', { name: 'Genera' }))
    await tick()
    await click(screen.getByRole('button', { name: 'Usa nell’editor' }))
    expect((screen.getByLabelText('Contenuto del file') as HTMLTextAreaElement).value).toBe('# Generato\n')
    await click(screen.getByRole('button', { name: 'Crea il file' }))
    await tick()
    expect(saved).toEqual([{ kind: 'claude-md', name: '', content: '# Generato\n' }])
    // la pianificazione sta nella sezione Planning, non qui
    expect(screen.queryByRole('button', { name: /PLAN\.md/ })).toBeNull()
  })

  it('scheda Claude: il modulo delle impostazioni genera il settings.json', async () => {
    await openGit()
    const d = (window as unknown as { desktop: { git: Record<string, unknown> } }).desktop
    const saved: Record<string, unknown>[] = []
    d.git.claude = {
      list: async () => [
        {
          kind: 'settings',
          name: '',
          path: '.claude/settings.json',
          exists: false,
          size: 0,
        },
      ],
      read: async () => ({
        kind: 'settings',
        name: '',
        path: '.claude/settings.json',
        exists: false,
        content: '{\n  "permissions": { "allow": [], "deny": [] }\n}\n',
        template: true,
      }),
      save: async (_id: string, i: Record<string, unknown>) => {
        saved.push(i)
        return { path: '.claude/settings.json', warning: '' }
      },
      preview: async () => ({ files: [], excluded: [], tree: 0, tokens: 0 }),
      hookScripts: async () => [
        {
          name: 'formatFile.mjs',
          place: 'user',
          command: 'node "C:/u/.claude/hooks/formatFile.mjs"',
        },
      ],
      permissionsAi: async () => ({
        allow: ['Bash(pnpm test *)'],
        ask: [],
        deny: ['Bash(npx cdk deploy *)'],
        notes: 'Proposta',
        rejected: [],
      }),
    }
    await pickWorkFolder('C:\\repo\\dev-hub\\src')
    await openTab('Claude')
    await openTab('Impostazioni repo')
    await screen.findByText(/dalla cartella di lavoro/)
    await tick()
    await click(await screen.findByRole('button', { name: /settings\.json/ }))
    await tick()
    await click(screen.getByRole('button', { name: 'Proponi' }))
    await tick()
    await click(screen.getByRole('button', { name: 'Applica al modulo' }))
    await tick()
    const row = (name: string) => within(screen.getByRole('group', { name: `Lista per ${name}` }))
    await click(row('npm: test').getByRole('button', { name: /Consenti/ }))
    await click(row('Leggere .env').getByRole('button', { name: /Vieta/ }))
    await click(screen.getByRole('button', { name: /Aggiungi hook/ }))
    await act(
      async () =>
        void fireEvent.change(screen.getByLabelText('Usa uno script'), {
          target: { value: 'node "C:/u/.claude/hooks/formatFile.mjs"' },
        }),
    )
    await click(screen.getByRole('button', { name: 'Crea il file' }))
    await tick()
    const body = JSON.parse(String(saved[0]?.content))
    expect(body.permissions.allow).toEqual(['Bash(npm run test *)', 'Bash(pnpm test *)'])
    expect(body.permissions.deny).toEqual(['Bash(npx cdk deploy *)', 'Read(./.env)'])
    expect(body.hooks.PostToolUse[0]).toEqual({
      matcher: 'Edit|Write|MultiEdit',
      hooks: [
        {
          type: 'command',
          command: 'node "C:/u/.claude/hooks/formatFile.mjs"',
        },
      ],
    })
    await click(screen.getByRole('button', { name: 'JSON' }))
    expect((screen.getByLabelText('Contenuto del file') as HTMLTextAreaElement).value).toContain(
      'Bash(npm run test *)',
    )
  }, 30_000)

  it('scheda Vulnerabilità: controlla, filtra, corregge con conferma e prepara la guida di migrazione', async () => {
    await openGit()
    const d = (window as unknown as { desktop: { git: Record<string, unknown> } }).desktop
    const vuln = (name: string, severity: string, fix: string) => ({
      name,
      severity,
      title: `Problema in ${name}`,
      url: '',
      range: '<2.0.0',
      installed: '1.0.0',
      direct: true,
      fix,
      fixVersion: '2.0.0',
      advisories: 1,
    })
    const counts = (c: Record<string, number>) => ({
      critical: 0,
      high: 0,
      moderate: 0,
      low: 0,
      info: 0,
      ...c,
    })
    const before = {
      pm: 'npm',
      berry: false,
      counts: counts({ critical: 1, high: 1 }),
      total: 2,
      vulns: [vuln('alfa', 'critical', 'safe'), vuln('beta', 'high', 'major')],
      ranAt: '',
    }
    const after = {
      ...before,
      counts: counts({ high: 1 }),
      total: 1,
      vulns: [vuln('beta', 'high', 'major')],
    }
    const migrated: Record<string, unknown>[] = []
    d.git.audit = {
      run: async () => ({
        report: before,
        lockfile: 'package-lock.json',
        fixAvailable: true,
      }),
      fix: async () => ({ before, after, ok: true, note: '' }),
      migrate: async (_id: string, i: Record<string, unknown>) => {
        migrated.push(i)
        return { guide: '# Guida per beta', usages: 2 }
      },
    }
    await openTab('Vulnerabilità')
    await click(screen.getByRole('button', { name: /Controlla le dipendenze/ }))
    await tick()
    const list = screen.getByRole('list', { name: 'Vulnerabilità' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    await click(screen.getByRole('button', { name: /Alta \(1\)/ }))
    expect(within(list).getAllByRole('listitem')).toHaveLength(1)
    await click(screen.getByRole('button', { name: /Tutte/ }))
    await click(screen.getByRole('button', { name: /Correggi automaticamente/ }))
    await click(
      within(screen.getByRole('dialog', { name: 'Correzione automatica' })).getByRole('button', {
        name: 'Correggi',
      }),
    )
    await tick()
    expect(within(screen.getByRole('list', { name: 'Vulnerabilità' })).getAllByRole('listitem')).toHaveLength(
      1,
    )
    await click(screen.getByRole('button', { name: /Guida alla migrazione/ }))
    await tick()
    expect(migrated[0]).toMatchObject({
      name: 'beta',
      from: '1.0.0',
      to: '2.0.0',
      direct: true,
    })
    expect(screen.getByText('Guida per beta')).toBeTruthy()
  })

  it('revisione AI: mostra cosa parte, poi il report filtrabile e lo salva come documento', async () => {
    await openGit()
    const d = (window as unknown as { desktop: Record<string, unknown> }).desktop
    const saved: Record<string, unknown>[] = []
    d.documents = {
      list: async () => [],
      save: async (doc: Record<string, unknown>) => {
        saved.push(doc)
        return doc
      },
    }
    await click(screen.getByRole('button', { name: 'Revisione AI' }))
    await click(screen.getByRole('button', { name: /Prepara la revisione/ }))
    await tick()
    expect(calls).toContain('review-preview:staged::false')
    const sent = screen.getByRole('region', {
      name: 'Cosa viene inviato all’AI',
    })
    expect(within(sent).getByText('src/a.tsx')).toBeTruthy()
    expect(calls.some((c) => c.startsWith('review-run'))).toBe(false)
    await click(within(sent).getByRole('button', { name: /Invia all’AI e rivedi/ }))
    await tick()
    expect(calls).toContain('review-run:staged:')
    expect(screen.getByText(/non un verdetto/)).toBeTruthy()
    const list = screen.getByRole('list', { name: 'Segnalazioni' })
    expect(within(list).getAllByRole('article')).toHaveLength(2)
    await act(
      async () =>
        void fireEvent.change(screen.getByLabelText('Categoria'), {
          target: { value: 'duplication' },
        }),
    )
    expect(within(screen.getByRole('list', { name: 'Segnalazioni' })).getAllByRole('article')).toHaveLength(1)
    expect(screen.getByText('Blocco ripetuto')).toBeTruthy()
    await act(
      async () =>
        void fireEvent.change(screen.getByLabelText('Categoria'), {
          target: { value: '' },
        }),
    )
    await click(screen.getByRole('button', { name: 'src/a.tsx:3' }))
    expect(screen.getByText('+<input id="x">')).toBeTruthy()
    await click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: /Chiudi/,
      }),
    )
    await click(screen.getByRole('button', { name: /Salva come documento/ }))
    await tick()
    expect(saved).toHaveLength(1)
    expect(saved[0]?.tags).toEqual(['revisione-ai'])
    expect(String(saved[0]?.content)).toContain('Campo senza etichetta')
  })

  it('release: una sola lista tag e release, stato verificato, tag creato con la versione suggerita dall’AI', async () => {
    await openGit()
    await click(screen.getByRole('button', { name: 'Release' }))
    await tick()
    expect(calls).toContain('tags:true')
    const list = screen.getByRole('list', { name: 'Tag e release' })
    const first = within(list).getByText('v1.0.0').closest('li') as HTMLElement
    expect(within(first).getByText('tag su origin')).toBeTruthy()
    expect(within(first).getByText('release GitHub')).toBeTruthy()
    expect(within(first).queryByRole('button', { name: 'Pubblica v1.0.0' })).toBeNull()
    const draft = within(list).getByText('bozza').closest('li') as HTMLElement
    expect(within(draft).getByText('solo locale')).toBeTruthy()
    expect(within(draft).getByRole('button', { name: 'Crea release per bozza' })).toBeTruthy()
    await click(screen.getByRole('button', { name: /Nuovo tag/ }))
    const dlg = screen.getByRole('dialog')
    await click(within(dlg).getByRole('button', { name: /Suggerisci con AI/ }))
    await tick()
    expect(calls).toContain('release-ai-version')
    expect((within(dlg).getByLabelText('Nome del tag') as HTMLInputElement).value).toBe('v1.2.0')
    await act(
      async () =>
        void fireEvent.change(within(dlg).getByLabelText('Nome del tag'), {
          target: { value: 'a b' },
        }),
    )
    expect(within(dlg).getByText(/caratteri non ammessi/)).toBeTruthy()
    await act(
      async () =>
        void fireEvent.change(within(dlg).getByLabelText('Nome del tag'), {
          target: { value: 'v1.2.0' },
        }),
    )
    await click(within(dlg).getByRole('button', { name: 'Crea tag' }))
    await tick()
    expect(calls).toContain('tag-create:v1.2.0:HEAD:v1.2.0 — form')
    expect(calls).toContain('tag-push:v1.2.0')
    await click(screen.getByRole('button', { name: 'Elimina v1.0.0 dal remoto' }))
    expect(screen.getByText(/chi l'ha già scaricato/)).toBeTruthy()
    await click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Elimina',
      }),
    )
    await tick()
    expect(calls).toContain('tag-delete:v1.0.0:true')
    await click(screen.getByRole('button', { name: 'Pubblica bozza' }))
    expect(calls).toContain('tag-push:bozza')
  })

  it('release: una release con un nuovo tag crea tag, lo pubblica e poi la release', async () => {
    await openGit()
    await click(screen.getByRole('button', { name: 'Release' }))
    await tick()
    await click(screen.getByRole('button', { name: /Nuova release GitHub/ }))
    const dlg = screen.getByRole('dialog')
    await click(within(dlg).getByRole('button', { name: 'Crea un nuovo tag' }))
    await click(within(dlg).getByRole('button', { name: 'Suggerisci dai commit' }))
    await tick()
    expect((within(dlg).getByLabelText('Nome del nuovo tag') as HTMLInputElement).value).toBe('v1.1.0')
    await click(within(dlg).getByRole('button', { name: 'Crea tag e release' }))
    await tick()
    expect(calls).toContain('tag-create:v1.1.0:HEAD:v1.1.0')
    expect(calls).toContain('tag-push:v1.1.0')
    expect(calls).toContain('gh-release-create:v1.1.0:v1.1.0')
  })

  it('release: versione suggerita, note con l’AI dopo il riepilogo e passi con conferma', async () => {
    await openGit()
    await click(screen.getByRole('button', { name: 'Release' }))
    await click(screen.getByRole('button', { name: 'Rilascio guidato' }))
    await click(screen.getByRole('button', { name: 'Prepara la release' }))
    await tick()
    expect((screen.getByLabelText('Versione') as HTMLInputElement).value).toBe('v1.1.0')
    expect(screen.getByText(/Sei su «feature\/x»/)).toBeTruthy()
    await click(screen.getByRole('button', { name: /Scrivi le note con l’AI/ }))
    await tick()
    expect(calls).toContain('release-ai-preview:')
    expect(calls.some((c) => c.startsWith('release-notes'))).toBe(false)
    await click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Invia e scrivi le note',
      }),
    )
    await tick()
    expect(calls).toContain('release-notes:v1.1.0')
    expect(screen.getByDisplayValue(/v1\.1\.0 — Nuovo form/)).toBeTruthy()
    expect(
      within(screen.getByRole('region', { name: 'Anteprima di CHANGELOG.md' })).getByText(
        /\+ ## \[1\.1\.0\]/,
      ),
    ).toBeTruthy()
    // senza il commit del changelog il tag non parte
    expect(
      (
        screen.getByRole('button', {
          name: /2\. Tag annotato/,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true)
    await click(screen.getByRole('button', { name: /1\. Commit di CHANGELOG/ }))
    await click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Esegui',
      }),
    )
    await tick()
    expect(calls).toContain('release-step:changelog:v1.1.0:cl:false')
    await click(screen.getByRole('button', { name: /2\. Tag annotato/ }))
    await click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Esegui',
      }),
    )
    await tick()
    expect(calls).toContain('release-step:tag:v1.1.0:cl:false')
    await click(screen.getByRole('button', { name: /3\. Pubblica/ }))
    await click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Esegui',
      }),
    )
    await tick()
    expect(calls).toContain('release-step:push:v1.1.0:cl:false')
    expect(screen.getAllByText('fatto')).toHaveLength(3)
  })

  it('README: si apre in un popup in sola lettura e rende il Markdown', async () => {
    await openGit()
    await pickMenu('Altro', /README/)
    await tick()
    expect(calls).toContain('readme:r1')
    const dlg = screen.getByRole('dialog')
    expect(within(dlg).getByRole('heading', { name: 'Dev Hub' })).toBeTruthy()
    expect(within(dlg).getByText('personale')).toBeTruthy()
    expect(within(dlg).getByText('[logo]')).toBeTruthy()
    await click(within(dlg).getAllByRole('button', { name: /Chiudi/ })[0] as HTMLElement)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('README: se la repo non ne ha uno lo dice', async () => {
    await openGit({ readme: null })
    await pickMenu('Altro', /README/)
    await tick()
    expect(screen.getByText(/non ha un README/)).toBeTruthy()
  })

  it('rebase: carica i commit, si fa proporre un piano dall’AI e lo esegue dopo conferma', async () => {
    await openGit()
    await click(screen.getByRole('button', { name: 'Rebase' }))
    await click(screen.getByRole('button', { name: 'Riordina i commit' }))
    await click(screen.getByRole('button', { name: 'Carica commit' }))
    await tick()
    expect(calls).toContain('rebase-list:count:5')
    expect(screen.getByText('wip')).toBeTruthy()
    // senza modifiche il piano non parte
    expect(
      (
        screen.getByRole('button', {
          name: 'Riscrivi la storia',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true)
    await click(screen.getByRole('button', { name: /Proponi con l’AI/ }))
    await tick()
    expect(calls).toContain('rebase-ai-preview:')
    expect(calls).not.toContain('rebase-propose')
    const dlg = screen.getByRole('dialog')
    expect(within(dlg).getByText('src/form.tsx')).toBeTruthy()
    await click(within(dlg).getByRole('button', { name: 'Invia e proponi' }))
    await tick()
    expect(calls).toContain('rebase-propose')
    expect(screen.getByText('Unisco il fix e tolgo il wip')).toBeTruthy()
    await click(screen.getByRole('button', { name: 'Riscrivi la storia' }))
    await click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Riscrivi',
      }),
    )
    await tick()
    expect(calls).toContain('rebase-start:pick,drop,fixup:false')
    expect(screen.getByText(/git reset --hard refs\/devhub\/backup\/feature-x-1/)).toBeTruthy()
  })

  it('rebase: cambiare l’azione a mano e riordinare aggiorna il piano', async () => {
    await openGit()
    await click(screen.getByRole('button', { name: 'Rebase' }))
    await click(screen.getByRole('button', { name: 'Riordina i commit' }))
    await click(screen.getByRole('button', { name: 'Carica commit' }))
    await tick()
    await act(
      async () =>
        void fireEvent.change(screen.getByLabelText('Azione per bbbbbbb'), {
          target: { value: 'drop' },
        }),
    )
    await click(screen.getByRole('button', { name: 'Sposta su ccccccc' }))
    await click(screen.getByRole('button', { name: 'Riscrivi la storia' }))
    await click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Riscrivi',
      }),
    )
    await tick()
    expect(calls).toContain('rebase-start:pick,pick,drop:false')
  })

  it('rebase su un ramo: anteprima dei commit, conferma, e push forzato proposto a fine lavoro', async () => {
    await openGit()
    await click(screen.getByRole('button', { name: 'Rebase' }))
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Ramo su cui fare il rebase'), {
        target: { value: 'main' },
      })
    })
    await tick()
    expect(calls).toContain('rebase-onto-preview:main')
    const pre = screen.getByRole('region', { name: 'Anteprima del rebase' })
    expect(within(pre).getByText(/commit verranno riapplicati/)).toBeTruthy()
    expect(within(pre).getByText('fix typo')).toBeTruthy()
    expect(within(pre).getByText(/1 commit sono già pubblicati/)).toBeTruthy()
    await click(within(pre).getByRole('button', { name: 'Rebase su main' }))
    await click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Avvia il rebase',
      }),
    )
    await tick()
    expect(calls).toContain('rebase-onto:main:true')
    expect(screen.getByText(/git reset --hard refs\/devhub\/backup\/x/)).toBeTruthy()
    expect(screen.getByRole('button', { name: /Push forzato/ })).toBeTruthy()
  })

  it('rebase: con un rebase in corso mostra i conflitti e permette di continuare, saltare o annullare', async () => {
    await openGit({
      rebaseState: {
        inProgress: true,
        step: 2,
        total: 3,
        conflicts: ['src/form.tsx'],
        backups: [],
      },
    })
    await click(screen.getByRole('button', { name: 'Rebase' }))
    await tick()
    expect(screen.getByText(/passo 2 di 3/)).toBeTruthy()
    await click(screen.getByRole('button', { name: 'Apri' }))
    expect(calls).toContain('rebase-open:src/form.tsx')
    await click(screen.getByRole('button', { name: 'Continua' }))
    await tick()
    expect(calls).toContain('rebase-continue')
    await click(screen.getByRole('button', { name: 'Annulla rebase' }))
    await click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Annulla rebase',
      }),
    )
    await tick()
    expect(calls).toContain('rebase-abort')
  })

  it('GitHub: senza token spiega come collegarlo', async () => {
    await openGit({ ghToken: false })
    await click(screen.getByRole('button', { name: 'Pull request' }))
    await tick()
    expect(screen.getByText(/Collega GitHub per usare questa scheda/)).toBeTruthy()
  })

  it('GitHub: se il remote non è GitHub.com lo dice', async () => {
    await openGit({ ghRemote: false })
    await click(screen.getByRole('button', { name: 'Issue' }))
    await tick()
    expect(screen.getByText(/non è un indirizzo di GitHub.com/)).toBeTruthy()
  })

  it('pull request: elenco, bozza con l’AI modificabile e creazione', async () => {
    await openGit()
    await click(screen.getByRole('button', { name: 'Pull request' }))
    await tick()
    const list = screen.getByRole('list', { name: 'Pull request' })
    expect(within(list).getByText('Sistema il form')).toBeTruthy()
    await click(within(list).getByRole('button', { name: 'Apri #4 su GitHub' }))
    expect(calls).toContain('gh-open:https://github.com/o/r/pull/4')
    await click(screen.getByRole('button', { name: /Nuova pull request/ }))
    await click(screen.getByRole('button', { name: /Prepara con l’AI/ }))
    await tick()
    expect(calls).toContain('pr-preview:main')
    expect(calls.some((c) => c.startsWith('pr-draft'))).toBe(false)
    await click(screen.getByRole('button', { name: /Invia all’AI e scrivi/ }))
    await tick()
    expect(calls).toContain('pr-draft:main:')
    expect(screen.getByText('Mancano i test')).toBeTruthy()
    const title = screen.getByLabelText('Titolo') as HTMLInputElement
    expect(title.value).toBe('feat(ui): aggiunge il form')
    await act(
      async () =>
        void fireEvent.change(title, {
          target: { value: 'feat(ui): form nuovo' },
        }),
    )
    await click(screen.getByLabelText('bug'))
    await click(screen.getByLabelText('Crea come bozza'))
    await click(screen.getByRole('button', { name: /Crea pull request/ }))
    await tick()
    expect(calls).toContain('pr-create:main:feat(ui): form nuovo:true:bug')
    const done = screen.getByRole('region', { name: 'Pull request creata' })
    await click(within(done).getByRole('button', { name: /Apri su GitHub/ }))
    expect(calls).toContain('gh-open:https://github.com/o/r/pull/9')
  })

  it('pull request: review nell’app con commento sulla riga, risposta e invio', async () => {
    await openGit()
    await click(screen.getByRole('button', { name: 'Pull request' }))
    await tick()
    await click(screen.getByRole('button', { name: 'Rivedi #4' }))
    await tick()
    expect(calls).toContain('pr-review:4')
    expect(screen.getByText('Perché maiuscolo?')).toBeTruthy()
    await click(screen.getByRole('button', { name: 'Commenta la riga 2' }))
    await act(
      async () =>
        void fireEvent.change(screen.getByLabelText('Nuovo commento'), {
          target: { value: 'Meglio minuscolo' },
        }),
    )
    await click(screen.getByRole('button', { name: 'Aggiungi alla review' }))
    expect(screen.getByText('in sospeso')).toBeTruthy()
    await click(screen.getByRole('button', { name: 'Rispondi alla conversazione' }))
    await act(
      async () =>
        void fireEvent.change(screen.getByLabelText('Risposta'), {
          target: { value: 'Giusto' },
        }),
    )
    await click(screen.getByRole('button', { name: 'Rispondi' }))
    await tick()
    expect(calls).toContain('pr-reply:4:5:Giusto')
    await click(screen.getByLabelText('Richiedi modifiche'))
    await click(screen.getByRole('button', { name: 'Invia la review' }))
    await tick()
    expect(calls).toContain(`pr-submit:REQUEST_CHANGES::1:40`)
  })

  it('issue: filtri, dettaglio, commento, chiusura e creazione da testo libero con l’AI', async () => {
    await openGit()
    await click(screen.getByRole('button', { name: 'Issue' }))
    await tick()
    expect(calls).toContain('issues:open::')
    await act(
      async () =>
        void fireEvent.change(screen.getByLabelText('Etichetta'), {
          target: { value: 'bug' },
        }),
    )
    await tick()
    expect(calls).toContain('issues:open:bug:')
    await click(within(screen.getByRole('list', { name: 'Issue' })).getByText('Il pulsante non risponde'))
    await tick()
    const detail = screen.getByRole('article', { name: 'Issue #3' })
    expect(within(detail).getByText('Confermo')).toBeTruthy()
    await act(
      async () =>
        void fireEvent.change(within(detail).getByLabelText('Nuovo commento'), {
          target: { value: 'Ci lavoro io' },
        }),
    )
    await click(within(detail).getByRole('button', { name: 'Commenta' }))
    await tick()
    expect(calls).toContain('issue-comment:3:Ci lavoro io')
    await click(
      within(screen.getByRole('article', { name: 'Issue #3' })).getByRole('button', {
        name: 'Chiudi come non pianificata',
      }),
    )
    await tick()
    expect(calls).toContain('issue-state:3:not_planned')

    await click(screen.getByRole('button', { name: /Nuova issue/ }))
    const form = screen.getByRole('region', { name: 'Nuova issue' })
    await act(
      async () =>
        void fireEvent.change(within(form).getByLabelText(/Descrivi con parole tue/), {
          target: { value: 'Il pulsante Salva non fa nulla' },
        }),
    )
    await click(within(form).getByRole('button', { name: /Bozza con l’AI/ }))
    await tick()
    expect(calls).toContain('issue-draft:Il pulsante Salva non fa nulla')
    expect((within(form).getByLabelText('Titolo') as HTMLInputElement).value).toBe(
      'Il pulsante Salva non risponde',
    )
    expect((within(form).getByLabelText('bug') as HTMLInputElement).checked).toBe(true)
    await click(within(form).getByRole('button', { name: 'Crea issue' }))
    await tick()
    expect(calls).toContain('issue-create:Il pulsante Salva non risponde:bug::null')
  })

  it('se la cartella non esiste più propone di ricollegarla', async () => {
    await openGit({
      status: async () => {
        throw new Error('La cartella «C:/x» non esiste più: usa «Ricollega» per indicare la nuova posizione.')
      },
    })
    expect(screen.getByRole('alert').textContent).toMatch(/non esiste più/)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Ricollega/ }))
    })
    expect(calls).toContain('relink:r1')
  })

  it('blocca l’AI per una repo', async () => {
    await openGit()
    await pickMenu('Altro', /Blocca AI/)
    expect(calls).toContain('update:r1:true')
  })

  const tick = () => act(async () => void (await new Promise((r) => setTimeout(r, 30))))
  const click = (el: HTMLElement) => act(async () => void fireEvent.click(el))

  it('mette in stage, toglie dallo stage e mostra il diff del file', async () => {
    await openGit()
    await click(screen.getByRole('button', { name: 'Metti in stage: src/a.ts' }))
    expect(calls).toContain('stage:src/a.ts')
    await click(screen.getByRole('button', { name: 'Togli dallo stage: src/b.ts' }))
    expect(calls).toContain('unstage:src/b.ts')
    await click(within(screen.getByRole('region', { name: 'Modificati' })).getByText('src/a.ts'))
    await tick()
    expect(calls).toContain('diff:worktree:src/a.ts')
    expect(screen.getByText('+dopo')).toBeTruthy()
    await click(screen.getByRole('button', { name: 'Torna alle modifiche' }))
    await click(
      within(screen.getByRole('region', { name: 'Non tracciati' })).getByText('Metti tutto in stage'),
    )
    expect(calls).toContain('stage:nuovo.txt')
  })

  it('clona da un indirizzo nella cartella predefinita', async () => {
    await openGit()
    const d = (window as unknown as { desktop: Record<string, Record<string, unknown>> }).desktop
    ;(d.git.repos as Record<string, unknown>).clone = async (r: Record<string, unknown>) => {
      calls.push(`clone:${r.url}:${r.parentDir}:${r.name}`)
      return repo('r9', String(r.name))
    }
    await click(screen.getByRole('button', { name: /Nuova repo/ }))
    await click(screen.getByRole('button', { name: /Clona una repo esistente/ }))
    const dialog = screen.getByRole('dialog', { name: 'Clona una repo' })
    const go = within(dialog).getByRole('button', {
      name: 'Clona',
    }) as HTMLButtonElement
    expect(go.disabled).toBe(true)
    await act(
      async () =>
        void fireEvent.change(within(dialog).getByPlaceholderText(/github\.com/), {
          target: { value: 'https://github.com/u/progetto.git' },
        }),
    )
    expect((within(dialog).getByLabelText('Nome della cartella') as HTMLInputElement).value).toBe('progetto')
    expect(go.disabled).toBe(true)
    d.archive = { pickFolder: async () => 'C:/progetti' }
    await click(within(dialog).getByRole('button', { name: /Scegli/ }))
    expect(go.disabled).toBe(false)
    await click(go)
    await tick()
    expect(calls).toContain('clone:https://github.com/u/progetto.git:C:/progetti:progetto')
    expect(screen.queryByRole('dialog', { name: 'Clona una repo' })).toBeNull()
  })

  it('clonando, la nuova repo sostituisce la cartella di lavoro solo dopo conferma', async () => {
    await openGit()
    await pickWorkFolder('C:/vecchia')
    const d = (window as unknown as { desktop: Record<string, Record<string, unknown>> }).desktop
    ;(d.git.repos as Record<string, unknown>).clone = async (r: Record<string, unknown>) =>
      repo('r10', String(r.name))
    await click(screen.getByRole('button', { name: /Nuova repo/ }))
    await click(screen.getByRole('button', { name: /Clona una repo esistente/ }))
    const dialog = screen.getByRole('dialog', { name: 'Clona una repo' })
    await act(
      async () =>
        void fireEvent.change(within(dialog).getByPlaceholderText(/github\.com/), {
          target: { value: 'https://github.com/u/progetto.git' },
        }),
    )
    d.archive = { pickFolder: async () => 'C:/progetti' }
    await click(within(dialog).getByRole('button', { name: /Scegli/ }))
    await click(within(dialog).getByRole('button', { name: 'Clona' }))
    // la domanda compare a clone finito, con la finestra già chiusa
    await click(await screen.findByRole('button', { name: 'Sostituisci' }))
    expect(screen.getByRole('button', { name: 'Cartella di lavoro' }).getAttribute('title')).toContain(
      'C:/repo/progetto',
    )
  })

  it('nuova repo: propone l’autore globale, valida e crea con git init', async () => {
    await openGit()
    const d = (window as unknown as { desktop: Record<string, Record<string, unknown>> }).desktop
    ;(d.git.repos as Record<string, unknown>).init = async (r: Record<string, unknown>) => {
      calls.push(`init:${r.parentDir}:${r.name}:${r.branch}:${r.userName}:${r.userEmail}:${r.remoteUrl}`)
      calls.push(`init-scaffold:${JSON.stringify(r.scaffold)}:${r.runId ? 'run' : 'norun'}`)
      return { repo: repo('r8', String(r.name)), warnings: [] }
    }
    await click(screen.getByRole('button', { name: /Nuova repo/ }))
    await click(screen.getByRole('button', { name: /Crea una repo nuova sul computer/ }))
    await tick()
    const dialog = screen.getByRole('dialog', {
      name: 'Nuova repo sul computer',
    })
    const go = within(dialog).getByRole('button', {
      name: 'Crea repo',
    }) as HTMLButtonElement
    expect(go.disabled).toBe(true)
    expect((within(dialog).getByLabelText('Nome autore') as HTMLInputElement).value).toBe('Maurizio')
    expect((within(dialog).getByLabelText('Email autore') as HTMLInputElement).value).toBe('m@example.it')
    expect((within(dialog).getByLabelText('Ramo iniziale') as HTMLInputElement).value).toBe('main')
    d.archive = { pickFolder: async () => 'C:/progetti' }
    await click(within(dialog).getByRole('button', { name: /Scegli/ }))
    await act(
      async () =>
        void fireEvent.change(within(dialog).getByLabelText('Nome della cartella'), {
          target: { value: 'a/b' },
        }),
    )
    expect(within(dialog).getByText(/caratteri non validi/)).toBeTruthy()
    expect(go.disabled).toBe(true)
    await act(
      async () =>
        void fireEvent.change(within(dialog).getByLabelText('Nome della cartella'), {
          target: { value: 'nuovo' },
        }),
    )
    await act(
      async () =>
        void fireEvent.change(within(dialog).getByPlaceholderText(/github\.com/), {
          target: { value: 'ext::boom' },
        }),
    )
    expect(go.disabled).toBe(true)
    await act(
      async () =>
        void fireEvent.change(within(dialog).getByPlaceholderText(/github\.com/), {
          target: { value: 'https://github.com/u/nuovo.git' },
        }),
    )
    expect(go.disabled).toBe(false)
    expect(within(dialog).queryByLabelText('Modello')).toBeNull()
    await click(within(dialog).getByLabelText(/Crea un progetto TypeScript/))
    await act(
      async () =>
        void fireEvent.change(within(dialog).getByLabelText('Modello'), {
          target: { value: 'vanilla' },
        }),
    )
    await act(
      async () =>
        void fireEvent.change(within(dialog).getByLabelText('Lint e formattazione'), {
          target: { value: 'eslint' },
        }),
    )
    await act(
      async () =>
        void fireEvent.change(within(dialog).getByLabelText('Gestore di pacchetti'), {
          target: { value: 'yarn' },
        }),
    )
    await click(within(dialog).getByLabelText('secretlint'))
    await click(go)
    await tick()
    expect(calls).toContain(
      'init-scaffold:{"template":"vanilla","linter":"eslint","pm":"yarn","tailwind":true,"vitest":true,"commitlint":true,"secretlint":false,"husky":true}:run',
    )
    expect(calls).toContain(
      'init:C:/progetti:nuovo:main:Maurizio:m@example.it:https://github.com/u/nuovo.git',
    )
    expect(screen.queryByRole('dialog', { name: 'Nuova repo' })).toBeNull()
  })

  it('suggerisce il messaggio con l’AI, mostrando prima cosa viene inviato', async () => {
    await openGit()
    await click(screen.getByRole('button', { name: /Suggerisci con AI/ }))
    await tick()
    const dialog = screen.getByRole('dialog', {
      name: 'Cosa viene inviato all’AI',
    })
    expect(within(dialog).getByText('pnpm-lock.yaml')).toBeTruthy()
    expect(within(dialog).getByText('lockfile')).toBeTruthy()
    expect(calls.some((c) => c.startsWith('ai-suggest'))).toBe(false)
    await click(within(dialog).getByRole('button', { name: 'Invia e suggerisci' }))
    await tick()
    expect(calls).toContain('ai-suggest:')
    expect((screen.getByLabelText('Messaggio del commit') as HTMLTextAreaElement).value).toBe(
      'feat(git): aggiunge la cosa',
    )
    expect(screen.getByText('Mancano i test')).toBeTruthy()
    // ogni richiesta mostra di nuovo il riepilogo: nulla parte senza conferma
    calls.length = 0
    await click(screen.getByRole('button', { name: /Suggerisci con AI/ }))
    await tick()
    const again = screen.getByRole('dialog', { name: 'Cosa viene inviato all’AI' })
    expect(calls.some((c) => c.startsWith('ai-suggest'))).toBe(false)
    await click(within(again).getByRole('button', { name: 'Invia e suggerisci' }))
    await tick()
    expect(calls).toContain('ai-suggest:')
  })

  it('con segreti sospetti esclude i file prima di inviare', async () => {
    await openGit({
      aiPreview: {
        secrets: [{ path: 'src/b.ts', kind: 'token GitHub', line: 4 }],
      },
    })
    await click(screen.getByRole('button', { name: /Suggerisci con AI/ }))
    await tick()
    const dialog = screen.getByRole('dialog', {
      name: 'Cosa viene inviato all’AI',
    })
    expect(within(dialog).getByText(/token GitHub/)).toBeTruthy()
    await click(
      within(dialog).getByRole('button', {
        name: 'Escludi questi file e invia',
      }),
    )
    await tick()
    expect(calls).toContain('ai-suggest:src/b.ts')
  })

  it('un segreto segnalato come falso positivo, dopo conferma, rientra nell’invio', async () => {
    await openGit({
      aiPreview: {
        secrets: [
          {
            path: 'src/b.ts',
            kind: 'chiave privata',
            line: 4,
            mark: '0000abcd',
          },
        ],
      },
    })
    const allowed: string[] = []
    window.desktop.git.repos.allowSecrets = async (_id, marks) => {
      allowed.push(...marks)
      const preview = window.desktop.git.commitAi.preview
      window.desktop.git.commitAi.preview = async (...args) => ({
        ...(await preview(...args)),
        secrets: [],
      })
      return {} as never
    }
    await click(screen.getByRole('button', { name: /Suggerisci con AI/ }))
    await tick()
    await click(
      screen.getByRole('button', {
        name: 'Falso positivo: src/b.ts riga 4, chiave privata',
      }),
    )
    expect(allowed).toEqual([])
    await click(screen.getByRole('button', { name: 'È un falso positivo' }))
    await tick()
    expect(allowed).toEqual(['0000abcd'])
    await click(screen.getByRole('button', { name: 'Invia e suggerisci' }))
    await tick()
    expect(calls).toContain('ai-suggest:')
  })

  it('apre terminale e VS Code nella repo attiva e il pulsante GitHub dipende dal remote', async () => {
    await openGit()
    await tick()
    await pickMenu('Apri in…', /^Terminale$/)
    await pickMenu('Apri in…', /VS Code/)
    expect(calls).toContain('terminal:r1')
    expect(calls).toContain('vscode:r1')
    expect((await githubEntry()).disabled).toBe(false)
  })

  it('«Apri in Claude» passa alla sezione Claude e lo avvia nella cartella della repo', async () => {
    await openGit()
    await tick()
    const d = (window as unknown as { desktop: Record<string, unknown> }).desktop
    const started: { shell: string; cwd: string }[] = []
    d.claudeCode = {
      state: async () => ({ installed: true, version: '2.1.0' }),
    }
    d.terminal = {
      start: async (input: { shell: string; cwd: string }) => void started.push(input),
      write: async () => undefined,
      resize: async () => undefined,
      stop: async () => undefined,
      onData: () => () => undefined,
      onExit: () => () => undefined,
    }
    await pickMenu('Apri in…', /Claude Code/)
    await tick()
    // la sezione si apre sulla repo, ma Claude Code parte solo con «Avvia»
    expect(started).toHaveLength(0)
    await click(
      screen.getByRole('button', {
        name: 'Nuova istanza',
      }),
    )
    // una sessione rimasta aperta da un test precedente chiede conferma prima di riavviare
    const confirm = screen.queryByRole('button', { name: 'Riavviare' })
    if (confirm) await click(confirm)
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    // la cartella di lavoro è quella della repo: Claude Code parte lì
    expect(started).toMatchObject([{ shell: 'claude' }])
    expect(started[0]?.cwd).toBeTruthy()
  })

  it('scheda Pacchetti: mostra gestore e dipendenze, aggiunge col tipo scelto e salva package.json', async () => {
    await openGit()
    await tick()
    const git = (window as unknown as { desktop: { git: Record<string, unknown> } }).desktop.git
    const runs: unknown[] = []
    const saved: string[] = []
    git.packages = {
      info: async () => ({
        pm: 'pnpm',
        berry: false,
        lockfile: 'pnpm-lock.yaml',
        declared: '',
        hasNodeModules: true,
        packages: [
          {
            name: 'react',
            type: 'dependencies',
            range: '^19',
            installed: '19.0.0',
          },
        ],
        content: '{ "name": "x" }',
        scripts: [{ name: 'dev', command: 'vite' }],
      }),
      script: async (_id: string, name: string, args: string) =>
        void runs.push(`script:${name}${args ? ` ${args}` : ''}`),
      save: async (_id: string, content: string) => void saved.push(content),
      run: async (_id: string, _runId: string, action: unknown) => {
        runs.push(action)
        return { ok: true, stopped: false, note: '' }
      },
      stop: async () => undefined,
    }
    await click(screen.getByRole('button', { name: 'Pacchetti' }))
    await tick()
    expect(screen.getByText('pnpm-lock.yaml')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'react' }).getAttribute('href')).toBe(
      'https://www.npmjs.com/package/react',
    )
    expect(screen.getByRole('link', { name: /Apri npmjs\.com/ }).getAttribute('target')).toBe('_blank')
    await act(async () => {
      fireEvent.change(screen.getByRole('textbox', { name: 'Pacchetti da aggiungere' }), {
        target: { value: 'zod' },
      })
      fireEvent.change(screen.getByRole('combobox', { name: 'Tipo di dipendenza' }), {
        target: { value: 'devDependencies' },
      })
    })
    await click(screen.getByRole('button', { name: /^Aggiungi$/ }))
    await tick()
    expect(runs).toEqual([{ kind: 'add', specs: ['zod'], type: 'devDependencies' }])
    await click(screen.getByRole('button', { name: 'Script (1)' }))
    const d = (window as unknown as { desktop: Record<string, unknown> }).desktop
    d.terminal = {
      write: async () => undefined,
      resize: async () => undefined,
      stop: async () => undefined,
      onData: () => () => undefined,
      onExit: () => () => undefined,
    }
    await click(screen.getByRole('button', { name: 'Esegui dev' }))
    expect(screen.getByRole('dialog')).toBeTruthy()
    await click(screen.getByRole('button', { name: 'Esegui' }))
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    expect(runs).toContain('script:dev')
    expect(screen.getByText('pnpm run dev')).toBeTruthy()
    await click(screen.getByRole('button', { name: 'package.json' }))
    await act(async () => {
      fireEvent.change(screen.getByRole('textbox', { name: 'package.json' }), {
        target: { value: '{ "name": "y" }' },
      })
    })
    await click(screen.getByRole('button', { name: 'Salva' }))
    await tick()
    expect(saved).toEqual(['{ "name": "y" }'])
  })

  it('modifiche: il commit sta sopra le liste e un tasto mette in stage modificati e non tracciati', async () => {
    await openGit()
    await tick()
    const git = (window as unknown as { desktop: { git: Record<string, unknown> } }).desktop.git
    const staged: unknown[] = []
    git.stage = async (_id: string, paths: string[] | null) => void staged.push(paths)
    const all = screen.getByRole('button', {
      name: /Inserisci tutto in stage \(\d+\)/,
    })
    const list = screen.getByRole('region', { name: 'Non tracciati' })
    const commit = screen.getByRole('region', { name: 'Commit' })
    expect(commit.compareDocumentPosition(all) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(all.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await click(all)
    expect(staged).toHaveLength(1)
  })

  it('un ramo mai pubblicato mostra nel tasto Push quanti commit sono da inviare', async () => {
    await openGit({
      status: async () => ({
        branch: 'fix/hooks',
        head: 'abc1234',
        upstream: null,
        ahead: 0,
        behind: 0,
        unpublished: 8,
        files: [],
        operation: null,
        truncated: false,
      }),
    })
    await tick()
    expect(screen.getByRole('button', { name: /^Sincronizza.*↑8/ })).toBeTruthy()
    expect(screen.getByText(/Ramo non ancora pubblicato: 8 commit da inviare/)).toBeTruthy()
  })

  it('Environment: mostra le variabili nascoste, le modifica e salva', async () => {
    await openGit()
    const saved: string[] = []
    let disk = 'API_KEY=segreto\n'
    ;(window.desktop.git as unknown as Record<string, unknown>).env = {
      list: async () => [{ name: '.env', exists: true, ignored: false, tracked: false }],
      read: async () => disk,
      save: async (_id: string, name: string, content: string) => {
        saved.push(`${name}:${content}`)
        disk = content
      },
      ignore: async () => void saved.push('ignore'),
    }
    await openTab('Environment')
    const value = screen.getByLabelText('Valore di API_KEY') as HTMLInputElement
    expect(value.type).toBe('password')
    fireEvent.click(screen.getByRole('button', { name: 'Mostra o nascondi API_KEY' }))
    expect(value.type).toBe('text')
    fireEvent.change(value, { target: { value: 'nuovo' } })
    fireEvent.change(screen.getByLabelText('Nome della nuova variabile'), {
      target: { value: 'PORT' },
    })
    fireEvent.change(screen.getByLabelText('Valore della nuova variabile'), {
      target: { value: '3000' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi' }))
    fireEvent.click(screen.getByRole('button', { name: 'Salva' }))
    await tick()
    expect(saved).toContain('.env:API_KEY=nuovo\nPORT=3000\n')
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi a .gitignore' }))
    await tick()
    expect(saved).toContain('ignore')
  })

  it('.gitignore: elenca le regole e ignora un file non tracciato', async () => {
    await openGit()
    const saved: string[] = []
    ;(window.desktop.git as unknown as Record<string, unknown>).ignore = {
      info: async () => ({
        exists: true,
        content: 'dist/\n',
        untracked: ['note.txt'],
        trackedIgnored: [],
      }),
      save: async (_id: string, content: string) => void saved.push(content),
      untrack: async () => undefined,
      check: async () => ({
        ignored: true,
        source: '.gitignore',
        line: 1,
        pattern: 'dist/',
      }),
    }
    await openTab('.gitignore')
    expect(screen.getByText('dist/')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Ignora note.txt' }))
    await tick()
    expect(saved).toEqual(['dist/\n/note.txt\n'])
  })

  it('senza remote GitHub il pulsante «Apri GitHub» è disattivato', async () => {
    await openGit({ ghRemote: false })
    await tick()
    expect((await githubEntry()).disabled).toBe(true)
  })

  it('il conteggio delle modifiche è una pillola accessibile accanto alla scheda', async () => {
    await openGit()
    await tick()
    const section = screen.getByRole('button', {
      name: /^Modifiche, \d+ file modific/,
    })
    expect(section.textContent).toMatch(/Modifiche\d+$/)
  })

  it('con la repo bloccata il suggerimento AI è disattivato', async () => {
    await openGit({ repos: [repo('r1', 'dev-hub', { aiBlocked: true })] })
    expect(
      (
        screen.getByRole('button', {
          name: /Suggerisci con AI/,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true)
  })

  it('prepara i commit di una divisione proposta dall’AI', async () => {
    await openGit({
      aiSuggest: {
        split: [
          {
            files: ['src/b.ts'],
            message: 'feat(ui): b',
            reason: 'interfaccia',
          },
          { files: ['src/a.ts'], message: 'fix(api): a', reason: 'correzione' },
        ],
      },
    })
    await click(screen.getByRole('button', { name: /Suggerisci con AI/ }))
    await tick()
    const dialog = screen.getByRole('dialog', { name: 'Cosa viene inviato all’AI' })
    await click(within(dialog).getByRole('button', { name: 'Invia e suggerisci' }))
    await tick()
    await click(screen.getByRole('button', { name: 'Prepara il commit 2' }))
    await tick()
    expect(calls).toContain('unstage:*')
    expect(calls).toContain('stage:src/a.ts')
    expect((screen.getByLabelText('Messaggio del commit') as HTMLTextAreaElement).value).toBe('fix(api): a')
  })

  it('fetch, pull e push dalla barra di sincronizzazione', async () => {
    await openGit()
    await pickSync(/^Fetch/)
    expect(calls).toContain('fetch')
    await pickSync(/^Pull/)
    expect(calls).toContain('pull:false')
    await pickSync(/^Push/)
    expect(calls).toContain('push:false')
    await pickSync(/^Rebase/)
    expect(calls).toContain('update:r1:false')
  })

  it('pull con modifiche non committate propone di accantonare', async () => {
    let first = true
    await openGit({
      pull: async (input) => {
        if (first && !input.autostash) {
          first = false
          return {
            ok: false,
            reason: 'dirty',
            message: 'Ci sono modifiche non committate.',
            hooks: [],
          }
        }
        return { ok: true, message: 'Pull completato.', hooks: [] }
      },
    })
    await pickSync(/^Pull/)
    await tick()
    await click(
      within(screen.getByRole('dialog', { name: 'Modifiche non committate' })).getByRole('button', {
        name: 'Accantona e aggiorna',
      }),
    )
    await tick()
    expect(calls).toContain('pull:true')
  })

  it('durante un push con hook pre-push di Git dice che un comando è in esecuzione', async () => {
    const listeners = new Set<(e: Record<string, string>) => void>()
    const emit = (runId: string, hookId: string, text: string) => {
      for (const l of listeners) l({ repoId: 'r1', runId, hookId, stream: 'stderr', text })
    }
    let finish: () => void = () => undefined
    await openGit({
      onGitOutput: (l) => {
        listeners.add(l)
        return () => void listeners.delete(l)
      },
      push: (input) =>
        new Promise((resolve) => {
          emit(String(input.runId), 'native-pre-push', '')
          emit(String(input.runId), 'sync', 'eseguo i test\n')
          finish = () => resolve({ ok: true, message: 'Push completato.', hooks: [] })
        }),
    })
    await pickSync(/^Push/)
    const panel = await screen.findByRole('region', {
      name: 'Avanzamento del push',
    })
    expect(within(panel).getByRole('status').textContent).toContain('hook pre-push')
    expect(within(panel).getByRole('log').textContent).toContain('eseguo i test')
    await act(async () => finish())
    expect(screen.queryByRole('region', { name: 'Avanzamento del push' })).toBeNull()
  })

  it('un push rifiutato offre il push forzato solo dopo conferma', async () => {
    await openGit({
      push: async (input) =>
        input.forceWithLease
          ? { ok: true, message: 'Push completato.', hooks: [] }
          : {
              ok: false,
              reason: 'git',
              message: 'Il remoto ha commit che non hai: fai prima un pull.',
              hooks: [],
            },
    })
    await pickSync(/^Push/)
    await tick()
    expect(screen.getByRole('alert').textContent).toMatch(/fai prima un pull/)
    await click(screen.getByRole('button', { name: /push forzato/i }))
    expect(calls).not.toContain('push:true')
    await click(
      within(screen.getByRole('dialog', { name: 'Push forzato' })).getByRole('button', {
        name: 'Forza il push',
      }),
    )
    await tick()
    expect(calls).toContain('push:true')
  })

  const openTab = async (name: string) => {
    // l'ultima corrispondenza è la scheda: «Claude» è anche una voce del menu laterale
    await click(screen.getAllByRole('button', { name }).at(-1) as HTMLElement)
    await tick()
  }

  it('Actions: crea un workflow da un modello, lo controlla e lo salva', async () => {
    await openGit()
    const disk = new Map<string, string>()
    ;(window.desktop.git as unknown as Record<string, unknown>).workflows = {
      list: async () => [...disk.keys()],
      read: async (_id: string, name: string) => disk.get(name) ?? null,
      save: async (_id: string, name: string, content: string) => void disk.set(name, content),
      generate: async (_id: string, i: { file: string }) => ({
        content: `# ${i.file}\non: push\n`,
        notes: 'Crea il segreto X',
        issues: [],
      }),
    }
    ;(window.desktop.git as unknown as Record<string, unknown>).packages = {
      info: async () => ({ pm: 'pnpm' }),
    }
    // la scheda apre prima le esecuzioni: servono i dati vuoti di Actions
    ;(window.desktop.git.github as unknown as Record<string, unknown>).actions = {
      workflows: async () => [],
      runs: async () => ({ items: [] }),
    }
    await openTab('Actions')
    await click(screen.getByRole('button', { name: 'Workflow' }))
    expect(screen.getByText(/Nessun workflow in/)).toBeTruthy()
    await click(screen.getByRole('button', { name: 'Nuovo workflow' }))
    const editor = screen.getByLabelText('Contenuto di pullrequest.yml') as HTMLTextAreaElement
    expect(editor.value).toContain('pull_request:')
    expect(screen.getByText('Nessun problema trovato.')).toBeTruthy()
    await act(async () => void fireEvent.change(editor, { target: { value: 'name: x\n' } }))
    expect(screen.getByRole('list', { name: 'Problemi del workflow' }).textContent).toMatch(/Manca «on»/)
    await act(
      async () =>
        void fireEvent.change(editor, {
          target: { value: 'on: push\njobs:\n  a:\n    uses: o/r/w.yml@v1\n' },
        }),
    )
    await click(screen.getByRole('button', { name: 'Salva' }))
    await tick()
    expect([...disk.keys()]).toEqual(['pullrequest.yml'])
    await act(
      async () =>
        void fireEvent.change(screen.getByLabelText('Richiesta per l’AI'), {
          target: { value: 'deploy' },
        }),
    )
    await click(screen.getByRole('button', { name: 'Crea con l’AI' }))
    await tick()
    expect((screen.getByLabelText('Contenuto di ai.yml') as HTMLTextAreaElement).value).toContain('# ai.yml')
    expect(screen.getByText('Crea il segreto X')).toBeTruthy()
    // resta nell’editor finché non si salva
    expect([...disk.keys()]).toEqual(['pullrequest.yml'])
  })

  it('Actions: esecuzioni, job, log e rilancio dei falliti con conferma', async () => {
    await openGit()
    const done: string[] = []
    const d = window.desktop.git as unknown as {
      github: Record<string, unknown>
    } & Record<string, unknown>
    d.workflows = {
      list: async () => [],
      read: async () => null,
      save: async () => undefined,
    }
    d.packages = { info: async () => ({ pm: 'npm' }) }
    d.github.actions = {
      workflows: async () => [
        {
          id: 7,
          name: 'CI',
          path: '.github/workflows/ci.yml',
          state: 'active',
        },
      ],
      runs: async () => ({
        hasMore: false,
        items: [
          {
            id: 5,
            workflowId: 7,
            name: 'CI',
            title: 'Sistema i test',
            branch: 'main',
            sha: 'abcdef1234',
            event: 'push',
            status: 'completed',
            conclusion: 'failure',
            number: 12,
            attempt: 1,
            actor: 'maurizio',
            startedAt: '2026-12-04T10:00:00Z',
            updatedAt: '2026-12-04T10:01:00Z',
            url: 'https://github.com/o/r/actions/runs/5',
          },
        ],
      }),
      jobs: async () => [
        {
          id: 9,
          name: 'verify',
          status: 'completed',
          conclusion: 'failure',
          startedAt: '2026-12-04T10:00:00Z',
          completedAt: '2026-12-04T10:01:00Z',
          url: '',
          steps: [
            {
              number: 1,
              name: 'Test',
              status: 'completed',
              conclusion: 'failure',
              startedAt: '',
              completedAt: '',
            },
          ],
        },
      ],
      log: async () => ({
        truncated: false,
        lines: [{ text: 'tutto rotto', kind: 'error' }],
      }),
      control: async (_id: string, runId: number, action: string) => void done.push(`${action}:${runId}`),
      explainPreview: async () => ({
        payload: 'estratto',
        logLines: 3,
        omitted: 1,
        workflowIncluded: false,
      }),
      explain: async (_id: string, i: { jobId: number }) => {
        done.push(`explain:${i.jobId}`)
        return {
          summary: 'Un test non passa',
          cause: 'vedi riga',
          fix: 'correggi',
        }
      },
      diagnosis: async () => null,
      dispatch: async (_id: string, r: { workflowId: number; ref: string }) =>
        void done.push(`dispatch:${r.workflowId}:${r.ref}`),
    }
    await openTab('Actions')
    await click(screen.getByRole('button', { name: 'Esecuzioni' }))
    await tick()
    await click(within(screen.getByRole('list', { name: 'Esecuzioni' })).getByRole('button'))
    await tick()
    await click(screen.getByRole('button', { name: 'Log di verify' }))
    await tick()
    expect(screen.getByText('tutto rotto')).toBeTruthy()
    await click(screen.getByRole('button', { name: 'Spiega con l’AI il job verify' }))
    await tick()
    // niente parte finché non si conferma
    expect(done).toEqual([])
    expect(screen.getByText(/Righe omesse/)).toBeTruthy()
    await click(screen.getByRole('button', { name: 'Invia all’AI' }))
    await tick()
    expect(screen.getByText('Un test non passa')).toBeTruthy()
    expect(done.splice(0)).toEqual(['explain:9'])
    await click(screen.getByRole('button', { name: 'Rilancia i falliti' }))
    await click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Rilancia',
      }),
    )
    await tick()
    expect(done).toEqual(['rerun-failed:5'])
    await act(
      async () =>
        void fireEvent.change(screen.getByLabelText('Workflow'), {
          target: { value: '7' },
        }),
    )
    await tick()
    await click(screen.getByRole('button', { name: 'Avvia' }))
    await click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Avvia' }))
    await tick()
    expect(done[1]).toMatch(/^dispatch:7:/)
  })

  it('rami: crea con controllo del nome, rinomina e passa a un altro ramo accantonando', async () => {
    await openGit()
    await openTab('Rami')
    const list = screen.getByRole('list', { name: 'Rami' })
    expect(within(list).getByText('feature/x')).toBeTruthy()
    expect(within(list).queryByText('origin/main')).toBeNull()

    await click(screen.getByRole('button', { name: /Nuovo ramo/ }))
    const dlg = screen.getByRole('dialog', { name: 'Nuovo ramo' })
    const create = within(dlg).getByRole('button', {
      name: 'Crea',
    }) as HTMLButtonElement
    await act(
      async () =>
        void fireEvent.change(within(dlg).getByLabelText('Nome del ramo'), {
          target: { value: 'a b' },
        }),
    )
    expect(create.disabled).toBe(true)
    await act(
      async () =>
        void fireEvent.change(within(dlg).getByLabelText('Nome del ramo'), {
          target: { value: 'nuovo' },
        }),
    )
    expect(create.disabled).toBe(false)
    await click(create)
    await tick()
    expect(calls).toContain('branch-create:feat-nuovo::true')

    await click(screen.getByRole('button', { name: 'Rinomina feature/x' }))
    const ren = screen.getByRole('dialog', { name: 'Rinomina ramo' })
    await act(
      async () =>
        void fireEvent.change(within(ren).getByLabelText('Nuovo nome'), {
          target: { value: 'feature/y' },
        }),
    )
    await click(within(ren).getByRole('button', { name: 'Rinomina' }))
    await tick()
    expect(calls).toContain('branch-rename:feature/x:feature/y')

    // lo stato di prova ha modifiche in corso: compare la scelta
    await click(
      within(screen.getByRole('list', { name: 'Rami' })).getAllByRole('button', {
        name: 'Passa a',
      })[0] as HTMLElement,
    )
    const choice = screen.getByRole('dialog', {
      name: 'Modifiche non committate',
    })
    await click(
      within(choice).getByRole('button', {
        name: 'Accantona, cambia e riapplica',
      }),
    )
    await tick()
    expect(calls).toContain('branch-switch:feature/x:true:true')
  })

  it('rami: sul ramo main non c’è il pulsante Unisci (si usa una pull request)', async () => {
    await openGit()
    await openTab('Rami')
    expect(screen.queryByRole('button', { name: /^Unisci / })).toBeNull()
  })

  it('rami: copia il nome negli appunti e unisce un ramo in quello corrente', async () => {
    const written: string[] = []
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (t: string) => void written.push(t) },
    })
    await openGit({
      status: async () => ({ ...baseStatus, branch: 'feature/y' }),
    })
    await openTab('Rami')
    await click(screen.getByRole('button', { name: 'Copia il nome di feature/x' }))
    expect(written).toEqual(['feature/x'])

    await click(screen.getByRole('button', { name: 'Unisci feature/x in feature/y' }))
    await tick()
    const dlg = screen.getByRole('dialog', { name: 'Unisci ramo' })
    expect(within(dlg).getByText(/2 commit da integrare/)).toBeTruthy()
    expect(within(dlg).getByText(/fix: due/)).toBeTruthy()
    expect((within(dlg).getByLabelText(/Solo avanzamento/) as HTMLInputElement).checked).toBe(true)
    await click(within(dlg).getByLabelText(/Con commit di merge/))
    await click(within(dlg).getByRole('button', { name: 'Unisci' }))
    await tick()
    expect(calls).toContain('branch-merge:feature/x:no-ff')
    expect(screen.queryByRole('dialog', { name: 'Unisci ramo' })).toBeNull()
  })

  it('rami: eliminare uno non integrato chiede una seconda conferma', async () => {
    await openGit({
      removeBranch: async (_n, force) => {
        if (!force) throw new Error('Il ramo ha commit non ancora integrati: eliminandolo andrebbero persi.')
      },
    })
    await openTab('Rami')
    await click(screen.getByRole('button', { name: 'Elimina feature/x' }))
    await click(
      within(screen.getByRole('dialog', { name: 'Elimina ramo' })).getByRole('button', { name: 'Elimina' }),
    )
    await tick()
    await click(
      within(screen.getByRole('dialog', { name: 'Eliminare comunque?' })).getByRole('button', {
        name: 'Elimina comunque',
      }),
    )
    await tick()
    expect(calls).toContain('branch-remove:feature/x:false')
    expect(calls).toContain('branch-remove:feature/x:true')
    expect(screen.queryByRole('button', { name: 'Elimina main' })).toBeNull()
  })

  it('stash: accantona, ripristina, elimina con conferma', async () => {
    await openGit()
    await openTab('Stash')
    await act(
      async () =>
        void fireEvent.change(screen.getByLabelText(/Messaggio \(facoltativo\)/), {
          target: { value: 'prova' },
        }),
    )
    await click(screen.getByRole('button', { name: 'Accantona le modifiche' }))
    await tick()
    expect(calls).toContain('stash-push:prova:true')
    expect(within(screen.getByRole('list', { name: 'Stash' })).getByText('lavoro a metà')).toBeTruthy()
    await click(within(screen.getByRole('list', { name: 'Stash' })).getByText('lavoro a metà'))
    await tick()
    expect(screen.getByText('+b')).toBeTruthy()
    await click(screen.getByRole('button', { name: 'Torna agli stash' }))
    await click(
      within(screen.getByRole('list', { name: 'Stash' })).getByRole('button', {
        name: 'Ripristina e rimuovi',
      }),
    )
    await tick()
    expect(calls).toContain('stash-pop:0')
    await click(
      within(screen.getByRole('list', { name: 'Stash' })).getByRole('button', {
        name: /Elimina lo stash/,
      }),
    )
    expect(calls).not.toContain('stash-drop:0')
    await click(
      within(screen.getByRole('dialog', { name: 'Elimina stash' })).getByRole('button', { name: 'Elimina' }),
    )
    await tick()
    expect(calls).toContain('stash-drop:0')
  })

  it('scartare le modifiche chiede conferma', async () => {
    await openGit()
    await click(screen.getByRole('button', { name: 'Scarta le modifiche: src/a.ts' }))
    expect(calls.some((c) => c.startsWith('discard:'))).toBe(false)
    await click(
      within(screen.getByRole('dialog', { name: 'Scarta le modifiche' })).getByRole('button', {
        name: 'Scarta',
      }),
    )
    expect(calls).toContain('discard:src/a.ts')
  })

  it('committa con messaggio valido e blocca quello non conforme', async () => {
    await openGit()
    const box = screen.getByLabelText('Messaggio del commit')
    const button = () => screen.getByRole('button', { name: /^Committa/ }) as HTMLButtonElement
    expect(button().disabled).toBe(true)
    await act(async () => void fireEvent.change(box, { target: { value: 'messaggio libero' } }))
    expect(button().disabled).toBe(true)
    // La verifica del messaggio parte dopo una breve pausa nella digitazione (debounce).
    expect(await screen.findByText(/La prima riga deve essere/)).toBeTruthy()
    await act(
      async () =>
        void fireEvent.change(box, {
          target: { value: 'feat(git): aggiunge il commit' },
        }),
    )
    expect(button().disabled).toBe(false)
    await click(button())
    await tick()
    expect(calls).toContain('commit:feat(git): aggiunge il commit:false')
    expect((screen.getByLabelText('Messaggio del commit') as HTMLTextAreaElement).value).toBe('')
  })

  it('mostra l’output dell’hook che ha fermato il commit', async () => {
    await openGit({
      commit: async () => ({
        ok: false,
        reason: 'hook',
        message: 'Il comando «Lint» è fallito: commit annullato.',
        problems: [],
        stage: 'preCommit',
        hooks: [
          {
            id: 'h1',
            label: 'Lint',
            command: 'pnpm lint',
            blocking: true,
            status: 'failed',
            exitCode: 1,
            output: 'errore di stile in a.ts',
            durationMs: 1200,
          },
        ],
      }),
    })
    await act(
      async () =>
        void fireEvent.change(screen.getByLabelText('Messaggio del commit'), {
          target: { value: 'fix: x' },
        }),
    )
    await click(screen.getByRole('button', { name: /^Committa/ }))
    await tick()
    expect(screen.getByRole('alert').textContent).toMatch(/Lint/)
    expect(screen.getByText('errore di stile in a.ts')).toBeTruthy()
  })

  it('salva gli hook dalla finestra dedicata', async () => {
    await openGit()
    await pickMenu('Altro', /Hook/)
    const dialog = screen.getByRole('dialog', { name: /Hook di dev-hub/ })
    await click(
      within(dialog).getAllByRole('button', {
        name: /Aggiungi comando/,
      })[0] as HTMLElement,
    )
    await act(
      async () =>
        void fireEvent.change(within(dialog).getByLabelText(/^Comando 1 di pre-commit/), {
          target: { value: 'pnpm lint' },
        }),
    )
    await click(within(dialog).getByRole('button', { name: 'Salva' }))
    expect(calls).toContain('hooks-save:pnpm lint')
    // La finestra resta aperta, pronta per provare il comando.
    expect(screen.getByRole('dialog', { name: /Hook di dev-hub/ })).toBeTruthy()
    expect(within(dialog).getByText('Chiudi')).toBeTruthy()
  })

  it('hook: «Salva e prova» salva ed esegue senza chiudere la finestra', async () => {
    await openGit()
    const d = (
      window as unknown as {
        desktop: { git: { hooks: Record<string, unknown> } }
      }
    ).desktop
    d.git.hooks.test = async (_id: string, stage: string) => {
      calls.push(`hooks-test:${stage}`)
      return { stage, ok: true, results: [] }
    }
    await pickMenu('Altro', /Hook/)
    const dialog = screen.getByRole('dialog', { name: /Hook di dev-hub/ })
    await click(
      within(dialog).getAllByRole('button', {
        name: /Aggiungi comando/,
      })[0] as HTMLElement,
    )
    await act(
      async () =>
        void fireEvent.change(within(dialog).getByLabelText(/^Comando 1 di pre-commit/), {
          target: { value: 'pnpm test' },
        }),
    )
    await click(
      within(within(dialog).getByRole('region', { name: 'pre-commit' })).getByRole('button', {
        name: 'Salva e prova',
      }),
    )
    expect(calls.indexOf('hooks-save:pnpm test')).toBeGreaterThanOrEqual(0)
    expect(calls.indexOf('hooks-test:preCommit')).toBeGreaterThan(calls.indexOf('hooks-save:pnpm test'))
    expect(screen.getByRole('dialog', { name: /Hook di dev-hub/ })).toBeTruthy()
  })

  it('avvisa se git non è installato', async () => {
    await openGit({
      info: {
        available: false,
        version: '',
        supported: false,
        problem: 'Git non è installato.',
      },
    })
    expect(screen.getByText('Git non è installato.')).toBeTruthy()
  })
})

describe('sezione Allegati e task in nota adesiva', () => {
  async function start(extra: Record<string, unknown>, override: Record<string, unknown>) {
    snap = { ...snapshot, ...extra }
    getDefaultStore().set(viewAtom, 'dashboard') // la vista resta tra un test e l'altro
    const d = desktop() as unknown as Record<string, unknown>
    Object.assign(d, override)
    ;(window as unknown as { desktop: unknown }).desktop = d
    window.matchMedia ??= (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    })) as never
    Element.prototype.scrollIntoView ??= () => undefined
    await act(async () => {
      render(<App />)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
  }
  const click = (el: HTMLElement) =>
    act(async () => {
      fireEvent.click(el)
    })

  it('dopo una cattura dal «+» apre Allegati, con spazio occupato ed elimina dopo conferma', async () => {
    let files = [
      {
        ownerId: 'catture',
        id: 'f1',
        name: 'cattura.txt',
        mime: 'text/plain',
        size: 2048,
        addedAt: '2026-12-05T10:00:00.000Z',
      },
    ]
    const removed: string[] = []
    await start(
      {},
      {
        attachments: {
          listAll: async () => files,
          remove: async (owner: string, id: string) => {
            removed.push(`${owner}/${id}`)
            files = []
          },
        },
      },
    )
    await act(async () => {
      quickListener?.({ view: 'attachments', id: 'f1' } as never)
    })
    expect(screen.getByRole('list', { name: 'Elenco allegati' }).textContent).toContain('cattura.txt')
    expect(screen.getByText(/1 file · 2\.0 KB/)).toBeTruthy()
    await click(screen.getByRole('button', { name: 'Elimina cattura.txt' }))
    expect(removed).toEqual([])
    await click(screen.getByRole('button', { name: 'Elimina' }))
    expect(removed).toEqual(['catture/f1'])
    expect(screen.queryByRole('list', { name: 'Elenco allegati' })).toBeNull()
  })

  it('un task si copia in una nota adesiva con i suoi allegati', async () => {
    const att = {
      id: 'a1',
      name: 'x.txt',
      mime: 'text/plain',
      size: 1,
      addedAt: '',
    }
    const task = newTask({ title: 'Da copiare', attachments: [att] })
    const saved: {
      title: string
      taskId: string | null
      attachments: unknown[]
    }[] = []
    const calls: string[] = []
    await start(
      { tasks: [task] },
      {
        notes: {
          list: async () => [],
          save: async (n: (typeof saved)[number]) => {
            saved.push(n)
            return n
          },
        },
        attachments: {
          copy: async (from: string) => {
            calls.push(`copy:${from}`)
            return [{ ...att, id: 'a2' }]
          },
        },
        sticky: { open: async () => void calls.push('sticky') },
      },
    )
    await click(
      screen.getAllByRole('button', {
        name: /progetti|task/i,
      })[0] as HTMLElement,
    )
    await click(
      screen.getByRole('button', {
        name: 'Copia Da copiare in una nota adesiva',
      }),
    )
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(calls).toEqual([`copy:${task.id}`, 'sticky'])
    expect(saved.at(-1)).toMatchObject({
      title: 'Da copiare',
      taskId: task.id,
      attachments: [{ id: 'a2' }],
    })
  })
})
