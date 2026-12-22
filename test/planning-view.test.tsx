// @vitest-environment jsdom

import { DOC_SECTIONS } from '@shared/planning/docs'
import { newSession, nextStep } from '@shared/planning/machine'
import { summarize } from '@shared/planning/summary'
import type {
  GenerateRequest,
  GenerateResult,
  PlanningFolderInfo,
  PlanningProgress,
  PlanningSession,
} from '@shared/planning/types'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createStore, Provider } from 'jotai'
import { afterEach, describe, expect, it } from 'vitest'
import { DialogHost } from '../src/renderer/src/components/ui'
import { PlanningView } from '../src/renderer/src/modules/planning/PlanningView'
import { workFolderAtom } from '../src/renderer/src/store/workFolder'

const calls: string[] = []
let progress: (p: PlanningProgress) => void = () => {}
let finish: (content: string) => void = () => {}
/** Planning della cartella di prova: più d'uno, come sul disco. */
let sessions: PlanningSession[] = []

const info = (folder: string): PlanningFolderInfo => ({
  folder,
  name: 'app',
  isGit: true,
  aiBlocked: false,
  files: ['README.md'],
  sessions: [...sessions],
  sessionError: '',
})

/** Sostituisce il planning con `id` e restituisce quello nuovo. */
function update(id: string, edit: (s: PlanningSession) => PlanningSession): PlanningSession {
  const current = sessions.find((s) => s.id === id)
  if (!current) throw new Error(`planning ${id} non trovato`)
  const next = edit(current)
  sessions = sessions.map((s) => (s.id === id ? next : s))
  return next
}

const at = (id: string): PlanningSession => {
  const found = sessions.find((s) => s.id === id)
  if (!found) throw new Error(`planning ${id} non trovato`)
  return found
}

function mount() {
  Object.assign(window, {
    desktop: {
      planning: {
        pickFolder: async () => 'C:/app',
        inspect: async (folder: string) => info(folder),
        overview: async () =>
          sessions.length
            ? [
                {
                  folder: 'C:/da-git',
                  name: 'app',
                  error: '',
                  active: sessions.map((s) => summarize(s)),
                  archived: [],
                },
              ]
            : [],
        start: async (_f: string, scenario: PlanningSession['scenario']) => {
          const created = newSession(scenario, `s${sessions.length + 1}`, new Date())
          sessions = [...sessions, created]
          return created
        },
        saveRequirements: async (_f: string, id: string, requirements: PlanningSession['requirements']) => {
          calls.push(`save:${requirements.functional}`)
          return update(id, (s) => ({ ...s, requirements }))
        },
        advance: async (_f: string, id: string) => update(id, (s) => nextStep(s)),
        writeContext: async (_f: string, id: string) =>
          update(id, (s) => ({ ...s, contextAt: '2026-12-22T10:00:00.000Z', contextDoc: '# Progetto' })),
        back: async (_f: string, id: string) => at(id),
        setPaused: async (_f: string, id: string, paused: boolean) => {
          calls.push(`paused:${paused}`)
          return at(id)
        },
        archive: async (_f: string, id: string) => {
          sessions = sessions.filter((s) => s.id !== id)
        },
        cancel: async () => {},
        onProgress: (listener: (p: PlanningProgress) => void) => {
          progress = listener
          return () => {}
        },
        generate: (_f: string, id: string, request: GenerateRequest) =>
          new Promise<GenerateResult>((resolve) => {
            calls.push(`generate:${request.kind}`)
            finish = (content: string) => {
              const next = update(id, (s) => ({ ...s, drafts: { PLAN: content }, updatedAt: '9999' }))
              resolve({ session: next, warnings: [] })
            }
            progress({ runId: request.runId, type: 'text', text: '# Piano in arrivo' })
          }),
        saveDraft: async (_f: string, id: string, name: string, content: string) =>
          update(id, (s) => ({ ...s, drafts: { [name]: content } })),
        approve: async (_f: string, id: string, name: string, overwrite: boolean) => {
          calls.push(`approve:${name}:${overwrite}`)
          if (!overwrite) return { session: at(id), exists: true }
          return { session: update(id, (s) => ({ ...s, step: 'todo' })), exists: true }
        },
      },
    },
  })
  const store = createStore()
  store.set(workFolderAtom, 'C:/da-git')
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
/** Riapre dall'elenco il planning della cartella (ce n'è uno solo nei test). */
const resumeFromList = () => click(/Riprendi il planning di app/)

afterEach(() => {
  cleanup()
  calls.length = 0
  sessions = []
  localStorage.clear()
})

describe('sezione Planning', () => {
  it('parte con la cartella arrivata da Git, raccoglie i requisiti, si ferma e riprende dall’elenco', async () => {
    mount()
    await tick()
    expect(screen.getByText('C:/da-git')).toBeTruthy()
    await click(/Modifica implementazione/)
    // il passo Contesto si prepara da solo: poi si va avanti ai requisiti
    await click(/Continua con i requisiti/)
    expect(screen.getByRole('button', { name: /Continua/ })).toHaveProperty('disabled', true)
    await act(
      async () =>
        void fireEvent.change(screen.getByLabelText(/Requisiti funzionali/), {
          target: { value: 'filtro per data' },
        }),
    )
    // si esce prima che scatti il salvataggio automatico: il testo non si perde
    await click(/Stoppa/)
    expect(calls.slice(0, 2)).toEqual(['save:filtro per data', 'paused:true'])
    await resumeFromList()
    expect((screen.getByLabelText(/Requisiti funzionali/) as HTMLTextAreaElement).value).toBe(
      'filtro per data',
    )
    await click(/Continua/)
    expect(screen.getByRole('button', { name: /Sopralluogo/ }).getAttribute('aria-current')).toBe('step')
  })

  it('un nuovo planning si aggiunge a quello già in corso, senza chiedere e senza sostituirlo', async () => {
    sessions = [newSession('create', 's0', new Date())]
    mount()
    await tick()
    await click(/Correzione fix/)
    expect(sessions.map((s) => s.id)).toEqual(['s0', 's2'])
    expect(screen.queryByRole('dialog')).toBeNull()
    await click(/Continua con i requisiti/)
    expect(screen.getByLabelText(/Bug da correggere/)).toBeTruthy()
  })

  it('scrive il piano in diretta, anche cambiando sezione, e chiede conferma prima di sostituirlo', async () => {
    sessions = [{ ...newSession('create', 's2', new Date()), step: 'plan' }]
    const first = mount()
    await tick()
    await resumeFromList()
    await click(/Genera PLAN.md/)
    await waitFor(() =>
      expect(screen.getByRole('region', { name: 'Scrittura in corso' }).textContent).toContain(
        'Piano in arrivo',
      ),
    )
    first.unmount()
    mount()
    await tick()
    await resumeFromList()
    expect(screen.getByRole('region', { name: 'Scrittura in corso' })).toBeTruthy()
    const plan = `# Piano\n${(DOC_SECTIONS.PLAN ?? []).map((h) => `## ${h}\ntesto`).join('\n')}`
    await act(async () => finish(plan))
    await tick()
    await click(/Approva e salva PLAN.md/)
    await click('Sostituisci')
    expect(calls.filter((c) => c.startsWith('approve'))).toEqual(['approve:PLAN:false', 'approve:PLAN:true'])
    expect(screen.getByRole('button', { name: /Genera TODO.md/ })).toBeTruthy()
  })
})
