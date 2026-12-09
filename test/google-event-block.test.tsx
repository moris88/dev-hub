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

  it('copia solo come Meeting o Emergenza', () => {
    const onCopy = vi.fn()
    render(<GoogleEventBlock event={event} style={{}} copied={false} readOnly={false} onCopy={onCopy} />)
    fireEvent.click(screen.getByRole('button', { name: 'Copia «Allineamento» nel Planner' }))
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Meeting', 'Emergenza', '✕'])
    fireEvent.click(screen.getByRole('button', { name: 'Emergenza' }))
    expect(onCopy).toHaveBeenCalledWith(event, 'EMERGENCY')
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
