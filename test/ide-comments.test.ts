import { describe, expect, it } from 'vitest'
import {
  COMMENT_TAGS,
  type CommentItem,
  commentIssueBody,
  commentIssueTitle,
  groupComments,
  parseCommentLine,
} from '../src/shared/ide-comments'

describe('riconoscimento dei commenti marcati', () => {
  it('legge marcatore e testo nei commenti di linguaggi diversi', () => {
    expect(parseCommentLine('  // TODO: gestire il caso vuoto')).toEqual({
      tag: 'TODO',
      text: 'gestire il caso vuoto',
    })
    expect(parseCommentLine('# FIXME  pulire il cache')).toEqual({
      tag: 'FIXME',
      text: 'pulire il cache',
    })
    expect(parseCommentLine(' * BUG: somma errata')).toEqual({
      tag: 'BUG',
      text: 'somma errata',
    })
    expect(parseCommentLine('<!-- NOTE: non togliere -->')).toEqual({
      tag: 'NOTE',
      text: 'non togliere',
    })
    expect(parseCommentLine('/* HACK finché non c’è l’API */')).toEqual({
      tag: 'HACK',
      text: 'finché non c’è l’API',
    })
  })

  it('ignora il testo che non è un commento marcato', () => {
    expect(parseCommentLine('const todo = 1')).toBeNull()
    expect(parseCommentLine('// ricordati di scrivere i test')).toBeNull()
  })
})

describe('gruppi e testi della issue', () => {
  const item = (tag: CommentItem['tag'], path: string, line: number, text = 'x'): CommentItem => ({
    path,
    line,
    tag,
    text,
    source: `// ${tag} ${text}`,
  })

  it('raggruppa nell’ordine dei marcatori e salta i gruppi vuoti', () => {
    const groups = groupComments([item('NOTE', 'a.ts', 1), item('TODO', 'b.ts', 2), item('TODO', 'a.ts', 9)])
    expect(groups.map((g) => g.tag)).toEqual(['TODO', 'NOTE'])
    expect(groups[0]?.items.map((i) => i.path)).toEqual(['b.ts', 'a.ts'])
    expect(COMMENT_TAGS).toContain('FIXME')
  })

  it('titolo e corpo della issue partono dal commento', () => {
    const c = item('TODO', 'src/a.ts', 12, 'gestire il caso vuoto')
    expect(commentIssueTitle(c)).toBe('[TODO] gestire il caso vuoto')
    expect(commentIssueTitle({ ...c, text: '' })).toBe('[TODO] Commento in src/a.ts')
    expect(commentIssueBody(c)).toContain('`src/a.ts`, riga 12')
    expect(commentIssueBody(c)).toContain('// TODO gestire il caso vuoto')
  })

  it('il titolo non supera 200 caratteri', () => {
    const c = item('TODO', 'a.ts', 1, 'x'.repeat(500))
    expect(commentIssueTitle(c).length).toBe(200)
  })
})
