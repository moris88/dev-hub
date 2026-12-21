import { describe, expect, it } from 'vitest'
import { deckTitle, slideAtLine, splitSlides } from '../src/shared/slides'

describe('shared/slides', () => {
  it('divide le slide alla riga ---', () => {
    const slides = splitSlides('# Uno\n\ntesto\n\n---\n\n# Due\n\naltro')
    expect(slides.map((s) => s.markdown)).toEqual(['# Uno\n\ntesto', '# Due\n\naltro'])
    expect(slides.map((s) => s.index)).toEqual([0, 1])
    expect(slides[1]?.startLine).toBe(5)
  })

  it('non spezza su --- dentro un blocco di codice', () => {
    const slides = splitSlides('# A\n\n```md\n---\nnon è una slide\n```\n\n---\n\n# B')
    expect(slides).toHaveLength(2)
    expect(slides[0]?.markdown).toContain('non è una slide')
  })

  it('estrae le note del relatore dopo il marcatore', () => {
    const slides = splitSlides(
      '# Titolo\n\nCorpo\n<!-- notes -->\nRicorda il dato\nsecondo punto\n---\n# Dopo',
    )
    expect(slides[0]?.markdown).toBe('# Titolo\n\nCorpo')
    expect(slides[0]?.notes).toBe('Ricorda il dato\nsecondo punto')
    expect(slides[1]?.notes).toBe('')
  })

  it('ignora il front matter iniziale', () => {
    const slides = splitSlides('---\ntitle: Demo\nauthor: Team\n---\n# Prima\n---\n# Seconda')
    expect(slides).toHaveLength(2)
    expect(slides[0]?.markdown).toBe('# Prima')
    expect(slides[0]?.startLine).toBe(4)
  })

  it('non prende per front matter un --- seguito da testo qualsiasi', () => {
    const slides = splitSlides('---\nquesto non è yaml\n---\n# X')
    // Il primo --- è un separatore (il testo non è front matter): restano due slide.
    expect(slides.map((s) => s.markdown)).toEqual(['questo non è yaml', '# X'])
  })

  it('gestisce CRLF, slide vuote e file vuoto', () => {
    expect(splitSlides('# A\r\n---\r\n\r\n---\r\n# B')).toHaveLength(2)
    expect(splitSlides('')).toEqual([])
    expect(splitSlides('---\n---\n')).toEqual([])
  })

  it('trova la slide dal numero di riga del cursore', () => {
    const slides = splitSlides('# A\n---\n# B\n---\n# C')
    expect(slideAtLine(slides, 0)).toBe(0)
    expect(slideAtLine(slides, 2)).toBe(1)
    expect(slideAtLine(slides, 4)).toBe(2)
  })

  it('ricava il titolo dal primo titolo o dal nome', () => {
    expect(deckTitle('testo\n## Il piano  ##\n', 'x.md')).toBe('Il piano')
    expect(deckTitle('nessun titolo', 'x.md')).toBe('x.md')
  })
})

describe('shared/slides: sintassi Slidev', () => {
  it('usa i commenti HTML come note e lascia intatto il codice', () => {
    const slides = splitSlides('# A\n<!--\n*⏱ 30 s*\nDi ciao\n-->\n\n```html\n<!-- resta -->\n```')
    expect(slides[0]?.markdown).toBe('# A\n\n```html\n<!-- resta -->\n```')
    expect(slides[0]?.notes).toBe('*⏱ 30 s*\nDi ciao')
  })

  it('applica il layout del deck alla prima slide e quello di frontmatter alle successive', () => {
    const slides = splitSlides(
      '---\nlayout: cover\ntitle: X\n---\n# Copertina\n---\nlayout: center\n---\n# Centro\n---\n# Normale',
    )
    expect(slides.map((s) => s.layout)).toEqual(['cover', 'center', null])
    expect(slides.map((s) => s.markdown)).toEqual(['# Copertina', '# Centro', '# Normale'])
  })

  it('non confonde una slide di testo con un frontmatter', () => {
    const slides = splitSlides('# A\n---\nObiettivo: capire il loop\n---\n# B')
    expect(slides).toHaveLength(3)
    expect(slides[1]?.markdown).toBe('Obiettivo: capire il loop')
  })
})
