import type { MascotActivity } from '@shared/mascot'
import { atom } from 'jotai'

/** Fumetto del robottino in corso: `id` cambia a ogni messaggio, così un nuovo fumetto riparte da capo. */
export interface MascotBubbleState {
  id: number
  title: string
  body: string
}

export const mascotBubbleAtom = atom<MascotBubbleState | null>(null)

/** Cosa sta facendo il robottino: un'attività, oppure fermo (movimento spento o nessuna attività ancora). */
export type MascotPose = MascotActivity | 'idle' | 'music'

export const mascotActivityAtom = atom<MascotPose>('idle')
