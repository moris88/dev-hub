import { randomUUID } from 'node:crypto'
import { open, readdir, stat } from 'node:fs/promises'
import path from 'node:path'
import {
  isMusicFile,
  MUSIC_SCHEME,
  type MusicLibrary,
  type MusicTrack,
  musicTitle,
  musicTrackUrl,
  parseRange,
} from '@shared/music'
import { protocol } from 'electron'
import { checkFolder } from './claude-terminal'

/** Tipo dei brani: l'app accetta solo file .mp3 (vedi `isMusicFile`). */
const MUSIC_MIME = 'audio/mpeg'

/**
 * Brani dell'ultima cartella elencata: id casuale → percorso assoluto.
 * Il renderer riceve e usa solo gli id: il protocollo non apre mai percorsi che passano dal renderer.
 */
let tracks = new Map<string, string>()

/** Va chiamato prima che l'app sia pronta: il protocollo deve dichiarare `stream` per l'audio. */
export function registerMusicScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: MUSIC_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        stream: true,
      },
    },
  ])
}

/**
 * Legge l'intervallo richiesto del brano. Il lettore può cambiare posizione solo se riceve `206`
 * con `Content-Range` e `Accept-Ranges`: senza, il riavvolgimento riparte dall'inizio.
 */
async function readTrack(file: string, header: string | null): Promise<Response> {
  const { size } = await stat(file)
  const range = header ? parseRange(header, size) : null
  if (header && !range) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${size}` },
    })
  }
  const start = range?.start ?? 0
  const end = range?.end ?? size - 1
  const length = size === 0 ? 0 : end - start + 1
  const bytes = Buffer.alloc(length)
  if (length > 0) {
    const handle = await open(file, 'r')
    try {
      await handle.read(bytes, 0, length, start)
    } finally {
      await handle.close()
    }
  }
  const headers: Record<string, string> = {
    'Content-Type': MUSIC_MIME,
    'Accept-Ranges': 'bytes',
    'Content-Length': String(length),
  }
  if (range) headers['Content-Range'] = `bytes ${start}-${end}/${size}`
  return new Response(bytes, { status: range ? 206 : 200, headers })
}

/** Serve i brani elencati, con `Range` per il riavvolgimento. Id sconosciuti: 404. */
export function registerMusicProtocol(): void {
  protocol.handle(MUSIC_SCHEME, async (request) => {
    const id = new URL(request.url).pathname.replace(/^\/+/, '')
    const file = tracks.get(id)
    if (!file) return new Response('Brano non trovato', { status: 404 })
    return readTrack(file, request.headers.get('range'))
  })
}

/** Elenca gli MP3 della cartella (solo il primo livello, in ordine alfabetico) e rinnova gli id. */
export async function listMusicFolder(input: unknown): Promise<MusicLibrary> {
  const folder = await checkFolder(input)
  const entries = await readdir(folder, { withFileTypes: true })
  const names = entries
    .filter((e) => e.isFile() && isMusicFile(e.name))
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b, 'it', { numeric: true, sensitivity: 'base' }))

  const next = new Map<string, string>()
  const list: MusicTrack[] = names.map((name) => {
    const id = randomUUID()
    next.set(id, path.join(folder, name))
    return { id, name, title: musicTitle(name), url: musicTrackUrl(id) }
  })
  tracks = next
  return { folder, tracks: list }
}
