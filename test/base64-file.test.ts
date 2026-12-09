import { detectMime, extForMime, parseBase64Input } from '@shared/base64-file'
import { describe, expect, it } from 'vitest'

describe('base64 e file', () => {
  it('riconosce il tipo dai primi byte', () => {
    expect(detectMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1]))?.ext).toBe('png')
    expect(detectMime(new Uint8Array([0x25, 0x50, 0x44, 0x46]))?.mime).toBe('application/pdf')
    expect(detectMime(new Uint8Array([1, 2, 3]))).toBeNull()
    expect(extForMime('image/svg+xml')).toBe('svg')
    expect(extForMime('x/y')).toBe('bin')
  })

  it('legge data URL, URL-safe e testo con a capo', () => {
    expect(parseBase64Input('data:image/png;base64,iVBO\nRw==')).toEqual({
      ok: true,
      mime: 'image/png',
      data: 'iVBORw==',
    })
    expect(parseBase64Input('ab-_')).toEqual({
      ok: true,
      mime: null,
      data: 'ab+/',
    })
    expect(parseBase64Input('abc')).toEqual({
      ok: true,
      mime: null,
      data: 'abc=',
    })
  })

  it('rifiuta input non validi', () => {
    expect(parseBase64Input('').ok).toBe(false)
    expect(parseBase64Input('ciao!').ok).toBe(false)
    expect(parseBase64Input('data:text/plain,ciao').ok).toBe(false)
    expect(parseBase64Input('abcde').ok).toBe(false)
  })
})
