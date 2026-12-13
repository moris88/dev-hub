import { useSyncExternalStore } from 'react'
import { getMusicState, type MusicState, subscribeMusic } from './music-engine'

/** Stato del lettore musicale, aggiornato a ogni cambio (anche con la sezione chiusa). */
export function useMusic(): MusicState {
  return useSyncExternalStore(subscribeMusic, getMusicState, getMusicState)
}
