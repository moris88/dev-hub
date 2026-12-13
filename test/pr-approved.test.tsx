// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { usePrApproved } from '../src/renderer/src/modules/git/usePrApproved'

describe('usePrApproved', () => {
  beforeEach(() => localStorage.clear())

  it('spunte per file, salvate per PR e ricordate al ricaricamento', () => {
    const { result, unmount } = renderHook(() => usePrApproved('repo-1', 7))
    act(() => result.current.toggle('src/a.ts'))
    act(() => result.current.toggle('src/b.ts'))
    act(() => result.current.toggle('src/a.ts'))
    expect([...result.current.approved]).toEqual(['src/b.ts'])
    unmount()

    const again = renderHook(() => usePrApproved('repo-1', 7))
    expect([...again.result.current.approved]).toEqual(['src/b.ts'])
    // un'altra PR parte da zero
    const other = renderHook(() => usePrApproved('repo-1', 8))
    expect(other.result.current.approved.size).toBe(0)
  })

  it('ignora dati corrotti nel localStorage', () => {
    localStorage.setItem('devhub.git.pr-approved.repo-1.9', '{non json')
    const { result } = renderHook(() => usePrApproved('repo-1', 9))
    expect(result.current.approved.size).toBe(0)
  })
})
