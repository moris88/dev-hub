import { readFileSync } from 'node:fs'
import { rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import {
  type MediaPermission,
  mediaDecisionFor,
  mediaLabel,
  mediaOrigin,
  normalizeMediaPermissions,
  removeMediaDecision,
  setMediaDecision,
} from '@shared/browser-permissions'
import { app, type BrowserWindow, dialog } from 'electron'

/**
 * Microfono e webcam dei siti del browser interno: si chiede all'utente la prima volta, per origine.
 * Le scelte ricordate stanno in userData (per computer, fuori dalla cartella dati e dal backup).
 */
const file = () => path.join(app.getPath('userData'), 'browser-permissions.json')

let cache: MediaPermission[] | null = null
const pending = new Map<string, Promise<boolean>>()

function load(): MediaPermission[] {
  if (cache) return cache
  try {
    cache = normalizeMediaPermissions(JSON.parse(readFileSync(file(), 'utf8')))
  } catch {
    cache = []
  }
  return cache
}

async function store(list: MediaPermission[]): Promise<MediaPermission[]> {
  cache = list
  const tmp = `${file()}.tmp`
  await writeFile(tmp, JSON.stringify(list, null, 2), 'utf8')
  await rename(tmp, file())
  return list
}

export const listMediaPermissions = (): MediaPermission[] => load()

export const removeMediaPermission = (origin: string): Promise<MediaPermission[]> =>
  store(removeMediaDecision(load(), String(origin ?? '')))

/** Controllo sincrono di Chromium: vero solo per le origini già consentite. */
export function mediaAllowed(url: string): boolean {
  const origin = mediaOrigin(url)
  return origin !== null && mediaDecisionFor(load(), origin) === 'allow'
}

async function ask(
  win: BrowserWindow | undefined,
  origin: string,
  types: readonly string[],
): Promise<boolean> {
  const host = new URL(origin).host
  const options = {
    type: 'question' as const,
    title: 'Permesso del sito',
    message: `${host} vuole usare ${mediaLabel(types)}.`,
    detail:
      'Consenti solo ai siti di cui ti fidi. Puoi togliere il permesso in Impostazioni → Generale → Browser.',
    buttons: ['Consenti', 'Blocca'],
    defaultId: 1,
    cancelId: 1,
    checkboxLabel: 'Ricorda la scelta per questo sito',
    checkboxChecked: true,
    noLink: true,
  }
  const { response, checkboxChecked } = win
    ? await dialog.showMessageBox(win, options)
    : await dialog.showMessageBox(options)
  const allow = response === 0
  if (checkboxChecked)
    await store(setMediaDecision(load(), origin, allow ? 'allow' : 'deny', new Date().toISOString()))
  return allow
}

/**
 * Richiesta di microfono/webcam: scelta ricordata se c'è, altrimenti conferma (una sola finestra per
 * origine anche con più richieste insieme). Solo https o localhost.
 */
export function requestMedia(
  win: BrowserWindow | undefined,
  url: string,
  types: readonly string[],
): Promise<boolean> {
  const origin = mediaOrigin(url)
  if (!origin) return Promise.resolve(false)
  const decision = mediaDecisionFor(load(), origin)
  if (decision) return Promise.resolve(decision === 'allow')
  const running = pending.get(origin)
  if (running) return running
  const job = ask(win, origin, types)
    .catch(() => false)
    .finally(() => pending.delete(origin))
  pending.set(origin, job)
  return job
}
