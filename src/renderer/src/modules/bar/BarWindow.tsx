import {
  type BarModuleId,
  type BarSettings,
  barModuleLabel,
  barSlots,
  isVerticalEdge,
  splitBarModules,
} from '@shared/bar'
import type { BarMusicSnapshot } from '@shared/bar-popovers'
import { IDLE_RECORDING, type RecordingSnapshot } from '@shared/meeting-recording'
import { useEffect, useState } from 'react'
import { MusicBars } from '../../components/MusicBars'
import { BAR_ICONS, BAR_MORE_ICON } from '../../lib/bar-icons'
import { BarClock } from './BarClock'
import { BarRecordingSegment } from './BarRecordingSegment'
import { useBarBranch } from './useBarBranch'

/** Icone che occupa l'indicatore di registrazione (puntino, ferma, vai alla riunione), in posti della barra. */
const RECORDING_SLOTS = 3

/** Barra di sistema: finestra a parte, sempre in primo piano, con i moduli scelti in Impostazioni → Barra. */
export function BarWindow() {
  const [settings, setSettings] = useState<BarSettings | null>(null)
  const [recording, setRecording] = useState<RecordingSnapshot>(IDLE_RECORDING)
  const [error, setError] = useState<string | null>(null)
  const [terminalCount, setTerminalCount] = useState(0)
  const [music, setMusic] = useState<BarMusicSnapshot>({ title: null, playing: false })
  const [viewport, setViewport] = useState({ width: window.innerWidth, height: window.innerHeight })
  const branch = useBarBranch()

  useEffect(() => {
    void window.desktop.bar
      .state()
      .then(setSettings)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }, [])

  // L'indicatore compare solo mentre si registra una riunione: lo stato arriva dal main.
  useEffect(() => {
    void window.desktop.barEvents
      .recordingState()
      .then(setRecording)
      .catch(() => undefined)
    return window.desktop.barEvents.onRecordingChanged(setRecording)
  }, [])

  // Terminali aperti: se ce n'è almeno uno, l'icona del robottino diventa beige.
  useEffect(() => {
    void window.desktop.barEvents
      .terminalsState()
      .then((list) => setTerminalCount(list.length))
      .catch(() => undefined)
    return window.desktop.barEvents.onTerminals((list) => setTerminalCount(list.length))
  }, [])

  // Brano in riproduzione: l'icona della musica mostra l'equalizzatore animato mentre suona.
  useEffect(() => {
    void window.desktop.barEvents
      .musicState()
      .then(setMusic)
      .catch(() => undefined)
    return window.desktop.barEvents.onMusic(setMusic)
  }, [])

  // La barra occupa tutto il lato dello schermo: quante icone entrano dipende dalla sua lunghezza.
  useEffect(() => {
    const onResize = () => setViewport({ width: window.innerWidth, height: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  if (!settings) return null
  const vertical = isVerticalEdge(settings.edge)
  const length = vertical ? viewport.height : viewport.width
  const slots = Math.max(0, barSlots(length, settings.size) - (recording.active ? RECORDING_SLOTS : 0))
  const { visible, hidden } = splitBarModules(settings.modules, slots)

  const run = (id: BarModuleId) => {
    setError(null)
    window.desktop.bar.run(id).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }

  const openMore = () => {
    setError(null)
    window.desktop.barEvents
      .more()
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }

  const slotClass =
    'press flex min-h-0 min-w-0 flex-1 items-center justify-center text-slate-300 hover:bg-emerald-400 hover:text-on-accent'

  return (
    <div
      role="toolbar"
      aria-label={error ?? 'Barra di sistema'}
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
      className={`flex h-screen w-screen gap-1 bg-canvas p-1 ${vertical ? 'flex-col' : 'flex-row'} ${
        error ? 'border border-red-700' : 'border border-slate-700'
      }`}
    >
      {recording.active && <BarRecordingSegment recording={recording} vertical={vertical} />}
      {visible.map((id) => {
        const Icon = BAR_ICONS[id]
        const label = barModuleLabel(id)
        // Icona Git con il ramo accanto, solo se la cartella di lavoro è una repo e la barra è orizzontale.
        const withBranch = id === 'open-git' && branch !== null
        const showBranchText = withBranch && !vertical
        const playingMusic = id === 'music' && music.playing
        const musicLabel = playingMusic && music.title ? `${label} · ${music.title}` : label
        return (
          <button
            key={id}
            type="button"
            title={withBranch ? `${label} · ${branch}` : musicLabel}
            aria-label={withBranch ? `${label}, ramo ${branch}` : musicLabel}
            onClick={() => run(id)}
            className={showBranchText ? `${slotClass} flex-none px-2` : slotClass}
          >
            {id === 'clock' ? (
              <BarClock vertical={vertical} />
            ) : playingMusic ? (
              <MusicBars playing />
            ) : showBranchText ? (
              <span className="flex min-w-0 items-center gap-1.5">
                <Icon size={16} aria-hidden="true" />
                <span className="max-w-[8rem] truncate text-xs">{branch}</span>
              </span>
            ) : (
              <Icon
                size={16}
                aria-hidden="true"
                // Beige quando c'è un terminale aperto: si vede senza aprire il menu.
                className={id === 'notifications' && terminalCount > 0 ? 'text-stone-200' : undefined}
              />
            )}
          </button>
        )
      })}
      {hidden.length > 0 && (
        <button
          type="button"
          title={`Altre icone (${hidden.length})`}
          aria-label={`Altre icone (${hidden.length})`}
          onClick={openMore}
          className={slotClass}
        >
          <BAR_MORE_ICON size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
