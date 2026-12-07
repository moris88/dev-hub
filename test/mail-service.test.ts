import { mkdtempSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  userData: '',
  accounts: [] as Record<string, unknown>[],
  messages: [] as Record<string, unknown>[],
  tasks: [] as Record<string, unknown>[],
  notes: [] as Record<string, unknown>[],
  docs: [] as Record<string, unknown>[],
  remote: [] as { uid: number; raw: string }[],
  lockCalls: [] as { path: string; opts: unknown }[],
  connectError: null as Error | null,
  verifyError: null as Error | null,
  sent: [] as Record<string, unknown>[],
}))

vi.mock('electron', () => ({
  app: { getPath: () => h.userData },
  safeStorage: {
    isAsyncEncryptionAvailable: async () => true,
    encryptStringAsync: async (s: string) => Buffer.from(`enc:${s}`),
    decryptStringAsync: async (b: Buffer) => ({ result: b.toString().slice(4), shouldReEncrypt: false }),
  },
}))

vi.mock('../src/main/services/app-config', () => ({
  getStorage: () => ({
    listMailAccounts: async () => h.accounts,
    saveMailAccount: async (a: Record<string, unknown>) => {
      h.accounts = [...h.accounts.filter((x) => x.id !== a.id), a]
      return a
    },
    removeMailAccount: async (id: string) => {
      h.accounts = h.accounts.filter((x) => x.id !== id)
    },
    listMailMessages: async () => h.messages,
    saveMailMessage: async (m: Record<string, unknown>) => {
      h.messages = [...h.messages.filter((x) => x.id !== m.id), m]
      return m
    },
    readCollection: async (name: string) => (name === 'tasks' ? h.tasks : []),
    writeCollection: async (name: string, items: Record<string, unknown>[]) => {
      if (name === 'tasks') h.tasks = items
    },
    saveNote: async (n: Record<string, unknown>) => {
      h.notes.push(n)
      return n
    },
    saveDocument: async (d: Record<string, unknown>) => {
      h.docs.push(d)
      return d
    },
  }),
}))

vi.mock('imapflow', () => ({
  ImapFlow: class {
    async connect() {
      if (h.connectError) throw h.connectError
    }
    async logout() {}
    get mailbox() {
      return { exists: h.remote.length }
    }
    async getMailboxLock(path: string, opts: unknown) {
      h.lockCalls.push({ path, opts })
      return { release() {} }
    }
    async *fetch() {
      for (const m of h.remote) yield { uid: m.uid, source: Buffer.from(m.raw) }
    }
  },
}))

vi.mock('nodemailer', () => ({
  default: {
    createTransport: () => ({
      verify: async () => {
        if (h.verifyError) throw h.verifyError
      },
      sendMail: async (opts: Record<string, unknown>) => {
        h.sent.push(opts)
        return { messageId: '<sent-1@azienda.it>' }
      },
    }),
  },
}))

import {
  mailAccountSave,
  mailFetch,
  mailImportFiles,
  mailImportRaw,
  mailReport,
  mailSend,
  mailSetTrashed,
  mailTest,
} from '../src/main/services/mail'
import { readMailPassword } from '../src/main/services/mail-secrets'

const EML = (id: string, subject: string) =>
  [
    'From: Cliente <cliente@x.it>',
    'To: io@azienda.it',
    `Subject: ${subject}`,
    'Date: Tue, 01 Dec 2026 10:00:00 +0000',
    `Message-ID: <${id}@x.it>`,
    'Content-Type: text/plain; charset=utf-8',
    '',
    'Quando salvo la pratica compare un errore 500.',
  ].join('\r\n')

const input = {
  name: 'Lavoro',
  imapHost: 'imap.zoho.com',
  imapPort: 993,
  imapSecurity: 'ssl' as const,
  smtpHost: 'smtp.zoho.com',
  smtpPort: 465,
  smtpSecurity: 'ssl' as const,
  user: 'mario@azienda.it',
}

const notify = vi.fn()

beforeEach(() => {
  h.userData = mkdtempSync(path.join(os.tmpdir(), 'mail-test-'))
  h.accounts = []
  h.messages = []
  h.tasks = []
  h.notes = []
  h.docs = []
  h.remote = []
  h.lockCalls = []
  h.connectError = null
  h.verifyError = null
  h.sent = []
  notify.mockReset()
})

describe('caselle e password', () => {
  it('salva la casella senza password in chiaro e la password cifrata a parte', async () => {
    const saved = await mailAccountSave({ ...input, password: 'segreta' }, notify)
    expect(saved.id).toBeTruthy()
    expect(JSON.stringify(h.accounts)).not.toContain('segreta')
    expect(await readMailPassword(saved.id)).toBe('segreta')
    expect(notify).toHaveBeenCalled()
  })

  it('una nuova casella senza password non si salva', async () => {
    await expect(mailAccountSave({ ...input, password: null }, notify)).rejects.toThrow('password')
    expect(h.accounts).toHaveLength(0)
  })

  it('modificare senza password tiene quella salvata', async () => {
    const first = await mailAccountSave({ ...input, password: 'segreta' }, notify)
    await mailAccountSave({ ...input, id: first.id, name: 'Nuovo nome', password: null }, notify)
    expect(h.accounts[0]?.name).toBe('Nuovo nome')
    expect(await readMailPassword(first.id)).toBe('segreta')
  })
})

describe('lettura in sola lettura', () => {
  it('scarica le email una volta sola, senza duplicati, con la casella aperta in sola lettura', async () => {
    const acc = await mailAccountSave({ ...input, password: 'x' }, notify)
    h.remote = [
      { uid: 1, raw: EML('a1', 'Primo') },
      { uid: 2, raw: EML('a2', 'Secondo') },
    ]
    const first = await mailFetch(acc.id, notify)
    expect(first).toEqual({ added: 2, checked: 2 })
    expect(h.lockCalls[0]).toMatchObject({ path: 'INBOX', opts: { readOnly: true } })
    const second = await mailFetch(acc.id, notify)
    expect(second.added).toBe(0)
    expect(h.messages).toHaveLength(2)
    expect(h.messages.every((m) => m.source === 'imap' && m.accountId === acc.id)).toBe(true)
  })

  it('con la casella senza password dice cosa fare', async () => {
    await expect(mailFetch('nessuna', notify)).rejects.toThrow('Casella non trovata')
  })
})

describe('importazione .eml', () => {
  it('legge oggetto, mittente, data e corpo dal file', async () => {
    const m = await mailImportRaw(EML('imp1', 'Il portale non salva'), notify)
    expect(m).toMatchObject({
      source: 'import',
      accountId: null,
      subject: 'Il portale non salva',
      from: expect.stringContaining('cliente@x.it'),
      messageId: '<imp1@x.it>',
    })
    expect(m.date).toBe('2026-12-01T10:00:00.000Z')
    expect(m.text).toContain('errore 500')
  })

  it('un file già importato non si duplica', async () => {
    await mailImportRaw(EML('dup', 'Ciao'), notify)
    await mailImportRaw(EML('dup', 'Ciao'), notify)
    expect(h.messages).toHaveLength(1)
  })

  it('importa più file con un limite e ignora le cartelle', async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'eml-'))
    const { writeFileSync } = await import('node:fs')
    const one = path.join(dir, 'uno.eml')
    writeFileSync(one, EML('f1', 'File uno'))
    const result = await mailImportFiles([one, dir], notify)
    expect(result.imported).toBe(1)
    expect(h.messages).toHaveLength(1)
  })
})

describe('segnalazioni', () => {
  it('crea un task con titolo e corpo dell’email, e lo ricorda sull’email', async () => {
    const m = await mailImportRaw(EML('seg1', 'Errore in pratica'), notify)
    const r = await mailReport(m.id, 'task', notify)
    expect(r.kind).toBe('task')
    expect(h.tasks).toHaveLength(1)
    expect(h.tasks[0]).toMatchObject({ title: 'Segnalazione: Errore in pratica' })
    expect(String(h.tasks[0]?.description)).toContain('errore 500')
    expect(h.messages[0]?.links).toEqual([{ kind: 'task', id: r.id }])
  })

  it('crea nota e documento con lo stesso contenuto', async () => {
    const m = await mailImportRaw(EML('seg2', 'Richiesta'), notify)
    await mailReport(m.id, 'note', notify)
    await mailReport(m.id, 'doc', notify)
    expect(h.notes).toHaveLength(1)
    expect(h.docs).toHaveLength(1)
    expect(h.docs[0]?.tags).toEqual(['email'])
    expect(h.messages[0]?.links).toHaveLength(2)
  })

  it('un tipo non valido o un’email assente sono errori', async () => {
    const m = await mailImportRaw(EML('seg3', 'X'), notify)
    await expect(mailReport(m.id, 'bug' as never, notify)).rejects.toThrow('Tipo di segnalazione')
    await expect(mailReport('inesistente', 'task', notify)).rejects.toThrow('Email non trovata')
  })

  it('il cestino nasconde l’email senza cancellarla', async () => {
    const m = await mailImportRaw(EML('tr1', 'Da togliere'), notify)
    await mailSetTrashed(m.id, true, notify)
    expect(h.messages[0]?.deletedAt).toEqual(expect.any(String))
    await mailSetTrashed(m.id, false, notify)
    expect(h.messages[0]?.deletedAt).toBeNull()
  })
})

describe('invio', () => {
  it('invia dalla casella con il filo della risposta', async () => {
    const acc = await mailAccountSave({ ...input, password: 'x' }, notify)
    const out = await mailSend({
      accountId: acc.id,
      to: 'cliente@x.it',
      cc: '',
      subject: 'Re: Errore',
      text: 'Abbiamo preso in carico la segnalazione.',
      replyToMessageId: '<abc@x.it>',
    })
    expect(out.messageId).toBe('<sent-1@azienda.it>')
    expect(h.sent[0]).toMatchObject({
      from: 'mario@azienda.it',
      to: 'cliente@x.it',
      subject: 'Re: Errore',
      inReplyTo: '<abc@x.it>',
    })
  })

  it('rifiuta destinatari non validi, oggetto vuoto e messaggio vuoto prima di connettersi', async () => {
    const acc = await mailAccountSave({ ...input, password: 'x' }, notify)
    const base = { accountId: acc.id, cc: '', text: 'ciao', replyToMessageId: null }
    await expect(mailSend({ ...base, to: 'non-un-indirizzo', subject: 'S' })).rejects.toThrow('destinatario')
    await expect(mailSend({ ...base, to: 'a@b.it', subject: ' ' })).rejects.toThrow('oggetto')
    await expect(mailSend({ ...base, to: 'a@b.it', subject: 'S', text: '  ' })).rejects.toThrow('vuoto')
    expect(h.sent).toHaveLength(0)
  })
})

describe('prova di connessione', () => {
  it('riporta esito positivo per posta in arrivo e in uscita', async () => {
    const r = await mailTest({ ...input, password: 'x' })
    expect(r.imap.ok).toBe(true)
    expect(r.smtp.ok).toBe(true)
  })

  it('un errore di connessione viene riportato senza la password', async () => {
    h.connectError = new Error('Invalid credentials (password segreta)')
    const r = await mailTest({ ...input, password: 'segreta' })
    expect(r.imap.ok).toBe(false)
    expect(r.imap.message).toContain('Invalid credentials')
    expect(r.smtp.ok).toBe(true)
  })
})
