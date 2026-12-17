import { MASCOT_PHRASES, MASCOT_TALK_EVERY_MS, pickPhrase } from '@shared/mascot'
import { MASCOT_SEASON_PHRASES } from '@shared/mascot-text'
import { seasonOn } from '@shared/seasons'
import { useSetAtom, useStore } from 'jotai'
import { useEffect } from 'react'
import { mascotBubbleAtom } from '../store/mascot'
import { getMusicState } from './music-engine'

/**
 * Il robottino: i fumetti di notifica che arrivano dal main, e una frase ogni MASCOT_TALK_EVERY_MS
 * se `enabled`. Le notifiche hanno la precedenza: con un fumetto aperto nessuna frase lo sostituisce.
 * Se la musica suona, la frase riporta anche il titolo del brano.
 */
export function useMascotTalk(enabled: boolean): void {
  const store = useStore()
  const setBubble = useSetAtom(mascotBubbleAtom)

  useEffect(
    () =>
      window.desktop.onMascotBubble((bubble) =>
        setBubble({ id: Date.now(), title: bubble.title, body: bubble.body }),
      ),
    [setBubble],
  )

  useEffect(() => {
    if (!enabled) return
    let last: string | null = null
    const timer = window.setInterval(() => {
      if (store.get(mascotBubbleAtom)) return
      const season = seasonOn(new Date())
      const pool = season ? [...MASCOT_PHRASES, ...MASCOT_SEASON_PHRASES[season.id]] : MASCOT_PHRASES
      last = pickPhrase(pool, last)
      const music = getMusicState()
      const track = music.playing && music.index >= 0 ? music.tracks[music.index]?.title : undefined
      const body = track ? `${last} ♪ Ora suona: ${track}` : last
      setBubble({ id: Date.now(), title: '', body })
    }, MASCOT_TALK_EVERY_MS)
    return () => window.clearInterval(timer)
  }, [enabled, setBubble, store])
}
