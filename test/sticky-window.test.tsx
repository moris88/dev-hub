// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { StickyWindow } from '../src/renderer/src/modules/notes/StickyWindow'
import { newNote } from '../src/shared/factories'
import type { Note } from '../src/shared/types'

afterEach(cleanup)

async function open(note: Note) {
  const saved: Note[] = []
  ;(window as unknown as { desktop: unknown }).desktop = {
    notes: {
      list: async () => [note],
      save: async (n: Note) => {
        saved.push(n)
        return n
      },
    },
    sticky: {
      isCollapsed: async () => false,
      toggleCollapse: async () => false,
      convertToTask: async () => {},
    },
    onNotesChanged: () => () => {},
  }
  await act(async () => {
    render(<StickyWindow noteId={note.id} />)
  })
  return saved
}

describe('post-it sul desktop', () => {
  it('modifica il titolo: Invio salva, Esc annulla', async () => {
    const saved = await open({ ...newNote({ title: 'Vecchio', content: 'testo' }), id: 'n1' })
    expect(screen.getByRole('heading', { name: 'Vecchio' })).toBeTruthy()

    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Modifica il titolo' })))
    const input = screen.getByLabelText('Titolo della nota') as HTMLInputElement
    expect(input.value).toBe('Vecchio')
    await act(async () => void fireEvent.change(input, { target: { value: '  Nuovo titolo ' } }))
    await act(async () => void fireEvent.keyDown(input, { key: 'Enter' }))
    expect(saved).toHaveLength(1)
    expect(saved[0]).toMatchObject({ title: 'Nuovo titolo', content: 'testo' })
    expect(screen.getByRole('heading', { name: 'Nuovo titolo' })).toBeTruthy()

    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Modifica il titolo' })))
    const again = screen.getByLabelText('Titolo della nota') as HTMLInputElement
    await act(async () => void fireEvent.change(again, { target: { value: 'Scartato' } }))
    await act(async () => void fireEvent.keyDown(again, { key: 'Escape' }))
    expect(saved).toHaveLength(1)
    expect(screen.getByRole('heading', { name: 'Nuovo titolo' })).toBeTruthy()
  })

  it('non salva se il titolo non cambia', async () => {
    const saved = await open({ ...newNote({ title: 'Uguale' }), id: 'n2' })
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Modifica il titolo' })))
    await act(
      async () => void fireEvent.keyDown(screen.getByLabelText('Titolo della nota'), { key: 'Enter' }),
    )
    expect(saved).toHaveLength(0)
  })
})
