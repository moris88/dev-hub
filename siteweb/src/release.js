// Logica pura sulle release di GitHub: nessuna dipendenza, così si testa senza server.

export const REPO = 'moris88/dev-hub'
export const RELEASES_PAGE = `https://github.com/${REPO}/releases/latest`
export const LATEST_API = `https://api.github.com/repos/${REPO}/releases/latest`

/** Download offerti dal sito: id nell'indirizzo `/download/<id>` → come riconoscere il file nella release. */
export const DOWNLOAD_TARGETS = {
  windows: { label: 'Windows 11', match: (name) => name.endsWith('.exe') },
  'linux-appimage': { label: 'Linux (AppImage)', match: (name) => name.endsWith('.AppImage') },
  'linux-deb': { label: 'Linux (.deb)', match: (name) => name.endsWith('.deb') },
}

export const isDownloadTarget = (id) => Object.hasOwn(DOWNLOAD_TARGETS, id)

/**
 * Riduce la risposta di GitHub a ciò che serve al sito: versione, pagina e un file per sistema.
 * Ritorna null se la risposta non ha la forma attesa.
 */
export function summarizeRelease(release) {
  if (!release || typeof release !== 'object' || typeof release.tag_name !== 'string') return null
  const assets = Array.isArray(release.assets) ? release.assets : []
  const downloads = {}
  for (const [id, target] of Object.entries(DOWNLOAD_TARGETS)) {
    const asset = assets.find((a) => typeof a?.name === 'string' && target.match(a.name))
    const url = asset?.browser_download_url
    // solo indirizzi di GitHub: il sito non deve mai rimandare altrove
    if (typeof url !== 'string' || !url.startsWith(`https://github.com/${REPO}/releases/download/`)) continue
    downloads[id] = {
      label: target.label,
      name: asset.name,
      url,
      sizeMb: Math.round((Number(asset.size) || 0) / 1024 / 1024),
    }
  }
  return {
    version: release.tag_name.replace(/^v/, ''),
    page: typeof release.html_url === 'string' ? release.html_url : RELEASES_PAGE,
    publishedAt: typeof release.published_at === 'string' ? release.published_at : null,
    downloads,
  }
}
