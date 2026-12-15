import { formatClock } from '@shared/transcribe'
import { Pause, Play } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { iconBtn } from '../../components/ui'

/**
 * Lettore dell'audio di una registrazione: play/pausa, barra per spostarsi, tempo corrente e totale.
 * L'audio viene letto dagli allegati e resta in memoria del renderer solo finché il lettore è aperto.
 */
export function AudioPlayer({
  groupKey,
  meetingId,
  transcriptId,
}: {
  groupKey: string
  meetingId: string
  transcriptId: string
}) {
  const audio = useRef<HTMLAudioElement>(null)
  const [src, setSrc] = useState<string | null>(null)
  const [playing, setPlaying] = useState(false)
  const [current, setCurrent] = useState(0)
  const [duration, setDuration] = useState(0)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    let url: string | null = null
    window.desktop.transcribe
      .transcriptAudio(groupKey, meetingId, transcriptId)
      .then((bytes) => {
        if (cancelled) return
        if (!bytes) {
          setError('Audio non disponibile.')
          return
        }
        url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'audio/wav' }))
        setSrc(url)
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : String(caught))
      })
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [groupKey, meetingId, transcriptId])

  const toggle = () => {
    const element = audio.current
    if (!element) return
    if (element.paused) void element.play()
    else element.pause()
  }

  const seek = (seconds: number) => {
    if (audio.current) audio.current.currentTime = seconds
    setCurrent(seconds)
  }

  const ready = src !== null && duration > 0

  return (
    <div className="space-y-2 border border-slate-800 bg-slate-900 p-3">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={iconBtn}
          aria-label={playing ? 'Pausa' : 'Riproduci'}
          disabled={!ready}
          onClick={toggle}
        >
          {playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <input
          type="range"
          aria-label="Posizione nell'audio"
          min={0}
          max={duration}
          step={0.1}
          value={current}
          disabled={!ready}
          onChange={(event) => seek(Number(event.target.value))}
          className="min-w-40 flex-1 accent-emerald-500"
        />
        <span className="font-mono text-xs text-slate-400">
          {formatClock(current * 1000)} / {formatClock(duration * 1000)}
        </span>
      </div>
      {error ? <p className="text-sm text-red-300">{error}</p> : null}
      {/* biome-ignore lint/a11y/useMediaCaption: registrazione di una riunione, non esistono sottotitoli da allegare */}
      <audio
        ref={audio}
        src={src ?? undefined}
        preload="metadata"
        onLoadedMetadata={(event) => {
          const seconds = event.currentTarget.duration
          setDuration(Number.isFinite(seconds) ? seconds : 0)
        }}
        onTimeUpdate={(event) => setCurrent(event.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
    </div>
  )
}
