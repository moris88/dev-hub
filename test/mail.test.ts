import {
  linkedLabel,
  MAIL_PRESETS,
  type MailAccountInput,
  messageSubject,
  normalizeMailAccount,
  normalizeMailMessage,
  reportBody,
  reportTitle,
  validateMailAccountInput,
} from '@shared/mail'
import type { MailMessage } from '@shared/types'
import { describe, expect, it } from 'vitest'

const valid: MailAccountInput = {
  name: 'Lavoro',
  imapHost: 'imap.zoho.com',
  imapPort: 993,
  imapSecurity: 'ssl',
  smtpHost: 'smtp.zoho.com',
  smtpPort: 465,
  smtpSecurity: 'ssl',
  user: 'mario@azienda.it',
}

const message = (over: Partial<MailMessage> = {}): MailMessage =>
  normalizeMailMessage({
    id: 'm1',
    source: 'import',
    messageId: '<a@b>',
    from: 'Cliente <cliente@x.it>',
    to: 'io@azienda.it',
    subject: 'Il portale non salva',
    date: '2026-12-01T10:00:00.000Z',
    text: 'Quando salvo la pratica compare un errore 500.',
    createdAt: '2026-12-01T10:05:00.000Z',
    updatedAt: '2026-12-01T10:05:00.000Z',
    ...over,
  })

describe('validazione della casella', () => {
  it('accetta una configurazione corretta', () => {
    expect(validateMailAccountInput(valid)).toBeNull()
  })

  it('segnala ogni campo non valido con un messaggio in italiano', () => {
    expect(validateMailAccountInput({ ...valid, name: '  ' })).toContain('nome')
    expect(validateMailAccountInput({ ...valid, imapHost: 'imap zoho' })).toContain('IMAP')
    expect(validateMailAccountInput({ ...valid, smtpHost: '' })).toContain('SMTP')
    expect(validateMailAccountInput({ ...valid, imapPort: 0 })).toContain('Porta IMAP')
    expect(validateMailAccountInput({ ...valid, smtpPort: 70000 })).toContain('Porta SMTP')
    expect(validateMailAccountInput({ ...valid, smtpPort: 465.5 })).toContain('Porta SMTP')
    expect(validateMailAccountInput({ ...valid, imapSecurity: 'tls' as never })).toContain('Sicurezza IMAP')
    expect(validateMailAccountInput({ ...valid, user: 'due parole' })).toContain('utente')
  })

  it('rifiuta un identificativo che non rispetta il formato dei file', () => {
    expect(validateMailAccountInput({ ...valid, id: '../evil' })).toContain('Identificativo')
  })
})

describe('presets', () => {
  it('Zoho, Gmail e Outlook hanno parametri completi e porte coerenti con la sicurezza', () => {
    for (const p of MAIL_PRESETS.filter((x) => x.id !== 'custom')) {
      expect(p.imapHost).toMatch(/\./)
      expect(p.smtpHost).toMatch(/\./)
      expect(p.imapPort).toBe(993)
      expect([465, 587]).toContain(p.smtpPort)
      expect(validateMailAccountInput({ ...valid, ...p, name: p.label, user: 'a@b.it' })).toBeNull()
    }
  })

  it('il preset Zoho punta ai server di account personale, con la nota per quelli organizzativi', () => {
    const zoho = MAIL_PRESETS.find((p) => p.id === 'zoho')
    expect(zoho?.imapHost).toBe('imap.zoho.com')
    expect(zoho?.note).toContain('imappro.zoho.com')
  })
})

describe('normalizzazione', () => {
  it('ripara una casella incompleta con valori di default', () => {
    const a = normalizeMailAccount({
      id: 'a1',
      name: 'x',
      imapPort: 'nope' as never,
      imapSecurity: 'boh' as never,
    })
    expect(a.imapPort).toBe(993)
    expect(a.imapSecurity).toBe('ssl')
    expect(a.lastFetchAt).toBeNull()
  })

  it('scarta link non validi e tronca il testo oltre il limite', () => {
    const m = normalizeMailMessage({
      id: 'x',
      links: [{ kind: 'task', id: 't1' }, { kind: 'zzz', id: 'a' } as never, { kind: 'note', id: '../bad' }],
      text: 'a'.repeat(600_000),
      date: 'non è una data',
    })
    expect(m.links).toEqual([{ kind: 'task', id: 't1' }])
    expect(m.text.length).toBe(500_000)
    expect(m.date).toBeNull()
  })
})

describe('testi delle segnalazioni', () => {
  it('titolo e corpo contengono mittente, oggetto, data e testo', () => {
    const m = message()
    expect(reportTitle(m)).toBe('Segnalazione: Il portale non salva')
    const body = reportBody(m)
    expect(body).toContain('Da: Cliente <cliente@x.it>')
    expect(body).toContain('Oggetto: Il portale non salva')
    expect(body).toContain('errore 500')
  })

  it('senza oggetto e senza corpo usa segnaposti chiari', () => {
    const m = message({ subject: '  ', text: '' })
    expect(messageSubject(m)).toBe('(senza oggetto)')
    expect(reportBody(m)).toContain('(corpo vuoto)')
  })

  it('segna le email già segnalate', () => {
    expect(linkedLabel(message())).toBe('')
    expect(
      linkedLabel(
        message({
          links: [
            { kind: 'task', id: 't1' },
            { kind: 'doc', id: 'd1' },
          ],
        }),
      ),
    ).toBe('Segnalata: Task, Documento')
  })
})
