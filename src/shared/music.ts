/**
 * Musica (Strumenti → Musica): logica pura, senza moduli Node né DOM.
 * La cartella la legge il main; qui stanno i tipi, la coda e il formato del tempo.
 */

/** Schema del protocollo con cui il renderer ascolta i brani (registrato nel main). */
export const MUSIC_SCHEME = 'devhub-music'

/** Sopra questa posizione (secondi) «Precedente» riparte dall'inizio del brano invece di saltare indietro. */
export const MUSIC_RESTART_SEC = 3

/** Modalità di ripetizione: nessuna (la playlist finisce), solo il brano in loop, tutta la playlist in loop. */
export type MusicRepeat = 'off' | 'one' | 'all'

export const MUSIC_REPEAT_MODES: {
  id: MusicRepeat
  label: string
  hint: string
}[] = [
  {
    id: 'off',
    label: 'Playlist una volta',
    hint: 'Finita la playlist, la riproduzione si ferma.',
  },
  {
    id: 'one',
    label: 'Brano in loop',
    hint: 'Il brano corrente si ripete finché non lo fermi.',
  },
  {
    id: 'all',
    label: 'Playlist in loop',
    hint: 'Finita la playlist, riparte dal primo brano.',
  },
]

/** Comandi dal menu dell'icona nell'area di notifica: il lettore sta nel renderer. */
export const MUSIC_COMMANDS = ['previous', 'toggle', 'next'] as const
export type MusicCommand = (typeof MUSIC_COMMANDS)[number]

export function isMusicCommand(value: unknown): value is MusicCommand {
  return typeof value === 'string' && (MUSIC_COMMANDS as readonly string[]).includes(value)
}

/** Un brano della cartella: `id` è casuale e serve solo al protocollo, il percorso resta nel main. */
export interface MusicTrack {
  id: string
  /** Nome del file, con estensione. */
  name: string
  /** Nome senza estensione, da mostrare nella lista. */
  title: string
  /** URL con cui il renderer carica il brano (`devhub-music://track/<id>`). */
  url: string
}

/** Cartella scelta e brani MP3 che contiene, in ordine alfabetico. */
export interface MusicLibrary {
  folder: string
  tracks: MusicTrack[]
}

/** Vero per i file `.mp3` (estensione senza distinzione di maiuscole). */
export function isMusicFile(name: string): boolean {
  return name.toLowerCase().endsWith('.mp3') && name.length > '.mp3'.length
}

/** Titolo di un brano: il nome senza `.mp3`. */
export function musicTitle(name: string): string {
  return name.replace(/\.mp3$/i, '')
}

/** URL del protocollo per un brano. */
export function musicTrackUrl(id: string): string {
  return `${MUSIC_SCHEME}://track/${id}`
}

/**
 * Brano successivo quando finisce quello in riproduzione (`index`).
 * Restituisce null se la playlist finisce e non va ripetuta.
 */
export function afterEnd(index: number, length: number, repeat: MusicRepeat): number | null {
  if (length <= 0 || index < 0 || index >= length) return null
  if (repeat === 'one') return index
  if (index + 1 < length) return index + 1
  return repeat === 'all' ? 0 : null
}

/**
 * Brano precedente o successivo a comando («Avanti» / «Indietro»).
 * Con «Playlist in loop» si gira; altrimenti ai bordi restituisce null.
 */
export function stepTrack(index: number, length: number, delta: 1 | -1, repeat: MusicRepeat): number | null {
  if (length <= 0 || index < 0 || index >= length) return null
  const target = index + delta
  if (target >= 0 && target < length) return target
  if (repeat !== 'all') return null
  return target < 0 ? length - 1 : 0
}

/**
 * Intervallo `bytes=a-b` (anche `a-`, o `-n` per gli ultimi n byte) dentro un file di `size` byte.
 * Null se la richiesta non si può soddisfare.
 */
export function parseRange(header: string, size: number): { start: number; end: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!match) return null
  const [, from, to] = match
  if (from === '' && to === '') return null
  if (from === '') {
    const suffix = Number(to)
    if (suffix <= 0) return null
    return { start: Math.max(0, size - suffix), end: size - 1 }
  }
  const start = Number(from)
  const end = to === '' ? size - 1 : Math.min(Number(to), size - 1)
  if (start >= size || start > end) return null
  return { start, end }
}

/** Tempo in `m:ss`, oppure `h:mm:ss` oltre un'ora. Valori non validi diventano `0:00`. */
export function formatMusicTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const total = Math.floor(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = String(total % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

/**
 * Indice di un brano a caso per «Brano casuale». Con più brani non ripete quello in ascolto.
 * `random` è iniettabile per i test. Null se la playlist è vuota.
 */
export function randomTrackIndex(
  length: number,
  current: number,
  random: () => number = Math.random,
): number | null {
  if (length <= 0) return null
  if (length === 1) return 0
  // Nessun brano in ascolto: si sceglie tra tutti.
  if (current < 0 || current >= length) return Math.min(length - 1, Math.floor(random() * length))
  // Con un brano in ascolto si sceglie tra gli altri (length - 1) e si salta quello corrente.
  const pick = Math.min(length - 2, Math.floor(random() * (length - 1)))
  return pick >= current ? pick + 1 : pick
}

/** Confronto dei nomi dei brani: alfabetico in italiano, i numeri in ordine naturale. */
export function compareMusicNames(a: string, b: string): number {
  return a.localeCompare(b, 'it', { numeric: true, sensitivity: 'base' })
}

/** Brani in ordine alfabetico per nome del file (come li elenca la cartella). */
export function sortTracksByName(tracks: readonly MusicTrack[]): MusicTrack[] {
  return [...tracks].sort((a, b) => compareMusicNames(a.name, b.name))
}

/**
 * Applica l'ordine salvato (nomi dei file, nell'ordine scelto dall'utente).
 * I brani non presenti nell'ordine salvato (file aggiunti dopo) vanno in fondo, in ordine alfabetico;
 * i nomi salvati che non esistono più si ignorano.
 */
export function applyTrackOrder(tracks: readonly MusicTrack[], savedNames: readonly string[]): MusicTrack[] {
  const rank = new Map(savedNames.map((name, i) => [name, i]))
  const known = tracks
    .filter((t) => rank.has(t.name))
    .sort((a, b) => (rank.get(a.name) ?? 0) - (rank.get(b.name) ?? 0))
  const unknown = sortTracksByName(tracks.filter((t) => !rank.has(t.name)))
  return [...known, ...unknown]
}

/** Sposta la voce in posizione `from` alla posizione `to`. Null se gli indici non sono validi o non cambia nulla. */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] | null {
  const inRange = (i: number) => Number.isInteger(i) && i >= 0 && i < items.length
  if (from === to || !inRange(from) || !inRange(to)) return null
  const next = [...items]
  const [moved] = next.splice(from, 1)
  if (moved === undefined) return null
  next.splice(to, 0, moved)
  return next
}
