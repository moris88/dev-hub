import { describe, expect, it } from 'vitest'
import { runLocalChecks } from '../src/shared/email/checks'
import { findPlaceholders } from '../src/shared/email/placeholders'
import { generatePrompt, reviewPrompt, revisePrompt } from '../src/shared/email/prompts'
import { buildMailto, markdownToPlainText, parseRecipients } from '../src/shared/email/text'
import { emailTitle } from '../src/shared/email/titles'
import { newEmail } from '../src/shared/factories'

const base = {
  mode: 'refine' as const,
  persona: 'dev',
  tone: 'formal',
  detail: 'brief',
  language: 'en',
  structure: 'bullets',
  keywords: 'scadenza',
  context: 'Ciao, puoi mandarmi il report?',
  draft: 'Ecco il report',
  instructions: '',
  extraPrompt: 'Firma come Maurizio',
}

describe('prompt delle email', () => {
  it('rifinisce la bozza con gli id tradotti in descrizioni per il modello', () => {
    const { prompt, system } = generatePrompt(base)
    expect(system).toMatch(/professional emails/)
    expect(prompt).toContain('<persona>a software developer</persona>')
    expect(prompt).toContain('<language>English</language>')
    expect(prompt).toContain('<draft>Ecco il report</draft>')
    expect(prompt).toContain('<additional_prompt>Firma come Maurizio</additional_prompt>')
    expect(prompt).toContain('placeholders')
    expect(prompt).not.toContain('<instructions>')
  })
  it('scrive da zero con le indicazioni', () => {
    const { prompt } = generatePrompt({ ...base, mode: 'write', draft: '', instructions: 'Conferma giovedì' })
    expect(prompt).toContain('<instructions>Conferma giovedì</instructions>')
    expect(prompt).toContain('from scratch')
    expect(prompt).not.toContain('<draft>')
  })
  it('modifica e revisione', () => {
    expect(revisePrompt({ result: 'Testo', instructions: 'Più breve', language: 'it' }).prompt).toContain(
      '<requested_changes>Più breve',
    )
    expect(
      reviewPrompt({ draft: 'x', subject: '', context: '', tone: 'formal', language: 'it' }).prompt,
    ).toContain('Do NOT rewrite')
  })
})

describe('controlli locali', () => {
  const good =
    'Buongiorno Mario,\nti scrivo per confermare la riunione di giovedì alle 15 in sala grande, come concordato ieri al telefono.\nCordiali saluti,\nMaurizio'
  it('una buona email non ha problemi', () => {
    expect(runLocalChecks({ subject: 'Conferma riunione di giovedì', body: good })).toEqual([])
  })
  it('segnala oggetto e struttura mancanti', () => {
    const ids = runLocalChecks({ subject: '', body: 'ok' }).map((i) => i.id)
    expect(ids).toEqual(
      expect.arrayContaining(['subject-missing', 'body-short', 'greeting-missing', 'closing-missing']),
    )
  })
  it('segnala segnaposto, dati in chiaro e termini da evitare', () => {
    const issues = runLocalChecks(
      { subject: 'Ciao', body: `${good}\nScrivimi a mario@example.it, [Nome] ASAP` },
      ['asap'],
    )
    const ids = issues.map((i) => i.id)
    expect(ids).toEqual(expect.arrayContaining(['placeholders', 'sensitive-EMAIL', 'forbidden-asap']))
  })
  it('trova i segnaposto ma non i link Markdown', () => {
    expect(findPlaceholders('Vedi [qui](http://x.it) e [Nome], {{data}}, [EMAIL_1]')).toEqual(
      expect.arrayContaining(['[Nome]', '{{data}}', '[EMAIL_1]']),
    )
    expect(findPlaceholders('Vedi [qui](http://x.it)')).toEqual([])
  })
})

describe('testo e invio', () => {
  it('Markdown in testo semplice', () => {
    expect(markdownToPlainText('## Titolo\n**ciao** [link](http://x.it)\n> citazione')).toBe(
      'Titolo\nciao link\ncitazione',
    )
  })
  it('destinatari senza doppioni', () => {
    expect(parseRecipients('a@x.it, b@x.it; a@x.it  c@x.it')).toEqual(['a@x.it', 'b@x.it', 'c@x.it'])
  })
  it('mailto con %20 e CRLF', () => {
    const url = buildMailto({ to: ['a@x.it'], cc: ['b@x.it'], subject: 'Ciao mondo', body: '**Riga**\nDue' })
    expect(url.startsWith('mailto:a@x.it?subject=Ciao%20mondo&body=')).toBe(true)
    expect(url).toContain('Riga%0D%0ADue')
    expect(url).toContain('cc=b%40x.it')
  })
  it('titolo con ripiego', () => {
    expect(emailTitle(newEmail({ title: 'Mio' }))).toBe('Mio')
    expect(emailTitle(newEmail({ subject: 'Oggetto' }))).toBe('Oggetto')
    expect(emailTitle(newEmail({ draft: 'Testo della bozza' }))).toBe('Testo della bozza')
    expect(emailTitle(newEmail())).toBe('Email senza titolo')
  })
})
