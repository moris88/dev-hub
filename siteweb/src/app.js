import { Readable } from 'node:stream'
import express from 'express'
import { isDownloadTarget, LATEST_API, RELEASES_PAGE, summarizeRelease } from './release.js'

// Su Vercel questo file è la funzione server: i file di `public/` li serve direttamente la CDN,
// qui arrivano solo gli indirizzi dinamici. In locale `local.js` aggiunge i file statici.
const app = express()
app.disable('x-powered-by')

const CACHE_MS = 10 * 60_000
const GITHUB_TIMEOUT_MS = 5_000
// Il file pesa circa 150 MB: il tempo massimo copre il trasferimento intero.
const DOWNLOAD_TIMEOUT_MS = 10 * 60_000
let cached = null // { at, data }

/** Ultima release, tenuta in memoria 10 minuti: GitHub limita le chiamate senza token a 60 l'ora. */
async function latestRelease() {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.data
  const response = await fetch(LATEST_API, {
    headers: {
      accept: 'application/vnd.github+json',
      'user-agent': 'devhub-site',
    },
    signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`GitHub ha risposto ${response.status}`)
  const data = summarizeRelease(await response.json())
  if (!data) throw new Error('Risposta di GitHub inattesa')
  cached = { at: Date.now(), data }
  return data
}

/** Solo per i test: svuota la cache. */
export const resetReleaseCache = () => {
  cached = null
}

// Anche la CDN di Vercel tiene la risposta 10 minuti e, scaduta, la serve mentre la aggiorna.
const CDN_CACHE = 'public, max-age=0, s-maxage=600, stale-while-revalidate=3600'

app.get('/api/release', async (_req, res) => {
  try {
    res.set('cache-control', CDN_CACHE).json(await latestRelease())
  } catch {
    res
      .status(502)
      .set('cache-control', 'no-store')
      .json({ error: 'Release non disponibile', page: RELEASES_PAGE })
  }
})

// Il file passa dal sito: il server lo legge da GitHub e lo inoltra al browser in streaming.
// Se GitHub non risponde prima dell'invio, si ripiega sul redirect diretto al file (o alla pagina).
app.get('/download/:target', async (req, res) => {
  const { target } = req.params
  if (!isDownloadTarget(target)) {
    res.status(404).type('text').send('Download non trovato.')
    return
  }
  let file = null
  try {
    file = (await latestRelease()).downloads[target] ?? null
  } catch {
    // GitHub non risponde alla lista delle release: si va alla pagina
  }
  if (!file) {
    res.set('cache-control', 'no-store').redirect(302, RELEASES_PAGE)
    return
  }
  let upstream = null
  try {
    upstream = await fetch(file.url, {
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    })
  } catch {
    upstream = null
  }
  if (!upstream?.ok || !upstream.body) {
    res.set('cache-control', 'no-store').redirect(302, file.url)
    return
  }
  res.set({
    'cache-control': 'no-store',
    'content-type': 'application/octet-stream',
    'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`,
  })
  const length = upstream.headers.get('content-length')
  if (length) res.set('content-length', length)
  Readable.fromWeb(upstream.body)
    .on('error', () => res.destroy())
    .pipe(res)
})

app.use((_req, res) => {
  res
    .status(404)
    .type('html')
    .send(
      '<!doctype html><html lang="it"><meta charset="utf-8"><title>Pagina non trovata · Dev Hub</title>' +
        '<p>Pagina non trovata. <a href="/">Torna a Dev Hub</a></p></html>',
    )
})

export default app
