import { Pause, Play, SkipBack, SkipForward, Square } from 'lucide-react'
import { nextTrack, previousTrack, stopPlayback, togglePlayback } from '../lib/music-engine'
import { useMusic } from '../lib/useMusic'
import { MarqueeText } from './MarqueeText'
import { MusicBars } from './MusicBars'

/**
 * Controlli della musica nella barra laterale, sotto la ricerca: precedente, play/pausa, successivo.
 * Con la barra chiusa resta solo play/pausa. Sono disattivi finché non c'è una cartella con brani.
 */
export function SidebarMusicControls({ collapsed }: { collapsed: boolean }) {
  const music = useMusic()
  const hasTracks = music.tracks.length > 0
  const hasCurrent = music.index >= 0
  // Dopo «Stop» non c'è più un brano in ascolto: la barra non mostra nulla finché non si riparte dalla sezione Musica.
  if (!hasCurrent) return null
  const currentTitle = music.tracks[music.index]?.title ?? ''
  const playLabel = music.playing ? 'Pausa' : 'Riproduci'
  const playButton = (
    <button
      type="button"
      title={playLabel}
      aria-label={playLabel}
      onClick={togglePlayback}
      disabled={!hasTracks}
      className="inline-flex items-center justify-center bg-emerald-400 p-1.5 text-on-accent hover:brightness-110 disabled:opacity-40"
    >
      {music.playing ? <Pause size={14} /> : <Play size={14} />}
    </button>
  )

  if (collapsed) return <div className="mb-2 flex justify-center">{playButton}</div>

  const sideClass = 'p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-40'
  return (
    <div className="mx-2 mb-3 space-y-1.5">
      {hasCurrent && (
        <div className="flex min-w-0 items-center gap-2 px-1">
          <MusicBars playing={music.playing} />
          <MarqueeText key={currentTitle} text={currentTitle} className="text-slate-300 text-xs" />
        </div>
      )}
      <div className="flex items-center justify-between gap-1 border border-slate-800 px-1.5 py-1">
        <button
          type="button"
          title="Brano precedente"
          aria-label="Brano precedente"
          onClick={previousTrack}
          disabled={!hasCurrent}
          className={sideClass}
        >
          <SkipBack size={14} />
        </button>
        {playButton}
        <button
          type="button"
          title="Brano successivo"
          aria-label="Brano successivo"
          onClick={nextTrack}
          disabled={!hasCurrent}
          className={sideClass}
        >
          <SkipForward size={14} />
        </button>
        <button type="button" title="Stop" aria-label="Stop" onClick={stopPlayback} className={sideClass}>
          <Square size={14} />
        </button>
      </div>
    </div>
  )
}
