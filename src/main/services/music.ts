import { randomUUID } from 'node:crypto'
import { readdir } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  isMusicFile,
  MUSIC_SCHEME,
  type MusicLibrary,
  type MusicTrack,
  musicTitle,
  musicTrackUrl,
} from '@shared/music'
import { net, protocol } from 'electron'
import { checkFolder } from './claude-terminal'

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

/** Serve i brani elencati, con `Range` per il riavvolgimento. Id sconosciuti: 404. */
export function registerMusicProtocol(): void {
  protocol.handle(MUSIC_SCHEME, async (request) => {
    const id = new URL(request.url).pathname.replace(/^\/+/, '')
    const file = tracks.get(id)
    if (!file) return new Response('Brano non trovato', { status: 404 })
    const range = request.headers.get('range')
    return net.fetch(pathToFileURL(file).toString(), range ? { headers: { range } } : {})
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
