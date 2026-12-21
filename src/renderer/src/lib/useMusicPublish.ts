import { useEffect } from 'react'
import { getMusicState, subscribeMusic } from './music-engine'

/** Ogni quanto si ripubblica il brano anche senza cambiamenti: corregge un valore sovrascritto da altro. */
const HEARTBEAT_MS = 2000

/** Pubblica alla barra di sistema il brano in riproduzione, così il menu «Musica» lo mostra. */
export function useMusicPublish(): void {
  useEffect(() => {
    let last = ''
    const push = (force: boolean) => {
      const state = getMusicState()
      const snapshot = {
        title: state.tracks[state.index]?.title ?? null,
        playing: state.playing,
      }
      const key = JSON.stringify(snapshot)
      if (key === last && !force) return
      last = key
      void window.desktop.barEvents.publishMusic(snapshot).catch(() => undefined)
    }
    push(true)
    const timer = window.setInterval(() => push(true), HEARTBEAT_MS)
    const unsubscribe = subscribeMusic(() => push(false))
    return () => {
      window.clearInterval(timer)
      unsubscribe()
    }
  }, [])
}
