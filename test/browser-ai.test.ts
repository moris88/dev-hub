import {
  browserAiPrompt,
  cleanPageText,
  parseBrowserAiRequest,
  summaryDocContent,
  summaryDocTitle,
} from '@shared/browser-ai'
import { describe, expect, it } from 'vitest'

describe('cleanPageText', () => {
  it('compatta spazi e righe vuote', () => {
    expect(cleanPageText('  a \t b \r\n\n\n\n c  ').text).toBe('a b\n\nc')
  })
  it('tronca oltre il massimo', () => {
    expect(cleanPageText('abcdef', 3)).toEqual({
      text: 'abc',
      truncated: true,
    })
  })
})

describe('parseBrowserAiRequest', () => {
  it('rifiuta operazioni sconosciute e domande vuote', () => {
    expect(() => parseBrowserAiRequest({ tabId: 't', kind: 'x' })).toThrow()
    expect(() => parseBrowserAiRequest({ tabId: 't', kind: 'ask', question: ' ' })).toThrow()
    expect(() => parseBrowserAiRequest({ kind: 'summarize' })).toThrow()
  })
  it('scarta voci della cronologia non valide', () => {
    const r = parseBrowserAiRequest({
      tabId: 't',
      kind: 'ask',
      question: 'q',
      history: [{ role: 'user', text: 'a' }, { role: 'system', text: 'x' }, 5],
    })
    expect(r.history).toEqual([{ role: 'user', text: 'a' }])
  })
})

describe('browserAiPrompt', () => {
  const base = {
    title: 'T',
    url: 'https://x.dev',
    page: 'PAGINA',
    truncated: false,
    history: [],
  }
  it('mette la pagina nel primo messaggio', () => {
    const { messages } = browserAiPrompt({
      ...base,
      kind: 'ask',
      question: 'Come?',
    })
    expect(messages).toHaveLength(1)
    expect(messages[0].text).toContain('PAGINA')
    expect(messages[0].text).toContain('Come?')
  })
  it('con la cronologia la pagina resta in testa e la domanda in fondo', () => {
    const { messages } = browserAiPrompt({
      ...base,
      kind: 'ask',
      question: 'Seconda',
      history: [
        { role: 'user', text: 'Prima' },
        { role: 'assistant', text: 'Risposta' },
      ],
    })
    expect(messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user'])
    expect(messages[0].text).toContain('PAGINA')
    expect(messages[2].text).toBe('Seconda')
  })
  it('il riassunto ignora la cronologia', () => {
    const { messages } = browserAiPrompt({
      ...base,
      kind: 'summarize',
      question: '',
      history: [{ role: 'user', text: 'Prima' }],
    })
    expect(messages).toHaveLength(1)
  })
})

describe('documento del riassunto', () => {
  it('usa il dominio se manca il titolo', () => {
    expect(summaryDocTitle('', 'https://react.dev/learn')).toBe('Riassunto: react.dev')
    expect(summaryDocContent('https://a.dev', ' Testo ')).toBe('Fonte: <https://a.dev>\n\nTesto\n')
  })
})
