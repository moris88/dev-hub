import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { DataStorage } from '../src/main/services/storage'

const h = vi.hoisted(() => ({
  storage: null as unknown,
  usage: { input_tokens: 10, output_tokens: 5 } as unknown,
}))
vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir() } }))
vi.mock('../src/main/services/app-config', () => ({ getStorage: () => h.storage, hasStorage: () => true }))
vi.mock('@anthropic-ai/sdk', () => {
  class Anthropic {
    messages = {
      stream: () => ({
        finalMessage: async () => ({
          content: [{ type: 'tool_use', input: { ok: true } }],
          stop_reason: 'tool_use',
          usage: h.usage,
        }),
      }),
    }
    static AuthenticationError = class extends Error {}
    static RateLimitError = class extends Error {}
    static NotFoundError = class extends Error {}
    static APIConnectionError = class extends Error {}
  }
  return { default: Anthropic }
})

import { callTool } from '../src/main/services/ai'
import { readUsage, recordUsage, resetUsage, setUsageStore } from '../src/main/services/ai-usage'

let dir = ''
beforeAll(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'usage-'))
  const storage = new DataStorage(dir)
  await storage.init()
  await storage.patchSettings({ aiApiKey: 'sk-test', aiModel: 'modello-x' })
  h.storage = storage
  setUsageStore(() => storage)
})
afterAll(() => fs.rm(dir, { recursive: true, force: true }))

const tool = {
  name: 'submit_review',
  description: 'd',
  input_schema: { type: 'object' as const, properties: {}, required: [] },
}
const total = async () => {
  const d = await readUsage()
  return Object.values(d.days).flatMap((rows) => Object.entries(rows))
}

describe('registrazione dei token', () => {
  it('callTool registra i token della risposta sotto la funzione dello strumento', async () => {
    await callTool(undefined, 'ciao', tool, 100)
    const rows = await total()
    expect(rows).toHaveLength(1)
    expect(rows[0]?.[0]).toBe('modello-x|review')
    expect(rows[0]?.[1]).toMatchObject({ calls: 1, input: 10, output: 5 })
  })

  it('più registrazioni in parallelo non si sovrascrivono', async () => {
    await resetUsage()
    for (let i = 0; i < 8; i++) recordUsage('chat', 'm', { input_tokens: 1, output_tokens: 1 })
    expect((await total())[0]?.[1]).toMatchObject({ calls: 8, input: 8, output: 8 })
  })

  it('senza i token nella risposta non scrive nulla; il file non contiene testi né chiavi', async () => {
    await resetUsage()
    recordUsage('chat', 'm', undefined)
    expect(await total()).toEqual([])
    recordUsage('chat', 'm', { input_tokens: 3, output_tokens: 1 })
    await readUsage()
    const raw = await fs.readFile(path.join(dir, 'ai-usage.json'), 'utf-8')
    expect(raw).not.toContain('sk-test')
  })

  it('azzera lo storico', async () => {
    recordUsage('chat', 'm', { input_tokens: 3 })
    await resetUsage()
    expect(await total()).toEqual([])
  })

  it('il tetto mensile si salva nelle impostazioni e non viene da valori strani', async () => {
    const s = h.storage as DataStorage
    expect((await s.patchSettings({ aiMonthlyTokenBudget: 2_000_000 })).ai.monthlyTokenBudget).toBe(2_000_000)
    expect((await s.patchSettings({ aiMonthlyTokenBudget: -1 })).ai.monthlyTokenBudget).toBe(0)
    expect((await s.patchSettings({ aiApiKey: 'sk-altra' })).ai.monthlyTokenBudget).toBe(0)
  })
})
