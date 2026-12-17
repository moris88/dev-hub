import { useSetAtom, useStore } from 'jotai'
import { useEffect } from 'react'
import { mascotBubbleAtom } from '../store/mascot'
import { useMusic } from './useMusic'

/**
 * Quando un brano parte o cambia, il fumetto del robottino dice «Ora suona: …». Come le frasi,
 * non interrompe un fumetto già aperto (le notifiche hanno la precedenza).
 */
export function useMascotMusic(enabled: boolean): void {
  const store = useStore()
  const setBubble = useSetAtom(mascotBubbleAtom)
  const music = useMusic()
  const track = music.playing && music.index >= 0 ? music.tracks[music.index]?.title : undefined

  useEffect(() => {
    if (!enabled || !track) return
    if (store.get(mascotBubbleAtom)) return
    setBubble({ id: Date.now(), title: '', body: `♪ Ora suona: ${track}` })
  }, [track, enabled, setBubble, store])
}
