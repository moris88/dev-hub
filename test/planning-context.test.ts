import { contextPrompt, parseContext } from '@shared/planning/context'
import { newSession } from '@shared/planning/machine'
import { MAX_CONTEXT_CHARS } from '@shared/planning/paths'
import { requirementsText } from '@shared/planning/prompts'
import { describe, expect, it } from 'vitest'

describe('Planning: passo Contesto', () => {
  it('accetta solo un contenuto utilizzabile', () => {
    expect(() => parseContext({})).toThrow(/non ha scritto CONTEXT.md/)
    expect(() => parseContext({ content: '   ' })).toThrow(/riprova/)
    expect(parseContext({ content: '  # Progetto  ' })).toBe('# Progetto\n')
  })

  it('tronca il contenuto oltre il limite', () => {
    const long = parseContext({ content: 'a'.repeat(MAX_CONTEXT_CHARS + 500) })
    expect(long.length).toBe(MAX_CONTEXT_CHARS + 1)
  })

  it('il prompt contiene file di configurazione ed elenco dei file', () => {
    const s = newSession('create', 'e', new Date())
    const prompt = contextPrompt(s, ['src/a.ts'], [{ path: 'package.json', content: '{}' }])
    expect(prompt).toContain('<file path="package.json">')
    expect(prompt).toContain('<elenco-file>\nsrc/a.ts\n</elenco-file>')
  })

  it('CONTEXT.md entra nei prompt delle fasi successive', () => {
    const s = { ...newSession('modify', 'f', new Date()), contextDoc: '# Architettura' }
    expect(requirementsText(s)).toContain('Contesto del progetto (CONTEXT.md):\n# Architettura')
    expect(requirementsText(newSession('modify', 'g', new Date()))).not.toContain('CONTEXT.md')
  })
})
