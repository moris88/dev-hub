import { mkdtemp, readdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { newEmail } from '../src/shared/factories'

const mocks = vi.hoisted(() => ({
  calls: [] as { system: unknown; messages: { content: string }[] }[],
  reply: 'Risposta' as string,
  stopReason: 'end_turn',
  storage: undefined as unknown,
}))

vi.mock('../src/main/services/app-config', () => ({ getStorage: () => mocks.storage }))
vi.mock('../src/main/services/ai', () => ({
  explain: (e: unknown) => (e instanceof Error ? e : new Error('errore')),
  client: async () => ({
    model: 'claude-test',
    anthropic: {
      messages: {
        stream: (params: { system: unknown; messages: { content: string }[] }) => ({
          finalMessage: async () => {
            mocks.calls.push(params)
            return { content: [{ type: 'text', text: mocks.reply }], stop_reason: mocks.stopReason }
          },
        }),
      },
    },
  }),
}))

import { runEmailAi } from '../src/main/services/email'
import { DataStorage } from '../src/main/services/storage'

const input = {
  mode: 'refine' as const,
  persona: 'dev',
  tone: 'formal',
  detail: 'balanced',
  language: 'it',
  structure: 'paragraphs',
  keywords: '',
  context: '',
  draft: 'Scrivimi a mario.rossi@example.it o chiama 333 1234567',
  instructions: '',
  extraPrompt: '',
}

let storage: DataStorage
let dir = ''
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'devhub-email-'))
  storage = new DataStorage(dir)
  await storage.init()
  mocks.storage = storage
  mocks.calls.length = 0
  mocks.reply = 'Risposta'
  mocks.stopReason = 'end_turn'
})

describe('bozze email su disco', () => {
  it('salva, rilegge, cestina ed elimina', async () => {
    const saved = await storage.saveEmail(newEmail({ title: 'Alfa', draft: 'Testo' }))
    expect(await readdir(path.join(dir, 'emails'))).toEqual([`${saved.id}.json`])
    await storage.saveEmail({ ...saved, deletedAt: '2026-12-03T00:00:00Z' })
    expect((await storage.loadAll()).emails[0]?.deletedAt).toBe('2026-12-03T00:00:00Z')
    await storage.removeEmail(saved.id)
    expect(await storage.listEmails()).toEqual([])
  })
  it('rifiuta id non validi e normalizza file incompleti', async () => {
    await expect(storage.saveEmail(newEmail({ id: '../x' }))).rejects.toThrow(/non valido/)
    await writeFile(
      path.join(dir, 'emails', 'x1.json'),
      JSON.stringify({ id: 'x1', tone: 5, mode: 'boh', result: 'R' }),
    )
    const [e] = await storage.listEmails()
    expect(e).toMatchObject({
      id: 'x1',
      tone: 'friendly',
      mode: 'refine',
      result: 'R',
      generateSubject: true,
      deletedAt: null,
    })
  })
})

describe('operazioni AI sulle email', () => {
  it('oscura i dati personali prima dell’invio e li ripristina nella risposta', async () => {
    mocks.reply = 'Gentile cliente, scrivi a [EMAIL_1] o chiama [TELEFONO_1].'
    const r = await runEmailAi({ kind: 'generate', input })
    const sent = mocks.calls[0]?.messages[0]?.content ?? ''
    expect(sent).not.toContain('mario.rossi@example.it')
    expect(sent).not.toContain('1234567')
    expect(sent).toContain('[EMAIL_1]')
    expect(r.text).toBe('Gentile cliente, scrivi a mario.rossi@example.it o chiama 333 1234567.')
    expect(r.redactions).toEqual({ EMAIL: 1, TELEFONO: 1 })
  })
  it('oggetto e titolo vengono ripuliti da prefissi e virgolette', async () => {
    mocks.reply = 'Oggetto: "Conferma riunione"\nAltro testo'
    expect(
      (await runEmailAi({ kind: 'subject', input: { context: '', draft: 'x', result: 'y', language: 'it' } }))
        .text,
    ).toBe('Conferma riunione')
  })
  it('controlla gli input vuoti senza chiamare il modello', async () => {
    await expect(runEmailAi({ kind: 'generate', input: { ...input, draft: ' ' } })).rejects.toThrow(/bozza/)
    await expect(
      runEmailAi({ kind: 'generate', input: { ...input, mode: 'write', instructions: '' } }),
    ).rejects.toThrow(/indicazioni/)
    await expect(
      runEmailAi({ kind: 'revise', input: { result: '', instructions: 'x', language: 'it' } }),
    ).rejects.toThrow()
    expect(mocks.calls).toHaveLength(0)
  })
  it('segnala la risposta troncata e rifiuta risposte vuote', async () => {
    mocks.stopReason = 'max_tokens'
    expect((await runEmailAi({ kind: 'generate', input })).text).toMatch(/troncata/)
    mocks.reply = ''
    mocks.stopReason = 'end_turn'
    await expect(runEmailAi({ kind: 'generate', input })).rejects.toThrow(/alcuna risposta/)
  })
})
