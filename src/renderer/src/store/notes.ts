import type { Note } from '@shared/types'
import { useAtom } from 'jotai'
import { useCallback } from 'react'
import { notesAtom } from './atoms'

/** Le note si salvano subito su disco (un file ciascuna), non con il salvataggio ritardato. */
export function useNotes() {
  const [notes, setNotes] = useAtom(notesAtom)

  const save = useCallback(
    async (note: Note): Promise<Note> => {
      const saved = await window.desktop.notes.save(note)
      setNotes((all) =>
        all.some((n) => n.id === saved.id)
          ? all.map((n) => (n.id === saved.id ? saved : n))
          : [saved, ...all],
      )
      return saved
    },
    [setNotes],
  )

  /** Sposta nel cestino (il file resta, con `deletedAt`). */
  const trash = useCallback((note: Note) => save({ ...note, deletedAt: new Date().toISOString() }), [save])

  const restore = useCallback((note: Note) => save({ ...note, deletedAt: null }), [save])

  /** Eliminazione definitiva: da usare solo dal cestino. */
  const remove = useCallback(
    async (id: string) => {
      await window.desktop.notes.remove(id)
      setNotes((all) => all.filter((n) => n.id !== id))
    },
    [setNotes],
  )

  return {
    notes: notes.filter((n) => !n.deletedAt),
    trashed: notes.filter((n) => n.deletedAt),
    save,
    trash,
    restore,
    remove,
  }
}

export const NOTE_BG = {
  sand: '#fff09b',
  mint: '#d6f2dc',
  sky: '#c9e5f8',
  rose: '#f8d0d8',
  lavender: '#e4d9f7',
} as const

export const NOTE_COLOR_LABEL = {
  sand: 'Giallo',
  mint: 'Menta',
  sky: 'Cielo',
  rose: 'Rosa',
  lavender: 'Lavanda',
} as const

export const displayTitleOf = (n: Pick<Note, 'title' | 'content'>): string => displayTitle(n)

export const displayTitle = (n: Pick<Note, 'title' | 'content'>): string =>
  n.title.trim() ||
  n.content
    .trim()
    .split('\n')[0]
    ?.replace(/^#+\s*/, '')
    .slice(0, 60) ||
  'Nota senza titolo'
