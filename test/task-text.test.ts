import { buildTaskTextPrompt, parseTaskText, parseTaskTextInput } from '@shared/task-text'
import { describe, expect, it } from 'vitest'

describe('riscrittura testi del task', () => {
  it('accetta un input valido e taglia i testi lunghi', () => {
    const input = parseTaskTextInput({
      kind: 'title',
      title: '  Titolo  ',
      description: 'd',
      current: 'x',
    })
    expect(input).toEqual({
      kind: 'title',
      title: 'Titolo',
      description: 'd',
      current: 'x',
    })
  })

  it('rifiuta tipo sconosciuto, titolo o testo vuoti', () => {
    expect(() => parseTaskTextInput({ kind: 'other', title: 't', current: 'x' })).toThrow()
    expect(() => parseTaskTextInput({ kind: 'title', title: '', current: 'x' })).toThrow()
    expect(() => parseTaskTextInput({ kind: 'subtask', title: 't', current: '  ' })).toThrow()
  })

  it('il prompt include contesto e testo attuale, la descrizione solo per titolo e sottotask', () => {
    const base = {
      title: 'Login',
      description: 'Dettagli',
      current: 'fai login',
    }
    const sub = buildTaskTextPrompt({ kind: 'subtask', ...base })
    expect(sub).toContain('Descrizione del task:')
    expect(sub).toContain('<testo_attuale>\nfai login')
    const desc = buildTaskTextPrompt({ kind: 'description', ...base })
    expect(desc).not.toContain('Descrizione del task:')
  })

  it('titolo e sottotask diventano una sola riga senza virgolette', () => {
    expect(parseTaskText('title', { text: '  «Implementa\n il login»  ' })).toBe('Implementa il login')
    expect(parseTaskText('subtask', { text: '"Scrivi i test"' })).toBe('Scrivi i test')
  })

  it('la descrizione conserva le righe e rifiuta una risposta vuota', () => {
    expect(parseTaskText('description', { text: '## Obiettivo\n\nTesto' })).toBe('## Obiettivo\n\nTesto')
    expect(() => parseTaskText('title', { text: '' })).toThrow('L’AI non ha restituito un testo. Riprova.')
    expect(() => parseTaskText('title', 'non un oggetto')).toThrow()
  })
})
