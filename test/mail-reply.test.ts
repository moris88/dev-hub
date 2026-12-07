import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildReplyPrompt, MAIL_REPLY_TOOL, parseMailReply } from '../src/shared/mail'
import type { GitRepo } from '../src/shared/types'

const store = vi.hoisted(() => ({
  messages: [] as unknown[],
  repos: [] as unknown[],
  removed: [] as string[],
}))
const callTool = vi.hoisted(() => vi.fn())

vi.mock('electron', () => ({
  app: { getPath: () => '/tmp', isPackaged: false, getVersion: () => '0.0.0' },
  safeStorage: { encryptionAvailable: () => false },
}))

vi.mock('../src/main/services/app-config', () => ({
  getStorage: () => ({
    listMailMessages: async () => store.messages,
    listGitRepos: async () => store.repos,
    removeMailMessage: async (id: string) => {
      store.removed.push(id)
    },
  }),
}))
vi.mock('../src/main/services/ai', () => ({ callTool }))
vi.mock('../src/main/services/git-readme', () => ({
  readReadme: async () => ({
    name: 'Repo',
    content: '# Repo\nAPI di pagamento',
    truncated: false,
    markdown: true,
  }),
}))

import { mailPurge, mailReplyContext, mailReplyDraft } from '../src/main/services/mail'

const msg = (over: Record<string, unknown> = {}) => ({
  id: 'm1',
  messageId: '<a@x>',
  accountId: null,
  from: '"Cliente" <cliente@esempio.it>',
  to: 'me@esempio.it',
  cc: '',
  subject: 'Ordine 42',
  text: 'Buongiorno, dov e il mio ordine? Scrivete a cliente@esempio.it',
  date: '2026-12-01T09:00:00.000Z',
  receivedAt: '2026-12-01T09:00:00.000Z',
  links: [],
  attachments: [],
  deletedAt: null,
  ...over,
})

const input = (over: Record<string, unknown> = {}) => ({
  messageId: 'm1',
  repoId: null as string | null,
  redact: true,
  instructions: '',
  ...over,
})

describe('parseMailReply', () => {
  it('rifiuta una bozza vuota', () => {
    expect(() => parseMailReply({ subject: 'Re: x', text: '   ' })).toThrow(/non ha restituito/)
  })
  it('usa un oggetto di ripiego', () => {
    expect(parseMailReply({ text: 'Ciao' }).subject).toBe('Re: (senza oggetto)')
  })
  it('accetta una bozza completa', () => {
    expect(parseMailReply({ subject: 'Re: Ordine', text: 'Ciao' })).toEqual({
      subject: 'Re: Ordine',
      text: 'Ciao',
    })
  })
})

describe('buildReplyPrompt', () => {
  it('include il README della repo solo se scelta', () => {
    const withRepo = buildReplyPrompt({ email: 'E', repo: { name: 'Pay', readme: 'API' }, instructions: '' })
    const without = buildReplyPrompt({ email: 'E', repo: null, instructions: '' })
    expect(withRepo).toContain('<repo nome="Pay">')
    expect(without).not.toContain('<repo')
  })
  it('il tool richiede oggetto e testo', () => {
    expect(MAIL_REPLY_TOOL.input_schema.required).toEqual(['subject', 'text'])
  })
})

describe('risposta con l’AI', () => {
  beforeEach(() => {
    store.messages = [msg()]
    store.repos = []
    store.removed = []
    callTool.mockReset()
  })

  it('con oscuramento attivo l’indirizzo non parte', async () => {
    const ctx = await mailReplyContext(input())
    expect(ctx.redacted).toBe(true)
    expect(ctx.text).not.toContain('cliente@esempio.it')
    expect(ctx.text).toContain('[EMAIL_')
  })

  it('con oscuramento spento il testo parte così com’è', async () => {
    const ctx = await mailReplyContext(input({ redact: false }))
    expect(ctx.redacted).toBe(false)
    expect(ctx.text).toContain('cliente@esempio.it')
  })

  it('una repo marcata come non inviabile blocca tutto senza chiamare l’AI', async () => {
    store.repos = [{ id: 'r1', name: 'Privata', aiBlocked: true } as unknown as GitRepo]
    await expect(mailReplyDraft(input({ repoId: 'r1' }))).rejects.toThrow(/Non inviare/)
    expect(callTool).not.toHaveBeenCalled()
  })

  it('la bozza torna con i valori reali e non invia nulla', async () => {
    callTool.mockResolvedValue({
      input: { subject: 'Re: Ordine 42', text: 'Gentile [EMAIL_1], spediamo domani.' },
      model: 'm',
    })
    const draft = await mailReplyDraft(input())
    expect(draft.text).toContain('cliente@esempio.it')
    expect(draft.text).not.toContain('[EMAIL_1]')
    expect(callTool).toHaveBeenCalledTimes(1)
    const sent = callTool.mock.calls[0]?.[1] as string
    expect(sent).not.toContain('cliente@esempio.it')
  })

  it('con repo, il README entra nel prompt quando l’oscuramento è spento', async () => {
    store.repos = [{ id: 'r1', name: 'Pay', aiBlocked: false } as unknown as GitRepo]
    const ctx = await mailReplyContext(input({ repoId: 'r1', redact: false }))
    expect(ctx.repoName).toBe('Pay')
    expect(ctx.text).toContain('API di pagamento')
  })
})

describe('eliminazione definitiva', () => {
  beforeEach(() => {
    store.removed = []
  })

  it('non elimina un’email che non è nel cestino', async () => {
    store.messages = [msg({ deletedAt: null })]
    await expect(mailPurge('m1', () => {})).rejects.toThrow(/cestino/)
    expect(store.removed).toEqual([])
  })

  it('elimina un’email nel cestino', async () => {
    store.messages = [msg({ deletedAt: '2026-12-02T10:00:00.000Z' })]
    const notify = vi.fn()
    await mailPurge('m1', notify)
    expect(store.removed).toEqual(['m1'])
    expect(notify).toHaveBeenCalled()
  })
})
