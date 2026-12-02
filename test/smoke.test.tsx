// @vitest-environment jsdom

import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DataStorage } from '../src/main/services/storage'
import { App } from '../src/renderer/src/App'
import { DEFAULT_SETTINGS } from '../src/shared/planner/scheduler'
import { DEFAULT_REMINDERS } from '../src/shared/types'

const snapshot = {
  settings: {
    ai: { hasKey: true, model: 'm' },
    planner: DEFAULT_SETTINGS,
    reminders: DEFAULT_REMINDERS,
    retrospectiveAlertWeek: '',
  },
  projects: [],
  sprints: [],
  tasks: [],
  estimates: [],
  notes: [],
  weeks: {},
}

let snap: unknown = snapshot

function desktop() {
  const noop = () => () => undefined
  return new Proxy(
    {
      app: {
        getState: async () => ({ dataDir: 'C:/x', dataDirOk: true, suggestedDir: 'C:/y', version: '0' }),
      },
      data: {
        loadAll: async () => snap,
        writeCollection: async () => undefined,
        saveSettings: async () => snapshot.settings,
        saveWeek: async () => undefined,
        deleteWeek: async () => undefined,
      },
      notes: { list: async () => [] },
      onNotesChanged: noop,
      onDataDirChanged: noop,
      onConvertNote: noop,
    },
    { get: (t, k) => (k in t ? (t as never)[k] : new Proxy({}, { get: () => async () => undefined })) },
  )
}

afterEach(cleanup)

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

describe('smoke: l’app si avvia e mostra le viste', () => {
  it.each(['vuoto', 'dati vecchi'])('rende ogni vista senza errori (%s)', async (kind) => {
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
  })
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
      fireEvent.click(screen.getAllByRole('button', { name: /calendario/i })[0] as HTMLElement)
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
      fireEvent.change(dates[0] as HTMLInputElement, { target: { value: iso(future) } })
      fireEvent.change(dates[1] as HTMLInputElement, { target: { value: iso(end) } })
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
      fireEvent.click(screen.getAllByRole('button', { name: /calendario/i })[0] as HTMLElement)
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

  it('programma un meeting tra quattro settimane con ripetizione', async () => {
    const iso = await setup(/^meeting/i)
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Giorno meeting'), { target: { value: iso } })
      fireEvent.change(screen.getByLabelText('Titolo meeting'), { target: { value: 'Meeting futuro' } })
      fireEvent.change(screen.getByLabelText('Ripetizioni settimanali'), { target: { value: '1' } })
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^aggiungi/i }))
    })
    expect(screen.getAllByText('Meeting futuro').length).toBe(2)
  })

  it('programma un’emergenza tra quattro settimane', async () => {
    const iso = await setup(/^emergenze/i)
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Giorno emergenza'), { target: { value: iso } })
      fireEvent.change(screen.getByLabelText('Descrizione emergenza'), {
        target: { value: 'Emergenza futura' },
      })
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /registra/i }))
    })
    expect(screen.getAllByText('Emergenza futura').length).toBe(1)
  })
})

describe('priorità progetti', () => {
  it('mostra solo la scelta del progetto e delle ore, senza titolo e descrizione', async () => {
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
      fireEvent.click(screen.getAllByRole('button', { name: /calendario/i })[0] as HTMLElement)
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /priorità progetti/i }))
    })
    expect(screen.getByLabelText('Progetto P1')).toBeTruthy()
    expect(screen.getByLabelText('Ore settimanali P1')).toBeTruthy()
    expect(screen.queryByText(/nome progetto/i)).toBeNull()
    expect(screen.queryByText(/descrizione \/ note/i)).toBeNull()
  })
})

describe('priorità progetti: scelta dei progetti', () => {
  it('qualsiasi progetto attivo è scegliibile in P1', async () => {
    const { newProject } = await import('../src/shared/factories')
    snap = { ...snapshot, projects: [{ ...newProject({ name: 'Sito' }), status: 'active' }] }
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
      fireEvent.click(screen.getAllByRole('button', { name: /calendario/i })[0] as HTMLElement)
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /priorità progetti/i }))
    })
    const select = screen.getByLabelText('Progetto P1') as HTMLSelectElement
    const option = Array.from(select.options).find((item) => item.textContent?.includes('Sito'))
    expect(option).toBeTruthy()
    await act(async () => {
      fireEvent.change(select, { target: { value: option?.value } })
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /aggiungi p1/i }))
    })
    expect(screen.getAllByText('Sito').length).toBeGreaterThan(0)
    expect(screen.getByLabelText('Ore settimanali Sito')).toBeTruthy()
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
      fireEvent.click(screen.getAllByRole('button', { name: /progetti e task/i })[0] as HTMLElement)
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
      fireEvent.click(screen.getAllByRole('button', { name: /progetti e task/i })[0] as HTMLElement)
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
    snap = { ...snapshot, notes: [newNote({ title: 'Da fare', dueDate: iso })] }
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
      fireEvent.click(screen.getAllByRole('button', { name: /calendario/i })[0] as HTMLElement)
    })
    expect(screen.getByRole('button', { name: `1 note in scadenza il ${iso}` })).toBeTruthy()
  })
})
