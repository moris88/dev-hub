import { desktopCapturer, session } from 'electron'
import { hasActiveRecording } from './recording'

/** Solo le pagine dell'app possono ricevere l'audio di sistema, non le pagine web esterne. */
function isAppUrl(url: string): boolean {
  const devUrl = process.env.ELECTRON_RENDERER_URL
  return url.startsWith('file://') || (devUrl !== undefined && url.startsWith(devUrl))
}

/**
 * Concede il loopback audio di sistema a `getDisplayMedia`, ma solo durante una registrazione
 * e solo alle pagine dell'app. Il video viene ignorato dal renderer.
 * Nessun altro caso riceve audio: con `callback({})` la richiesta è rifiutata.
 */
export function installSystemAudioHandler(): void {
  session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
    if (!hasActiveRecording() || !request.frame || !isAppUrl(request.frame.url)) {
      callback({})
      return
    }
    const [screen] = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 0, height: 0 },
    })
    if (!screen) {
      callback({})
      return
    }
    callback({ video: screen, audio: 'loopback' })
  })
}
