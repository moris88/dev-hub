import {
  afterEnd,
  MUSIC_RESTART_SEC,
  type MusicCommand,
  type MusicRepeat,
  type MusicTrack,
  stepTrack,
} from '@shared/music'

/** Stato del lettore: la riproduzione vive qui, fuori dalla vista, così continua cambiando sezione. */
export interface MusicState {
  folder: string | null
  tracks: MusicTrack[]
  /** Brano corrente (-1 = nessuno). */
  index: number
  playing: boolean
  repeat: MusicRepeat
  /** Secondi. */
  position: number
  /** Secondi (0 se non ancora noti). */
  duration: number
  error: string | null
  /** Volume da 0 a 1. */
  volume: number
}

/** Volume dell'ultimo ascolto (per computer); senza un valore valido si parte al 100%. */
const VOLUME_KEY = 'devhub.music.volume'

function readVolume(): number {
  const raw = Number(localStorage.getItem(VOLUME_KEY))
  return localStorage.getItem(VOLUME_KEY) !== null && Number.isFinite(raw) ? clampVolume(raw) : 1
}

function clampVolume(value: number): number {
  return Math.min(1, Math.max(0, value))
}

const INITIAL: MusicState = {
  folder: null,
  tracks: [],
  index: -1,
  playing: false,
  repeat: 'off',
  position: 0,
  duration: 0,
  error: null,
  volume: readVolume(),
}

let state: MusicState = INITIAL
const listeners = new Set<() => void>()
let audio: HTMLAudioElement | null = null

const PLAY_ERROR = 'Impossibile riprodurre questo brano.'

function update(patch: Partial<MusicState>): void {
  state = { ...state, ...patch }
  for (const listener of listeners) listener()
}

export function getMusicState(): MusicState {
  return state
}

/** Per `useSyncExternalStore`: avvisa a ogni cambio di stato. */
export function subscribeMusic(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** L'elemento audio si crea al primo uso e resta vivo per tutta la sessione. */
function player(): HTMLAudioElement {
  if (audio) return audio
  const el = new Audio()
  el.volume = state.volume
  el.preload = 'auto'
  el.addEventListener('play', () => update({ playing: true }))
  el.addEventListener('pause', () => update({ playing: false }))
  el.addEventListener('timeupdate', () => update({ position: el.currentTime }))
  el.addEventListener('durationchange', () =>
    update({ duration: Number.isFinite(el.duration) ? el.duration : 0 }),
  )
  el.addEventListener('ended', onEnded)
  el.addEventListener('error', () => {
    if (el.getAttribute('src')) update({ playing: false, error: PLAY_ERROR })
  })
  audio = el
  return el
}

function start(el: HTMLAudioElement): void {
  void el.play().catch((e: unknown) => {
    // AbortError: il brano è stato cambiato prima che partisse, non è un errore.
    if (e instanceof DOMException && e.name === 'AbortError') return
    update({ playing: false, error: PLAY_ERROR })
  })
}

/** Avvia il brano `index` della lista corrente. */
export function playTrack(index: number): void {
  const track = state.tracks[index]
  if (!track) return
  const el = player()
  el.src = track.url
  update({ index, position: 0, duration: 0, error: null })
  start(el)
}

function onEnded(): void {
  const next = afterEnd(state.index, state.tracks.length, state.repeat)
  if (next === null) {
    update({ playing: false })
    return
  }
  playTrack(next)
}

/** Imposta la cartella: ferma la riproduzione, perché gli id dei brani cambiano. */
export function setLibrary(folder: string, tracks: MusicTrack[]): void {
  if (audio) {
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
  }
  update({
    folder,
    tracks,
    index: -1,
    playing: false,
    position: 0,
    duration: 0,
    error: null,
  })
}

/** Volume da 0 a 1: si applica subito e si ricorda per la prossima sessione. */
export function setVolume(volume: number): void {
  const next = clampVolume(volume)
  if (audio) audio.volume = next
  localStorage.setItem(VOLUME_KEY, String(next))
  update({ volume: next })
}

/** Sposta la posizione di `seconds` (negativo = indietro), senza uscire dal brano. */
export function seekBy(seconds: number): void {
  if (state.index < 0) return
  const el = player()
  const end = Number.isFinite(el.duration) ? el.duration : Number.POSITIVE_INFINITY
  el.currentTime = Math.max(0, Math.min(el.currentTime + seconds, end))
}

/** Cambia il volume di `delta` (es. 0,05), arrotondando al passo del cursore. */
export function changeVolume(delta: number): void {
  setVolume(Math.round((state.volume + delta) * 20) / 20)
}

/**
 * Nuovo ordine dei brani (spostamento o ritorno all'ordine alfabetico).
 * Il brano in ascolto resta lo stesso, con il suo nuovo indice: la riproduzione non si interrompe.
 */
export function setTrackOrder(tracks: MusicTrack[]): void {
  const playingId = state.tracks[state.index]?.id
  const index = playingId === undefined ? -1 : tracks.findIndex((t) => t.id === playingId)
  update({ tracks, index })
}

export function setRepeat(repeat: MusicRepeat): void {
  update({ repeat })
}

export function seekTo(seconds: number): void {
  if (state.index < 0) return
  player().currentTime = seconds
}

/** Riproduce o mette in pausa; se nulla è ancora partito, riproduce il primo brano. */
export function togglePlayback(): void {
  if (state.index < 0) {
    if (state.tracks.length > 0) playTrack(0)
    return
  }
  const el = player()
  if (el.paused) start(el)
  else el.pause()
}

/** Ferma tutto: nessun brano è più «in ascolto», quindi la barra laterale nasconde titolo e comandi. La playlist resta. */
export function stopPlayback(): void {
  if (audio) {
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
  }
  update({ index: -1, playing: false, position: 0, duration: 0, error: null })
}

export function nextTrack(): void {
  const target = stepTrack(state.index, state.tracks.length, 1, state.repeat)
  if (target !== null) playTrack(target)
}

/** Con più di `MUSIC_RESTART_SEC` secondi riavvia il brano, come i lettori comuni. */
export function previousTrack(): void {
  if (state.index < 0) return
  const el = player()
  if (el.currentTime > MUSIC_RESTART_SEC) {
    el.currentTime = 0
    return
  }
  const target = stepTrack(state.index, state.tracks.length, -1, state.repeat)
  if (target !== null) playTrack(target)
  else el.currentTime = 0
}

/** Comandi dal menu dell'icona nell'area di notifica (il main li manda a tutte le finestre). */
export function runMusicCommand(command: MusicCommand): void {
  if (command === 'toggle') togglePlayback()
  else if (command === 'next') nextTrack()
  else previousTrack()
}
