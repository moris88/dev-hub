import {
  anchorOf,
  groupThreads,
  mapPrDetail,
  mapPrFile,
  mapReviewComment,
  orphanThreads,
  parsePatch,
  parseReviewInput,
  reviewRequestBody,
  threadsFor,
} from '@shared/pr-review'
import { describe, expect, it } from 'vitest'

const PATCH = [
  '@@ -1,3 +1,4 @@',
  ' uno',
  '-due',
  '+DUE',
  '+due-bis',
  ' tre',
  '\\ No newline at end of file',
].join('\n')

describe('review PR: diff', () => {
  it('numera le righe vecchie e nuove e riconosce i tipi', () => {
    const lines = parsePatch(PATCH)
    expect(lines.map((l) => [l.kind, l.oldLine, l.newLine])).toEqual([
      ['hunk', null, null],
      ['ctx', 1, 1],
      ['del', 2, null],
      ['add', null, 2],
      ['add', null, 3],
      ['ctx', 3, 4],
      ['note', null, null],
    ])
  })
  it('più blocchi ripartono dai numeri indicati', () => {
    const lines = parsePatch('@@ -1 +1 @@\n-a\n+b\n@@ -10,2 +10,2 @@\n x\n-y\n+z')
    expect(lines.filter((l) => l.kind === 'add').map((l) => l.newLine)).toEqual([1, 11])
    expect(lines.find((l) => l.kind === 'del' && l.text === 'y')?.oldLine).toBe(11)
  })
  it('i commenti si ancorano a destra su aggiunte e contesto, a sinistra sulle eliminazioni', () => {
    const [, ctx, del, add, , , note] = parsePatch(PATCH)
    expect(anchorOf(ctx as never)).toEqual({ side: 'RIGHT', line: 1 })
    expect(anchorOf(del as never)).toEqual({ side: 'LEFT', line: 2 })
    expect(anchorOf(add as never)).toEqual({ side: 'RIGHT', line: 2 })
    expect(anchorOf(note as never)).toBeNull()
  })
})

describe('review PR: dati di GitHub', () => {
  it('mappa file, commenti e dettaglio anche con campi mancanti', () => {
    expect(
      mapPrFile({ filename: 'a.ts', status: 'changed', additions: 2, deletions: 1, patch: PATCH }),
    ).toMatchObject({
      path: 'a.ts',
      status: 'modified',
      patch: PATCH,
    })
    expect(mapPrFile({ filename: 'img.png', status: 'added' }).patch).toBeNull()
    expect(
      mapReviewComment({ id: 3, user: { login: 'm' }, body: 'x', path: 'a.ts', line: null, side: 'LEFT' }),
    ).toMatchObject({
      author: 'm',
      line: null,
      side: 'LEFT',
      inReplyTo: null,
    })
    const d = mapPrDetail(
      {
        number: 7,
        title: 'T',
        merged_at: '2026-12-01',
        head: { ref: 'f', sha: 'abc' },
        base: { ref: 'main' },
      },
      [],
      [],
    )
    expect(d).toMatchObject({
      number: 7,
      state: 'merged',
      head: 'f',
      base: 'main',
      headSha: 'abc',
      author: 'sconosciuto',
    })
  })
  it('raggruppa le conversazioni e le trova per riga', () => {
    const c = (id: number, extra: object) =>
      mapReviewComment({
        id,
        user: { login: 'u' },
        body: `c${id}`,
        path: 'a.ts',
        line: 5,
        side: 'RIGHT',
        created_at: `2026-12-0${id}`,
        ...extra,
      })
    const threads = groupThreads([
      c(2, { in_reply_to_id: 1 }),
      c(1, {}),
      c(3, { line: null }),
      c(4, { in_reply_to_id: 2 }),
    ])
    expect(threads).toHaveLength(2)
    const t = threadsFor(threads, 'a.ts', 'RIGHT', 5)
    expect(t).toHaveLength(1)
    expect(t[0]?.replies.map((r) => r.id)).toEqual([2, 4])
    expect(orphanThreads(threads, 'a.ts').map((x) => x.root.id)).toEqual([3])
    expect(threadsFor(threads, 'b.ts', 'RIGHT', 5)).toEqual([])
  })
})

describe('review PR: invio', () => {
  const comment = { path: 'a.ts', line: 3, side: 'RIGHT', body: ' meglio un nome più chiaro ' }
  it('valida evento, testo e commenti', () => {
    const ok = parseReviewInput({ number: 4, event: 'COMMENT', body: '', comments: [comment] })
    expect(ok.comments[0]).toEqual({
      path: 'a.ts',
      line: 3,
      side: 'RIGHT',
      body: 'meglio un nome più chiaro',
    })
    expect(parseReviewInput({ number: 4, event: 'APPROVE' })).toEqual({
      number: 4,
      event: 'APPROVE',
      body: '',
      comments: [],
    })
    expect(() => parseReviewInput({ number: 4, event: 'COMMENT' })).toThrow(/riepilogo/)
    expect(() => parseReviewInput({ number: 4, event: 'REQUEST_CHANGES', body: ' ' })).toThrow(
      /richiedere modifiche/,
    )
    expect(() => parseReviewInput({ number: 4, event: 'BOH', body: 'x' })).toThrow(/commentare/)
    expect(() => parseReviewInput({ number: 0, event: 'APPROVE' })).toThrow(/non valida/)
    expect(() =>
      parseReviewInput({ number: 4, event: 'COMMENT', comments: [{ path: 'a', line: 0, body: 'x' }] }),
    ).toThrow(/non è valido/)
    expect(() =>
      parseReviewInput({ number: 4, event: 'COMMENT', comments: Array.from({ length: 101 }, () => comment) }),
    ).toThrow(/Al massimo/)
  })
  it('il corpo per GitHub ha commit, evento e commenti sulle righe', () => {
    const input = parseReviewInput({
      number: 4,
      event: 'REQUEST_CHANGES',
      body: 'Rivedi',
      comments: [comment],
    })
    expect(reviewRequestBody(input, 'abc123')).toEqual({
      commit_id: 'abc123',
      event: 'REQUEST_CHANGES',
      body: 'Rivedi',
      comments: [{ path: 'a.ts', line: 3, side: 'RIGHT', body: 'meglio un nome più chiaro' }],
    })
    expect(reviewRequestBody(parseReviewInput({ number: 4, event: 'APPROVE' }), '')).toEqual({
      event: 'APPROVE',
    })
  })
})
