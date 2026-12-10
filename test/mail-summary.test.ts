import { beforeEach, describe, expect, it, vi } from 'vitest'
import { conversationForSummary, conversationOf, parseMailSummary } from '../src/shared/mail'
import type { MailMessage } from '../src/shared/types'

const store = vi.hoisted(() => ({ messages: [] as unknown[], docs: [] as unknown[], saved: [] as unknown[] }))
const callTool = vi.hoisted(() => vi.fn())

vi.mock('electron', () => ({
  app: { getPath: () => '/tmp', isPackaged: false, getVersion: () => '0.0.0' },
  safeStorage: { encryptionAvailable: () => false },
}))
vi.mock('../src/main/services/app-config', () => ({
  getStorage: () => ({
    listMailMessages: async () => store.messages,
    saveDocument: async (d: { id: string }) => {
      store.docs.push(d)
      return d
    },
    saveMailMessage: async (m: unknown) => {
      store.saved.push(m)
    },
  }),
}))
vi.mock('../src/main/services/ai', () => ({ callTool }))

import { mailSummarize } from '../src/main/services/mail'

const msg = (over: Partial<MailMessage>): MailMessage =>
  ({
    id: 'm1',
    messageId: '<a@x>',
    threadRoot: null,
    accountId: 'acc',
    direction: 'in',
    from: 'Cliente <cliente@esempio.it>',
    to: 'me@esempio.it',
    cc: '',
    subject: 'Ordine 42',
    text: 'Scrivete a cliente@esempio.it',
    date: '2026-12-01T09:00:00.000Z',
    links: [],
    attachments: [],
    deletedAt: null,
    ...over,
  }) as MailMessage

const a = msg({})
const b = msg({
  id: 'm2',
  messageId: '<b@x>',
  threadRoot: '<a@x>',
  direction: 'out',
  date: '2026-12-02T09:00:00.000Z',
})
const other = msg({ id: 'm3', messageId: '<c@x>' })

describe('conversazione per il riassunto', () => {
  it('raccoglie solo la stessa catena, dalla più vecchia, senza cestino', () => {
    const trashed = msg({ id: 'm4', threadRoot: '<a@x>', deletedAt: '2026-12-03' })
    expect(conversationOf([b, other, a, trashed], b).map((m) => m.id)).toEqual(['m1', 'm2'])
  })

  it('omette le email più vecchie oltre il limite', () => {
    const long = (id: string) => msg({ id, text: 'x'.repeat(8000) })
    const text = conversationForSummary(Array.from({ length: 10 }, (_, i) => long(`m${i}`)))
    expect(text).toMatch(/^\(\d+ email più vecchie omesse/)
  })

  it('rifiuta un riassunto vuoto', () => {
    expect(() => parseMailSummary({ title: 'x', summary: ' ' })).toThrow()
  })
})

describe('mailSummarize', () => {
  beforeEach(() => {
    store.messages = [a, b, other]
    store.docs = []
    store.saved = []
    callTool.mockReset()
  })

  it('oscura i dati personali e crea il documento con i valori veri', async () => {
    callTool.mockImplementation(async (_s: string, prompt: string) => {
      expect(prompt).not.toContain('cliente@esempio.it')
      const token = prompt.match(/\[EMAIL_\d+\]/)?.[0]
      return { input: { title: 'Ordine', summary: `Il cliente ${token} chiede l'ordine.` } }
    })
    const notify = vi.fn()
    const r = await mailSummarize('m2', notify)
    expect(r.count).toBe(2)
    const doc = store.docs[0] as { content: string; tags: string[] }
    expect(doc.content).toContain('cliente@esempio.it')
    expect(doc.tags).toEqual(['email', 'riassunto-ai'])
    expect(notify).toHaveBeenCalled()
  })

  it('rifiuta una conversazione di una sola email', async () => {
    await expect(mailSummarize('m3', () => {})).rejects.toThrow(/almeno due/)
    expect(callTool).not.toHaveBeenCalled()
  })
})
