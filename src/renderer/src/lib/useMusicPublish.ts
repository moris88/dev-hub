import { useEffect } from 'react'
import { getMusicState, subscribeMusic } from './music-engine'

/** Pubblica alla barra di sistema il brano in riproduzione, così il menu «Musica» lo mostra. */
export function useMusicPublish(): void {
  useEffect(() => {
    let last = ''
    const push = () => {
      const state = getMusicState()
      const snapshot = {
        title: state.tracks[state.index]?.title ?? null,
        playing: state.playing,
      }
      const key = JSON.stringify(snapshot)
      if (key === last) return
      last = key
      void window.desktop.barEvents.publishMusic(snapshot).catch(() => undefined)
    }
    push()
    return subscribeMusic(push)
  }, [])
}
