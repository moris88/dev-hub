/** Equalizzatore animato: si muove solo mentre un brano suona (in pausa resta fermo). */
export function MusicBars({ playing }: { playing: boolean }) {
  const bars = [0, 0.2, 0.4]
  return (
    <span className="flex h-3 shrink-0 items-end gap-0.5" aria-hidden="true">
      {bars.map((delay) => (
        <span
          key={delay}
          className="h-full w-0.5 origin-bottom bg-emerald-400"
          style={{
            animation: playing ? `music-bar 0.9s ease-in-out ${delay}s infinite` : 'none',
            transform: playing ? undefined : 'scaleY(0.4)',
          }}
        />
      ))}
    </span>
  )
}
