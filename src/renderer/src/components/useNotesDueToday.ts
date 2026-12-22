import { dayKey } from '@shared/alarms'
import { notesDueOn } from '@shared/note-due'
import { useAtomValue } from 'jotai'
import { notesAtom } from '../store/atoms'

/** Note adesive con scadenza oggi (giorno locale), per il badge della voce Note adesive. */
export function useNotesDueToday(): number {
  const notes = useAtomValue(notesAtom)
  return notesDueOn(notes, dayKey(new Date()))
}
