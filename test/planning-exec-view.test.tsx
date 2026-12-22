// @vitest-environment jsdom
import { newSession } from '@shared/planning/machine'
import { summarize } from '@shared/planning/summary'
import type { PlanningProgress, PlanningSession, TaskOutcome, TaskStatus } from '@shared/planning/types'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createStore, Provider } from 'jotai'
import { afterEach, describe, expect, it } from 'vitest'
import { DialogHost } from '../src/renderer/src/components/ui'
import { PlanningView } from '../src/renderer/src/modules/planning/PlanningView'
import { workFolderAtom } from '../src/renderer/src/store/workFolder'

const calls: string[] = []
let saved: PlanningSession
let clock = 0
let progress: (p: PlanningProgress) => void = () => {}
let finish: (status: TaskStatus) => void = () => {}

const update = (change: Partial<PlanningSession>) => {
  saved = { ...saved, ...change, updatedAt: `t${String(++clock).padStart(4, '0')}` }
  return saved
}
const mark = (index: number, status: TaskStatus) =>
  update({ tasks: saved.tasks.map((t, i) => (i === index ? { ...t, status, files: ['src/a.ts'] } : t)) })

function mount() {
  Object.assign(window, {
    desktop: {
      planning: {
        advance: async () => update({ step: 'closing' }),
        approve: async () => ({ session: saved, exists: false }),
        closing: {
          info: async () => ({
            changes: [{ path: 'src/a.ts', action: 'modified' }],
            docs: {
              CLAUDE: { exists: true, patch: saved.drafts.CLAUDE ? '+riga proposta' : '' },
              README: { exists: true, patch: '' },
            },
          }),
          validate: async () => {
            calls.push('validate')
            return update({ closing: { ...saved.closing, validatedAt: 'ora' } })
          },
          finish: async (_f: string, _id: string, remove: string[]) => void calls.push(`finish:${remove}`),
        },
        rootDocs: async () => ['PLAN', 'TODO'],
        overview: async () =>
          saved
            ? [{ folder: 'C:/app', name: 'app', error: '', active: [summarize(saved)], archived: [] }]
            : [],
        inspect: async (folder: string) => ({
          folder,
          name: 'app',
          isGit: true,
          aiBlocked: false,
          files: [],
          sessions: saved ? [saved] : [],
          sessionError: '',
        }),
        setPaused: async () => saved,
        cancel: async () => {},
        onProgress: (listener: (p: PlanningProgress) => void) => {
          progress = listener
          return () => {}
        },
        execution: {
          info: async () => ({ isGit: true, branch: 'main', suggestedBranch: 'planning/x', dirty: [] }),
          start: async (_f: string, _id: string, branch: string) => {
            calls.push(`start:${branch}`)
            return update({ execution: { startedAt: 'ora' }, git: { branch, baseCommit: null } })
          },
          run: (_f: string, _id: string, runId: string) =>
            new Promise<TaskOutcome>((resolve) => {
              const index = saved.tasks.findIndex((t) => t.status === 'todo')
              mark(index, 'running')
              progress({ runId, type: 'code', text: `codice del task ${index + 1}`, file: 'src/a.ts' })
              finish = (status) => {
                const session = mark(index, status)
                resolve({ session, status: 'done', message: 'fatto' })
              }
            }),
          diff: async () => [{ path: 'src/a.ts', action: 'modified', patch: '+nuova riga' }],
          restore: async (_f: string, _id: string, taskId: string, force: boolean) => {
            calls.push(`restore:${taskId}:${force}`)
            if (!force) return { session: saved, conflicts: ['src/a.ts'] }
            return { session: mark(1, 'todo'), conflicts: [] }
          },
          setPauseEachTask: async () => saved,
          bugs: async () => '',
          scripts: async () => ({
            pm: 'pnpm',
            scripts: [
              {
                name: 'test',
                signature: 'test: vitest run',
                approved: !!saved.settings.checks.length,
                changed: false,
              },
            ],
            installCommands: { i1: 'pnpm add zod --ignore-scripts' },
          }),
          setChecks: async (_f: string, _id: string, checks: PlanningSession['settings']['checks']) => {
            calls.push(`approve:${checks.map((c) => c.signature).join()}`)
            return update({ settings: { ...saved.settings, checks } })
          },
          install: async (_f: string, _id: string, installId: string) => {
            calls.push(`install:${installId}`)
            return {
              session: update({
                installs: saved.installs.map((i) => ({ ...i, status: 'installed' as const })),
              }),
              ok: true,
              message: 'Installato zod.',
            }
          },
        },
      },
    },
  })
  const store = createStore()
  store.set(workFolderAtom, 'C:/app')
  return render(
    <Provider store={store}>
      <PlanningView />
      <DialogHost />
    </Provider>,
  )
}

const tick = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))
const click = async (name: RegExp | string) => {
  await act(async () => void fireEvent.click(screen.getByRole('button', { name })))
  await tick()
}
const done = async (status: TaskStatus) => {
  await act(async () => finish(status))
  await tick()
}

afterEach(() => {
  cleanup()
  calls.length = 0
  localStorage.clear()
})

describe('Planning: esecuzione in interfaccia', () => {
  it('avvia sul ramo proposto, mostra il lavoro, mette in pausa, mostra il diff e annulla', async () => {
    const task = (id: string) => ({
      id,
      title: `titolo ${id}`,
      status: 'todo' as const,
      files: [],
      note: '',
      result: '',
      checks: [],
    })
    saved = {
      ...newSession('create', 's9', new Date()),
      step: 'execution',
      tasks: ['t1', 't2', 't3'].map(task),
    }
    mount()
    await tick()
    await click(/Riprendi il planning di app/)
    await click(/Avvia esecuzione/)
    expect(calls).toEqual(['start:planning/x'])
    expect(screen.getByRole('region', { name: 'Lavoro in corso' }).textContent).toContain('codice del task 1')
    expect(screen.getByRole('img', { name: 'In esecuzione' })).toBeTruthy()
    await done('done')
    // senza pausa passa da solo al task successivo
    expect(screen.getByRole('region', { name: 'Lavoro in corso' }).textContent).toContain('codice del task 2')
    await click(/^Pausa/)
    await done('done')
    expect(screen.queryByRole('region', { name: 'Lavoro in corso' })).toBeNull()
    expect(screen.getByText(/Task affrontati: 2 di 3/)).toBeTruthy()
    await act(
      async () =>
        void fireEvent.click(screen.getAllByRole('button', { name: /Vedi modifiche/ })[1] as Element),
    )
    await tick()
    expect(screen.getByText('+nuova riga')).toBeTruthy()
    await click(/Annulla questo task/)
    await click('Ripristina comunque')
    expect(calls.slice(1)).toEqual(['restore:t2:false', 'restore:t2:true'])
    expect(screen.getByText(/Task affrontati: 1 di 3/)).toBeTruthy()
  })

  it('un task rimasto a metà non riparte da solo', async () => {
    saved = {
      ...newSession('create', 's10', new Date()),
      step: 'execution',
      execution: { startedAt: 'ora' },
      tasks: [{ id: 't1', title: 'a metà', status: 'running', files: [], note: '', result: '', checks: [] }],
    }
    mount()
    await tick()
    await click(/Riprendi il planning di app/)
    expect(screen.getByRole('alert').textContent).toMatch(/Interrotto a metà/)
    expect(screen.getByRole('button', { name: /Riprendi esecuzione|Esegui/ })).toHaveProperty(
      'disabled',
      true,
    )
    expect(screen.getByRole('button', { name: /Annulla le modifiche e riprova/ })).toBeTruthy()
  })

  it('approva gli script e installa solo dopo conferma', async () => {
    saved = {
      ...newSession('create', 's11', new Date()),
      step: 'execution',
      execution: { startedAt: 'ora' },
      installs: [{ id: 'i1', name: 'zod', version: '', dev: false, status: 'pending' }],
    }
    mount()
    await tick()
    await click(/Riprendi il planning di app/)
    await act(async () => void fireEvent.click(screen.getByLabelText('Approva test')))
    await tick()
    await click(/^Installa$/)
    expect(calls).toEqual(['approve:test: vitest run'])
    const dialog = screen.getByRole('dialog')
    expect(dialog.textContent).toContain('pnpm add zod --ignore-scripts')
    await act(async () => {
      const confirm = [...dialog.querySelectorAll('button')].find((b) => b.textContent === 'Installa')
      fireEvent.click(confirm as Element)
    })
    await tick()
    expect(calls.at(-1)).toBe('install:i1')
    expect(screen.queryByRole('region', { name: 'Pacchetti da confermare' })).toBeNull()
  })

  it('chiude dopo la validazione, con le differenze e la rimozione confermata', async () => {
    const approved = { hash: 'h', approvedAt: 'ora' }
    saved = {
      ...newSession('create', 's12', new Date()),
      step: 'closing',
      execution: { startedAt: 'ora' },
      drafts: { ENDING: '# Fine', TESTING: '# Test\n1. apri', CLAUDE: '# Nuovo' },
      docs: { ENDING: approved, TESTING: approved },
    }
    mount()
    await tick()
    await click(/Riprendi il planning di app/)
    expect(screen.queryByRole('region', { name: 'CLAUDE.md' })).toBeNull()
    await click(/I test sono andati bene/)
    expect(screen.getByRole('region', { name: 'CLAUDE.md' }).textContent).toContain('+riga proposta')
    await act(async () => void fireEvent.click(screen.getByLabelText('Tutti')))
    await click(/Concludi e ricomincia/)
    expect(calls).toEqual(['validate'])
    await click(/^Concludi$/)
    expect(calls).toEqual(['validate', 'finish:PLAN,TODO'])
  })
})
