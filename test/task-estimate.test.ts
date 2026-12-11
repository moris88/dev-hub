import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  buildTaskEstimatePrompt,
  parseTaskEstimate,
  parseTaskEstimateInput,
} from '../src/shared/task-estimate'
import { hoursToMinutes, minutesToHours } from '../src/shared/time'

const h = vi.hoisted(() => ({
  call: vi.fn(),
  engine: '',
  projects: [] as unknown[],
  estimates: [] as unknown[],
}))
vi.mock('../src/main/services/ai-engine-call', () => ({
  callToolWith: (engine: string, ...rest: unknown[]) => {
    h.engine = engine
    return h.call(...rest)
  },
}))
vi.mock('../src/main/services/app-config', () => ({
  getStorage: () => ({
    readCollection: async (name: string) => (name === 'projects' ? h.projects : h.estimates),
  }),
}))

import { estimateTask } from '../src/main/services/task-estimate'

beforeEach(() => h.call.mockReset())

describe('ore decimali', () => {
  it('converte ore ↔ minuti', () => {
    expect(hoursToMinutes('1,5')).toBe(90)
    expect(hoursToMinutes('2.25')).toBe(135)
    expect(hoursToMinutes('')).toBeNull()
    expect(hoursToMinutes('-1')).toBeNull()
    expect(hoursToMinutes('abc')).toBeNull()
    expect(minutesToHours(90)).toBe('1,5')
    expect(minutesToHours(20)).toBe('0,33')
    expect(minutesToHours(null)).toBe('')
  })
})

describe('stima del task', () => {
  it('rifiuta un task senza titolo e taglia le liste', () => {
    expect(() => parseTaskEstimateInput({ title: ' ' })).toThrow('titolo')
    const input = parseTaskEstimateInput({ title: 'X', subtasks: Array(60).fill('a'), projectId: '' })
    expect(input.subtasks).toHaveLength(40)
    expect(input.projectId).toBeNull()
  })

  it('il prompt include progetto e voce corrispondente della stima', () => {
    const text = buildTaskEstimatePrompt(
      { title: 'Login', description: 'OAuth', subtasks: ['form'], projectId: 'p', estimateId: 'e' },
      { name: 'App', description: 'Gestionale' },
      {
        name: 'Stima App',
        result: {
          objective: 'Gestionale',
          totalHours: 40,
          tasks: [{ id: '1', title: 'login', description: '', hours: 6, area: '' }],
        } as never,
      },
    )
    expect(text).toContain('<progetto>')
    expect(text).toContain('Voce corrispondente a questo task: login = 6 h')
  })

  it('arrotonda ai 15 minuti e rifiuta valori assurdi', () => {
    const r = parseTaskEstimate({ hours: 2.6, reasoning: 'r', assumptions: [] })
    expect(r.rawMinutes).toBe(150)
    expect(r.minutes).toBe(75)
    expect(() => parseTaskEstimate({ hours: 0 })).toThrow()
    expect(() => parseTaskEstimate({ hours: 999 })).toThrow()
  })

  it('il servizio legge progetto e stima dal disco e usa il motore scelto', async () => {
    h.projects = [{ id: 'p', name: 'App', description: '', deletedAt: null }]
    h.estimates = []
    h.call.mockResolvedValue({ input: { hours: 2, reasoning: 'ok', assumptions: ['a'] }, model: 'm' })
    const out = await estimateTask({ title: 'Login', projectId: 'p' }, 'claude-code')
    expect(h.engine).toBe('claude-code')
    expect(h.call.mock.calls[0][1]).toContain('Nome: App')
    expect(h.call.mock.calls[0][2].name).toBe('submit_task_estimate')
    expect(out.minutes).toBe(60)
  })
})
