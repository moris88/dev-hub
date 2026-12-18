import type { BarMusicSnapshot } from '@shared/bar-popovers'
import { Music, Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { useEffect, useState } from 'react'
import { PopoverFrame } from '../../components/PopoverFrame'
import { iconBtn, ListRow, listBox } from '../../components/ui'

/** Ogni quanto si rilegge il brano: il lettore è nella finestra principale e cambia da solo. */
const POLL_MS = 1500

/** Menu Musica della barra: brano in riproduzione, comandi e apertura della sezione. */
export function BarMusicPopover() {
  const [snapshot, setSnapshot] = useState<BarMusicSnapshot>({
    title: null,
    playing: false,
  })
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    const load = () => {
      void window.desktop.barEvents
        .musicState()
        .then((next) => {
          if (alive) setSnapshot(next)
        })
        .catch((e: unknown) => {
          if (alive) setError(e instanceof Error ? e.message : String(e))
        })
    }
    load()
    const id = window.setInterval(load, POLL_MS)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void window.desktop.barEvents.close()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      alive = false
      window.clearInterval(id)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  // Stessi comandi del menu dell'icona: passano dalla barra, quindi dalla finestra che riproduce.
  const command = (id: 'music-previous' | 'music-toggle' | 'music-next') => {
    setError(null)
    window.desktop.bar.run(id).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }

  return (
    <PopoverFrame title="Musica">
      {error && <p className="border-b border-red-800 bg-red-950/40 p-2 text-red-300 text-xs">{error}</p>}
      <ul className={`${listBox}`}>
        <li className="flex min-w-0 items-center gap-2 px-3 py-2 text-sm">
          <Music size={15} className="shrink-0 text-emerald-400" aria-hidden="true" />
          <span className="min-w-0 truncate" title={snapshot.title ?? undefined}>
            {snapshot.title ?? 'Nessun brano in riproduzione'}
          </span>
        </li>
        <li className="flex items-center justify-center gap-2 py-1">
          <button
            type="button"
            className={iconBtn}
            aria-label="Brano precedente"
            onClick={() => command('music-previous')}
          >
            <SkipBack size={16} />
          </button>
          <button
            type="button"
            className={iconBtn}
            aria-label={snapshot.playing ? 'Pausa' : 'Riproduci'}
            onClick={() => command('music-toggle')}
          >
            {snapshot.playing ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <button
            type="button"
            className={iconBtn}
            aria-label="Brano successivo"
            onClick={() => command('music-next')}
          >
            <SkipForward size={16} />
          </button>
        </li>
        <ListRow
          wrap
          leading={<Music size={15} className="text-slate-400" />}
          title="Apri Musica"
          onSelect={() => void window.desktop.barEvents.openSection('music')}
        />
      </ul>
    </PopoverFrame>
  )
}
