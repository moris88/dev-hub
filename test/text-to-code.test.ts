import { describe, expect, it } from 'vitest'
import { codePrompt, parseGenerated, sqlPrompt } from '../src/shared/text-to-code'

describe('testo → SQL e codice', () => {
  it('prompt con dialetto e schema, mai dati', () => {
    const p = sqlPrompt({
      prompt: 'clienti di Roma',
      dialect: 'postgres',
      schema: [{ name: 'clienti', columns: [{ name: 'citta', type: 'text' }] }],
    })
    expect(p).toContain('PostgreSQL')
    expect(p).toContain('clienti(citta text)')
    expect(codePrompt({ prompt: 'somma', current: '' })).toBe('Richiesta: somma')
  })
  it('legge la risposta e toglie il blocco di codice', () => {
    expect(parseGenerated({ sql: '```sql\nSELECT 1;\n```', notes: ['ok', 2] }, 'sql')).toEqual({
      text: 'SELECT 1;',
      notes: ['ok'],
    })
    expect(() => parseGenerated({ code: ' ' }, 'code')).toThrow()
  })
})

import { snippetTimeoutMs, timeoutLabel } from '../src/shared/snippets'

describe('limite di tempo degli snippet', () => {
  it('accetta solo i valori previsti', () => {
    expect(snippetTimeoutMs(300)).toBe(300_000)
    expect(snippetTimeoutMs('0')).toBe(0)
    expect(snippetTimeoutMs(7)).toBe(30_000)
    expect(snippetTimeoutMs('x')).toBe(30_000)
    expect(timeoutLabel(0)).toBe('Nessun limite')
    expect(timeoutLabel(900)).toBe('15 min')
  })
})
