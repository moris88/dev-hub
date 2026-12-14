import { formatMusicTime, MUSIC_REPEAT_MODES } from '@shared/music'
import { Pause, Play, SkipBack, SkipForward, Volume2, VolumeX } from 'lucide-react'
import { chip, iconBtn } from '../../components/ui'
import {
  type MusicState,
  nextTrack,
  previousTrack,
  seekTo,
  setRepeat,
  setVolume,
  togglePlayback,
} from '../../lib/music-engine'

/** Comandi del lettore: brano corrente, play/pausa, precedente e successivo, barra del tempo e ripetizione. */
export function MusicPlayer({ music }: { music: MusicState }) {
  const current = music.tracks[music.index]
  const hasTracks = music.tracks.length > 0
  return (
    <div className="space-y-3 border border-slate-800 p-4">
      <p className="truncate font-medium text-slate-100" aria-live="polite">
        {current
          ? current.title
          : hasTracks
            ? 'Nessun brano in riproduzione'
            : 'Scegli una cartella con gli MP3'}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className={iconBtn}
          aria-label="Brano precedente"
          onClick={previousTrack}
          disabled={!current}
        >
          <SkipBack size={16} />
        </button>
        <button
          type="button"
          className="inline-flex items-center justify-center bg-emerald-400 p-2 text-on-accent hover:brightness-110 disabled:opacity-40"
          aria-label={music.playing ? 'Pausa' : 'Riproduci'}
          onClick={togglePlayback}
          disabled={!hasTracks}
        >
          {music.playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <button
          type="button"
          className={iconBtn}
          aria-label="Brano successivo"
          onClick={nextTrack}
          disabled={!current}
        >
          <SkipForward size={16} />
        </button>
        <span className="ml-2 font-mono text-slate-400 text-xs tabular-nums">
          {formatMusicTime(music.position)} / {formatMusicTime(music.duration)}
        </span>
      </div>
      <input
        type="range"
        min={0}
        max={music.duration || 0}
        step={0.1}
        value={Math.min(music.position, music.duration || 0)}
        onChange={(e) => seekTo(Number(e.target.value))}
        disabled={!current || music.duration === 0}
        aria-label="Posizione nel brano"
        className="w-full accent-emerald-400 disabled:opacity-40"
      />
      <div className="flex items-center gap-3">
        {music.volume === 0 ? (
          <VolumeX size={14} className="text-slate-400" aria-hidden="true" />
        ) : (
          <Volume2 size={14} className="text-slate-400" aria-hidden="true" />
        )}
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={music.volume}
          onChange={(e) => setVolume(Number(e.target.value))}
          aria-label="Volume"
          className="w-48 accent-emerald-400"
        />
        <span className="w-10 font-mono text-slate-400 text-xs tabular-nums">
          {Math.round(music.volume * 100)}%
        </span>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Ripetizione">
        {MUSIC_REPEAT_MODES.map((mode) => (
          <button
            key={mode.id}
            type="button"
            title={mode.hint}
            aria-pressed={music.repeat === mode.id}
            onClick={() => setRepeat(mode.id)}
            className={chip(music.repeat === mode.id, true)}
          >
            {mode.label}
          </button>
        ))}
      </div>
      {music.error && <p className="text-red-300 text-sm">{music.error}</p>}
    </div>
  )
}
