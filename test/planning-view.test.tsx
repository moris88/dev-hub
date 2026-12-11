// @vitest-environment jsdom

import { DOC_SECTIONS } from '@shared/planning/docs'
import { newSession, nextStep } from '@shared/planning/machine'
import type {
  GenerateRequest,
  GenerateResult,
  PlanningFolderInfo,
  PlanningProgress,
  PlanningSession,
} from '@shared/planning/types'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createStore, Provider } from 'jotai'
import { afterEach, describe, expect, it } from 'vitest'
import { DialogHost } from '../src/renderer/src/components/ui'
import { PlanningView } from '../src/renderer/src/modules/planning/PlanningView'
import { pendingPlanningDirAtom } from '../src/renderer/src/store/atoms'

const calls: string[] = []
let progress: (p: PlanningProgress) => void = () => {}
let finish: (content: string) => void = () => {}
let saved: PlanningSession | null = null
const info = (folder: string): PlanningFolderInfo => ({
  folder,
  name: 'app',
  isGit: true,
  aiBlocked: false,
  files: ['README.md'],
  session: saved,
  sessionError: '',
})

function mount() {
  Object.assign(window, {
    desktop: {
      planning: {
        pickFolder: async () => 'C:/app',
        setAiEngine: async () => undefined,
        inspect: async (folder: string) => info(folder),
        overview: async () => [],
        start: async (_f: string, scenario: PlanningSession['scenario']) => {
          saved = newSession(scenario, 's1', new Date())
          return saved
        },
        saveRequirements: async (_f: string, _id: string, requirements: PlanningSession['requirements']) => {
          calls.push(`save:${requirements.functional}`)
          saved = { ...(saved as PlanningSession), requirements }
          return saved
        },
        advance: async () => {
          saved = nextStep(saved as PlanningSession)
          return saved
        },
        back: async () => saved,
        setPaused: async (_f: string, _id: string, paused: boolean) => {
          calls.push(`paused:${paused}`)
          return saved
        },
        discard: async () => {
          saved = null
        },
        cancel: async () => {},
        onProgress: (listener: (p: PlanningProgress) => void) => {
          progress = listener
          return () => {}
        },
        generate: (_f: string, _id: string, request: GenerateRequest) =>
          new Promise<GenerateResult>((resolve) => {
            calls.push(`generate:${request.kind}`)
            finish = (content: string) => {
              saved = { ...(saved as PlanningSession), drafts: { PLAN: content }, updatedAt: '9999' }
              resolve({ session: saved, warnings: [] })
            }
            progress({ runId: request.runId, type: 'text', text: '# Piano in arrivo' })
          }),
        saveDraft: async (_f: string, _id: string, name: string, content: string) => {
          saved = { ...(saved as PlanningSession), drafts: { [name]: content } }
          return saved
        },
        approve: async (_f: string, _id: string, name: string, overwrite: boolean) => {
          calls.push(`approve:${name}:${overwrite}`)
          if (!overwrite) return { session: saved, exists: true }
          saved = { ...(saved as PlanningSession), step: 'todo' }
          return { session: saved, exists: true }
        },
      },
    },
  })
  const store = createStore()
  store.set(pendingPlanningDirAtom, 'C:/da-git')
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

afterEach(() => {
  cleanup()
  calls.length = 0
  saved = null
  localStorage.clear()
})

describe('sezione Planning', () => {
  it('parte con la cartella arrivata da Git, raccoglie i requisiti, si ferma e riprende', async () => {
    mount()
    await tick()
    expect((screen.getByLabelText('Cartella di lavoro') as HTMLInputElement).value).toBe('C:/da-git')
    await click(/Modifica implementazione/)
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
    await click(/Riprendi sessione salvata/)
    expect((screen.getByLabelText(/Requisiti funzionali/) as HTMLTextAreaElement).value).toBe(
      'filtro per data',
    )
    await click(/Continua/)
    expect(screen.getByRole('button', { name: /Sopralluogo/ }).getAttribute('aria-current')).toBe('step')
  })

  it('chiede conferma prima di sostituire un planning salvato', async () => {
    saved = newSession('create', 's0', new Date())
    mount()
    await tick()
    await click(/Correzione fix/)
    expect(saved.id).toBe('s0')
    await click('Inizia da capo')
    expect(screen.getByLabelText(/Bug da correggere/)).toBeTruthy()
  })

  it('scrive il piano in diretta, anche cambiando sezione, e chiede conferma prima di sostituirlo', async () => {
    saved = { ...newSession('create', 's2', new Date()), step: 'plan' }
    const first = mount()
    await tick()
    await click(/Riprendi sessione salvata/)
    await click(/Genera PLAN.md/)
    expect(screen.getByRole('region', { name: 'Scrittura in corso' }).textContent).toContain(
      'Piano in arrivo',
    )
    first.unmount()
    mount()
    await tick()
    await click(/Riprendi sessione salvata/)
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
