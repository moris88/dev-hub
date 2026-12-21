import { applyTrackOrder, moveItem, sortTracksByName } from '@shared/music'
import { ChevronDown, ChevronUp, FolderOpen, ListOrdered, Music } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { btnSecondary, Empty, iconBtn, ListRow, listBox, useToast } from '../../components/ui'
import { getMusicState, playTrack, setLibrary, setTrackOrder } from '../../lib/music-engine'
import { clearSavedOrder, readSavedOrder, writeSavedOrder } from '../../lib/music-order'
import { useMusic } from '../../lib/useMusic'
import { MusicPlayer } from './MusicPlayer'

/** Cartella dell'ultimo ascolto: si riapre da sola alla prossima visita (per computer). */
const DIR_KEY = 'devhub.music.dir'

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** Sceglie una cartella di MP3, ne elenca i brani e li ascolta in background (anche cambiando sezione). */
export function MusicTool() {
  const music = useMusic()
  const toast = useToast()
  const [busy, setBusy] = useState(false)

  const load = useCallback(
    async (folder: string) => {
      setBusy(true)
      try {
        const library = await window.desktop.music.list(folder)
        const tracks = applyTrackOrder(library.tracks, readSavedOrder(library.folder) ?? [])
        setLibrary(library.folder, tracks)
        localStorage.setItem(DIR_KEY, library.folder)
      } catch (e) {
        toast('error', errorText(e))
      } finally {
        setBusy(false)
      }
    },
    [toast],
  )

  // Alla prima apertura, se il lettore non ha ancora una cartella, riapre quella dell'ultimo ascolto.
  useEffect(() => {
    if (getMusicState().folder) return
    const saved = localStorage.getItem(DIR_KEY)
    if (saved) void load(saved)
  }, [load])

  const pick = async () => {
    try {
      const folder = await window.desktop.music.pickFolder()
      if (folder) await load(folder)
    } catch (e) {
      toast('error', errorText(e))
    }
  }

  /** Sposta un brano e salva il nuovo ordine per la cartella. Il brano in ascolto non si ferma. */
  const move = (from: number, to: number) => {
    const { folder, tracks } = getMusicState()
    const moved = moveItem(tracks, from, to)
    if (!folder || !moved) return
    writeSavedOrder(
      folder,
      moved.map((t) => t.name),
    )
    setTrackOrder(moved)
  }

  /** Torna all'ordine alfabetico e dimentica quello scelto. */
  const resetOrder = () => {
    const { folder, tracks } = getMusicState()
    if (!folder) return
    clearSavedOrder(folder)
    setTrackOrder(sortTracksByName(tracks))
  }

  const hasCustomOrder = music.folder !== null && readSavedOrder(music.folder) !== null

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-0 truncate text-slate-400 text-sm">
          Cartella: <span className="font-mono text-slate-200">{music.folder ?? 'nessuna'}</span>
        </p>
        <button type="button" className={btnSecondary} onClick={pick} disabled={busy}>
          <FolderOpen size={14} /> {music.folder ? 'Cambia cartella' : 'Scegli cartella'}
        </button>
        {hasCustomOrder && (
          <button
            type="button"
            className={btnSecondary}
            onClick={resetOrder}
            title="Torna all'ordine alfabetico"
          >
            <ListOrdered size={14} /> Ordine alfabetico
          </button>
        )}
      </div>

      {/* Il lettore resta in cima mentre si scorre la playlist. */}
      <div className="sticky top-0 z-10 bg-canvas pb-2">
        <MusicPlayer music={music} />
      </div>

      {music.tracks.length === 0 ? (
        <Empty>
          {music.folder ? 'Nessun file .mp3 in questa cartella.' : 'Scegli una cartella con gli MP3.'}
        </Empty>
      ) : (
        <ul className={listBox} aria-label="Brani">
          {music.tracks.map((track, i) => (
            <ListRow
              key={track.id}
              active={i === music.index}
              leading={<Music size={14} className="text-slate-500" aria-hidden="true" />}
              title={track.title}
              onSelect={() => playTrack(i)}
              actions={
                <>
                  <button
                    type="button"
                    className={iconBtn}
                    aria-label={`Sposta in su: ${track.title}`}
                    title="Sposta in su"
                    onClick={() => move(i, i - 1)}
                    disabled={i === 0}
                  >
                    <ChevronUp size={14} />
                  </button>
                  <button
                    type="button"
                    className={iconBtn}
                    aria-label={`Sposta in giù: ${track.title}`}
                    title="Sposta in giù"
                    onClick={() => move(i, i + 1)}
                    disabled={i === music.tracks.length - 1}
                  >
                    <ChevronDown size={14} />
                  </button>
                </>
              }
            />
          ))}
        </ul>
      )}
    </div>
  )
}
