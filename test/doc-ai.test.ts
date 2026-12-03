import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DOC_AI_MAX_CHARS, docAiPrompt } from '../src/shared/doc-ai'

const mocks = vi.hoisted(() => ({
  calls: [] as { system: string; messages: { content: string }[] }[],
  reply: 'Testo migliore',
  stopReason: 'end_turn',
}))

vi.mock('../src/main/services/ai', () => ({
  explain: (e: unknown) => (e instanceof Error ? e : new Error('errore')),
  client: async () => ({
    model: 'claude-test',
    anthropic: {
      messages: {
        stream: (params: { system: string; messages: { content: string }[] }) => ({
          finalMessage: async () => {
            mocks.calls.push(params)
            return { content: [{ type: 'text', text: mocks.reply }], stop_reason: mocks.stopReason }
          },
        }),
      },
    },
  }),
}))

import { runDocAi } from '../src/main/services/doc-ai'

beforeEach(() => {
  mocks.calls.length = 0
  mocks.reply = 'Testo migliore'
  mocks.stopReason = 'end_turn'
})

describe('prompt dei documenti', () => {
  it('riscrittura e riassunto hanno istruzioni diverse e includono le indicazioni', () => {
    const rewrite = docAiPrompt({ kind: 'rewrite', text: 'ciao', hint: 'più formale' })
    const summary = docAiPrompt({ kind: 'summarize', text: 'ciao' })
    expect(rewrite.system).toMatch(/Riscrivi/)
    expect(rewrite.prompt).toContain('<indicazioni_utente>più formale</indicazioni_utente>')
    expect(summary.system).toMatch(/riassum/i)
    expect(summary.prompt).not.toContain('indicazioni_utente')
  })
})

describe('AI sui documenti', () => {
  it("oscura i dati personali prima dell'invio e li rimette nella risposta", async () => {
    mocks.reply = 'Scrivi a [EMAIL_1] per info.'
    const out = await runDocAi({ kind: 'rewrite', text: 'scrivi a mario@example.it per info' })
    expect(JSON.stringify(mocks.calls[0])).not.toContain('mario@example.it')
    expect(out.text).toBe('Scrivi a mario@example.it per info.')
    expect(out.redactions).toEqual({ EMAIL: 1 })
  })

  it('valida testo vuoto, troppo lungo e operazione sconosciuta', async () => {
    await expect(runDocAi({ kind: 'rewrite', text: '   ' })).rejects.toThrow(/nessun testo/)
    await expect(
      runDocAi({ kind: 'rewrite', text: 'a'.repeat(DOC_AI_MAX_CHARS.rewrite + 1) }),
    ).rejects.toThrow(/troppo lungo/)
    await expect(runDocAi({ kind: 'boh' as never, text: 'x' })).rejects.toThrow(/sconosciuta/)
    expect(mocks.calls).toHaveLength(0)
  })

  it('una riscrittura troncata non viene restituita, un riassunto sì', async () => {
    mocks.stopReason = 'max_tokens'
    await expect(runDocAi({ kind: 'rewrite', text: 'testo' })).rejects.toThrow(/troncata/)
    expect((await runDocAi({ kind: 'summarize', text: 'testo' })).text).toBe('Testo migliore')
  })

  it('risposta vuota = errore', async () => {
    mocks.reply = ''
    await expect(runDocAi({ kind: 'summarize', text: 'testo' })).rejects.toThrow(/alcuna risposta/)
  })
})
