import { describe, expect, it } from 'vitest'
import { parseSlideDeck, parseSlideReview, SLIDE_FINDINGS_MAX, slideAiPrompt } from '../src/shared/slide-ai'
import { slideFileName } from '../src/shared/slides'

describe('shared/slide-ai', () => {
  it('converte le osservazioni: numero da 1 e 0 = intero file', () => {
    const r = parseSlideReview({
      summary: ' Buona struttura ',
      findings: [
        { slide: 2, level: 'warning', text: 'Troppo testo' },
        { slide: 0, level: 'info', text: 'Manca un titolo finale' },
      ],
    })
    expect(r.summary).toBe('Buona struttura')
    expect(r.findings).toEqual([
      { slide: 1, level: 'warning', text: 'Troppo testo' },
      { slide: -1, level: 'info', text: 'Manca un titolo finale' },
    ])
  })

  it('scarta osservazioni malformate e ripiega il livello', () => {
    const r = parseSlideReview({
      findings: [null, { slide: 1, level: 'grave', text: 'x' }, { slide: 1, level: 'error', text: '  ' }],
    })
    expect(r.findings).toEqual([{ slide: 0, level: 'info', text: 'x' }])
    expect(parseSlideReview(undefined)).toEqual({ summary: '', findings: [] })
  })

  it('limita il numero di osservazioni', () => {
    const many = Array.from({ length: SLIDE_FINDINGS_MAX + 10 }, (_, i) => ({
      slide: i + 1,
      level: 'info',
      text: `n${i}`,
    }))
    expect(parseSlideReview({ findings: many }).findings).toHaveLength(SLIDE_FINDINGS_MAX)
  })

  it('rifiuta una presentazione vuota e normalizza il file proposto', () => {
    expect(() => parseSlideDeck({ markdown: '   ' })).toThrow()
    expect(parseSlideDeck({ summary: 'ok', markdown: '# A\r\n---\r\n# B\n\n' })).toEqual({
      summary: 'ok',
      markdown: '# A\n---\n# B\n',
    })
  })

  it('usa il tool giusto per revisione e modifica/creazione', () => {
    expect(slideAiPrompt({ kind: 'review', markdown: '# A' }).tool).toBe('review')
    expect(slideAiPrompt({ kind: 'edit', markdown: '# A' }).tool).toBe('deck')
    expect(slideAiPrompt({ kind: 'create', topic: 'Lambda' }).prompt).toContain('Lambda')
    // La guida alla realizzazione va all'AI quando crea o modifica, non in revisione.
    expect(slideAiPrompt({ kind: 'create', topic: 'Lambda' }).system).toContain('<!-- notes -->')
    expect(slideAiPrompt({ kind: 'create', topic: 'Lambda' }).system).toContain('layout: cover')
    expect(slideAiPrompt({ kind: 'edit', markdown: '# A' }).system).toContain('Guida alla realizzazione')
    expect(slideAiPrompt({ kind: 'review', markdown: '# A' }).system).not.toContain(
      'Guida alla realizzazione',
    )
  })

  it('ricava il nome del file dall’argomento', () => {
    expect(slideFileName('Migrazione & Lambda: cosa cambia?')).toBe('migrazione-lambda-cosa-cambia.md')
    expect(slideFileName('à è ì')).toBe('a-e-i.md')
    expect(slideFileName('!!!')).toBe('presentazione.md')
  })
})
