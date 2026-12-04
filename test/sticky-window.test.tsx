// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { StickyWindow } from '../src/renderer/src/modules/notes/StickyWindow'
import { newNote } from '../src/shared/factories'
import type { Attachment, Note } from '../src/shared/types'

afterEach(cleanup)

async function open(note: Note, extra: Record<string, unknown> = {}, failSave = false) {
  const saved: Note[] = []
  let current = note
  ;(window as unknown as { desktop: unknown }).desktop = {
    ...extra,
    notes: {
      list: async () => [current],
      save: async (n: Note) => {
        if (failSave) throw new Error('disco pieno')
        saved.push(n)
        current = n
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

  const att = (id: string, name: string, mime = 'application/pdf'): Attachment => ({
    id,
    name,
    mime,
    size: 10,
    addedAt: '2026-12-04T10:00:00.000Z',
  })

  it('allega un file dal post-it e lo toglie', async () => {
    const removed: string[] = []
    const saved = await open(
      { ...newNote({ title: 'T', content: 'x' }), id: 'n3' },
      {
        attachments: {
          pick: async () => [att('a1', 'contratto.pdf')],
          open: async () => {},
          read: async () => new Uint8Array(),
          remove: async (_o: string, id: string) => void removed.push(id),
        },
      },
    )
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Allega file' })))
    expect(saved.at(-1)?.attachments?.map((a) => a.name)).toEqual(['contratto.pdf'])
    const list = screen.getByRole('list', { name: 'Allegati' })
    expect(list.textContent).toContain('contratto.pdf')

    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Rimuovi contratto.pdf' })))
    expect(saved.at(-1)?.attachments).toEqual([])
    expect(removed).toEqual(['a1'])
    expect(screen.queryByRole('list', { name: 'Allegati' })).toBeNull()
  })

  it('cattura una porzione dello schermo e la salva come allegato della nota', async () => {
    const taken: unknown[] = []
    const saved = await open(
      { ...newNote({ title: 'T', content: 'x' }), id: 'n4' },
      {
        attachments: { read: async () => new Uint8Array(), open: async () => {}, remove: async () => {} },
        capture: {
          screens: async () => [
            { id: '1', label: 'Schermo 1 (1920×1080) · principale', primary: true },
            { id: '2', label: 'Schermo 2 (2560×1440)', primary: false },
          ],
          take: async (owner: string, mode: unknown) => {
            taken.push([owner, mode])
            return [att('p1', 'schermata-porzione.png', 'image/png')]
          },
        },
      },
    )
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Cattura' })))
    const menu = screen.getByRole('menu', { name: 'Cosa catturare' })
    expect(within(menu).getByRole('menuitem', { name: 'Tutti gli schermi' })).toBeTruthy()
    expect(within(menu).getByRole('menuitem', { name: /Schermo 2/ })).toBeTruthy()
    await act(
      async () =>
        void fireEvent.click(within(menu).getByRole('menuitem', { name: /Una porzione dello schermo/ })),
    )
    expect(taken).toEqual([['n4', { kind: 'region' }]])
    expect(saved.at(-1)?.attachments?.[0]?.name).toBe('schermata-porzione.png')
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('uno screenshot incollato diventa un allegato; se il salvataggio fallisce il file si toglie', async () => {
    const removed: string[] = []
    const stub = {
      attachments: {
        addData: async (_o: string, name: string) => att('p2', name, 'image/png'),
        read: async () => new Uint8Array(),
        open: async () => {},
        remove: async (_o: string, id: string) => void removed.push(id),
      },
    }
    const file = new File([new Uint8Array([1, 2, 3])], 'incollato.png', { type: 'image/png' })
    const saved = await open({ ...newNote({ title: 'T', content: 'x' }), id: 'n5' }, stub)
    const paste = new Event('paste', { bubbles: true, cancelable: true })
    Object.assign(paste, { clipboardData: { files: [file] } })
    await act(async () => {
      window.dispatchEvent(paste)
    })
    expect(paste.defaultPrevented).toBe(true)
    expect(saved.at(-1)?.attachments?.[0]?.name).toBe('incollato.png')
    cleanup()

    await open({ ...newNote({ title: 'T', content: 'x' }), id: 'n6' }, stub, true)
    const again = new Event('paste', { bubbles: true, cancelable: true })
    Object.assign(again, { clipboardData: { files: [file] } })
    await act(async () => {
      window.dispatchEvent(again)
    })
    expect(removed).toEqual(['p2'])
    expect(screen.getByRole('alert').textContent).toContain('disco pieno')
  })

  it('incollare solo testo non viene intercettato', async () => {
    await open({ ...newNote({ title: 'T', content: 'x' }), id: 'n7' })
    const paste = new Event('paste', { bubbles: true, cancelable: true })
    Object.assign(paste, { clipboardData: { files: [] } })
    await act(async () => {
      window.dispatchEvent(paste)
    })
    expect(paste.defaultPrevented).toBe(false)
  })
})
