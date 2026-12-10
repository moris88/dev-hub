// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { JSON_HIDE_FROM, JsonInput } from '../src/renderer/src/modules/tools/JsonInput'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('JsonInput', () => {
  it('passa subito un testo piccolo', () => {
    const onText = vi.fn()
    render(<JsonInput onText={onText} onPending={() => {}} />)
    fireEvent.change(screen.getByLabelText('JSON'), { target: { value: '{"a":1}' } })
    expect(onText).toHaveBeenLastCalledWith('{"a":1}')
  })

  it('aspetta una pausa per un testo grande', () => {
    vi.useFakeTimers()
    const onText = vi.fn()
    const onPending = vi.fn()
    render(<JsonInput onText={onText} onPending={onPending} />)
    const big = `[${'1,'.repeat(40_000)}1]`
    fireEvent.change(screen.getByLabelText('JSON'), { target: { value: big } })
    expect(onText).not.toHaveBeenCalled()
    expect(onPending).toHaveBeenLastCalledWith(true)
    act(() => vi.advanceTimersByTime(500))
    expect(onText).toHaveBeenLastCalledWith(big)
    expect(onPending).toHaveBeenLastCalledWith(false)
  })

  it('un incollato enorme non entra nella casella', () => {
    const onText = vi.fn()
    render(<JsonInput onText={onText} onPending={() => {}} />)
    const huge = 'x'.repeat(JSON_HIDE_FROM + 1)
    const area = screen.getByLabelText('JSON') as HTMLTextAreaElement
    fireEvent.paste(area, { clipboardData: { getData: () => huge } })
    expect(onText).toHaveBeenLastCalledWith(huge)
    expect(area.value).toBe('')
    expect(screen.getByText(/milioni di caratteri caricato/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Svuota/ }))
    expect(onText).toHaveBeenLastCalledWith('')
    expect(screen.queryByText(/caricato/)).toBeNull()
  })
})
