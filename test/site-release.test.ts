import { describe, expect, it } from 'vitest'
// @ts-expect-error JavaScript puro del sito, senza tipi
import { isDownloadTarget, RELEASES_PAGE, summarizeRelease } from '../siteweb/src/release.js'

const asset = (name: string, size = 150 * 1024 * 1024) => ({
  name,
  size,
  browser_download_url: `https://github.com/moris88/dev-hub/releases/download/v1.2.0/${name}`,
})

describe('sito: ultima release', () => {
  it('riduce la risposta di GitHub a versione, pagina e un file per sistema', () => {
    const summary = summarizeRelease({
      tag_name: 'v1.2.0',
      html_url: 'https://github.com/moris88/dev-hub/releases/tag/v1.2.0',
      published_at: '2026-12-12T10:00:00Z',
      assets: [
        asset('Dev-Hub-Setup-1.2.0.exe'),
        asset('Dev-Hub-Setup-1.2.0.exe.blockmap'),
        asset('Dev-Hub-1.2.0-x86_64.AppImage', 170 * 1024 * 1024),
        asset('Dev-Hub-1.2.0-amd64.deb'),
        asset('latest.yml'),
      ],
    })
    expect(summary.version).toBe('1.2.0')
    expect(summary.publishedAt).toBe('2026-12-12T10:00:00Z')
    expect(Object.keys(summary.downloads)).toEqual(['windows', 'linux-appimage', 'linux-deb'])
    expect(summary.downloads.windows).toMatchObject({ name: 'Dev-Hub-Setup-1.2.0.exe', sizeMb: 150 })
    expect(summary.downloads['linux-appimage'].sizeMb).toBe(170)
  })
  it('scarta file con indirizzi fuori dalle release della repo', () => {
    const summary = summarizeRelease({
      tag_name: 'v1.0.0',
      assets: [{ name: 'x.exe', size: 1, browser_download_url: 'https://esempio.it/x.exe' }],
    })
    expect(summary.downloads).toEqual({})
    expect(summary.page).toBe(RELEASES_PAGE)
  })
  it('rifiuta risposte senza forma', () => {
    expect(summarizeRelease(null)).toBeNull()
    expect(summarizeRelease({ message: 'Not Found' })).toBeNull()
  })
  it('accetta solo i download previsti', () => {
    expect(isDownloadTarget('windows')).toBe(true)
    expect(isDownloadTarget('linux-deb')).toBe(true)
    expect(isDownloadTarget('mac')).toBe(false)
    expect(isDownloadTarget('__proto__')).toBe(false)
  })
})
