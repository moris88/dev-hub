// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GoogleEventBlock } from '../src/renderer/src/modules/planner/GoogleEventBlock'
import type { CalendarEvent } from '../src/shared/planner/scheduler'

const event: CalendarEvent = {
  id: 'gcal-x-1',
  title: 'Allineamento',
  start: '2026-12-09T09:00:00',
  end: '2026-12-09T10:00:00',
  type: 'MEETING',
  source: 'manual',
  origin: 'google',
}

describe('GoogleEventBlock', () => {
  afterEach(cleanup)

  it('ha solo il pulsante Meeting, che passa l\u2019evento intero', () => {
    const onCopy = vi.fn()
    render(<GoogleEventBlock event={event} style={{}} copied={false} readOnly={false} onCopy={onCopy} />)
    expect(screen.getAllByRole('button')).toHaveLength(1)
    expect(screen.getByRole('button', { name: /meeting/i })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Crea un meeting da «Allineamento»' }))
    expect(onCopy).toHaveBeenCalledWith(event)
  })

  it('niente copia se è già nel Planner o la settimana è in sola lettura', () => {
    const { rerender } = render(
      <GoogleEventBlock event={event} style={{}} copied readOnly={false} onCopy={() => undefined} />,
    )
    expect(screen.getByText(/nel planner/i)).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
    rerender(<GoogleEventBlock event={event} style={{}} copied={false} readOnly onCopy={() => undefined} />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})
