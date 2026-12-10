import { describe, expect, it } from 'vitest'
import { ideAiPrompt, parseIdeAiRequest, parseIdeEdit } from '../src/shared/ide-ai'

const base = { root: 'C:/p', path: 'src/a.ts', content: 'x', request: 'rinomina', engine: 'api' }

describe('ide-ai', () => {
  it('valida la richiesta', () => {
    expect(parseIdeAiRequest(base).engine).toBe('api')
    expect(parseIdeAiRequest({ ...base, engine: 'claude-code' }).engine).toBe('claude-code')
    expect(parseIdeAiRequest({ ...base, engine: 'altro' }).engine).toBe('api')
    expect(() => parseIdeAiRequest({ ...base, request: '  ' })).toThrow('Scrivi cosa cambiare')
    expect(() => parseIdeAiRequest({ ...base, path: '' })).toThrow('Apri prima un file')
  })

  it('rifiuta i file riservati', () => {
    expect(() => parseIdeAiRequest({ ...base, path: '.env' })).toThrow('non si invia all’AI')
  })

  it('accetta solo il file intero e conserva gli a capo Windows', () => {
    expect(() => parseIdeEdit({ summary: 'x' }, 'a')).toThrow('non ha restituito')
    expect(() => parseIdeEdit({ content: ' ', summary: '' }, 'a')).toThrow('file vuoto')
    expect(parseIdeEdit({ content: 'a\nb', summary: ' ok ' }, 'x\r\ny')).toEqual({
      content: 'a\r\nb',
      summary: 'ok',
    })
  })

  it('il prompt contiene file, richiesta e contenuto', () => {
    const p = ideAiPrompt('src/a.ts', 'const a = 1', 'usa let')
    expect(p).toContain('src/a.ts')
    expect(p).toContain('usa let')
    expect(p).toContain('<file>\nconst a = 1\n</file>')
  })
})
