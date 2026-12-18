import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import {
  addClip,
  type ClipHistory,
  clearClips,
  emptyClipHistory,
  filterClips,
  normalizeClipHistory,
  removeClip,
  togglePin,
  trimClipHistory,
} from '@shared/clipboard-history'
import { IPC } from '@shared/ipc'
import { app, BrowserWindow, clipboard } from 'electron'

/** Ogni quanto controllare gli appunti: abbastanza rapido, e il costo è una lettura di testo. */
const POLL_MS = 800

/**
 * Cronologia degli appunti. Sta in userData (non nella cartella dati), quindi non entra nel backup
 * né nella sincronizzazione: resta su questo computer.
 */
const historyFile = () => path.join(app.getPath('userData'), 'clipboard-history.json')

let state: ClipHistory = emptyClipHistory()
let ready: Promise<void> = Promise.resolve()
let timer: NodeJS.Timeout | null = null
/** Ultimo testo visto negli appunti: serve a non registrare due volte la stessa copia. */
let lastText = ''
let writing: Promise<void> = Promise.resolve()
let polling = false

async function load(): Promise<void> {
  try {
    state = normalizeClipHistory(JSON.parse(await fs.readFile(historyFile(), 'utf8')))
  } catch {
    state = emptyClipHistory()
  }
}

/** Scrive in sequenza, con file temporaneo e rinomina: un'interruzione non lascia il file a metà. */
function persist(): void {
  const data = JSON.stringify(state)
  writing = writing
    .then(async () => {
      const file = historyFile()
      await fs.writeFile(`${file}.tmp`, data, { mode: 0o600 })
      await fs.rename(`${file}.tmp`, file)
    })
    .catch(() => undefined)
}

function broadcast(): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(IPC.events.clipboardChanged)
  }
}

function setState(next: ClipHistory): void {
  if (next === state) return
  state = next
  persist()
  broadcast()
}

/** Un solo controllo periodico: registra il testo nuovo copiato, se la registrazione è attiva. */
async function poll(): Promise<void> {
  // Electron 45 legge gli appunti in modo asincrono: niente letture sovrapposte.
  if (polling) return
  polling = true
  try {
    const now = await clipboard.readText()
    if (now === lastText) return
    lastText = now
    if (state.paused) return
    setState(
      addClip(state, now, randomUUID(), new Date().toISOString(), {
        skipPasswords: state.ignorePasswords,
      }),
    )
  } catch {
    // Appunti non leggibili in questo momento (es. bloccati da un'altra app): riprova al giro successivo.
  } finally {
    polling = false
  }
}

/** Avvio: il contenuto già presente negli appunti non viene registrato. */
export async function startClipboardHistory(): Promise<void> {
  ready = load()
  await ready
  lastText = await clipboard.readText().catch(() => '')
  timer = setInterval(() => void poll(), POLL_MS)
}

export function stopClipboardHistory(): void {
  if (timer) clearInterval(timer)
  timer = null
}

/** Voci in ordine (fissate in cima), con ricerca facoltativa. */
export async function listClips(query = ''): Promise<ClipHistory> {
  await ready
  return { ...state, entries: filterClips(state.entries, query) }
}

/** Rimette una voce negli appunti e la porta in cima. Non viene registrata di nuovo. */
export async function copyClip(id: string): Promise<void> {
  await ready
  const entry = state.entries.find((e) => e.id === id)
  if (!entry) return
  await clipboard.writeText(entry.text)
  lastText = entry.text
  setState(addClip(state, entry.text, entry.id, new Date().toISOString()))
}

export async function removeClipEntry(id: string): Promise<void> {
  await ready
  setState(removeClip(state, id))
}

export async function pinClip(id: string): Promise<void> {
  await ready
  setState(togglePin(state, id))
}

export async function clearClipHistory(): Promise<void> {
  await ready
  setState(clearClips(state))
}

/** Preferenze: pausa, filtro password e limite. Valori non validi tornano a quelli precedenti. */
export async function setClipPrefs(input: unknown): Promise<ClipHistory> {
  await ready
  const obj = input && typeof input === 'object' ? (input as Record<string, unknown>) : {}
  const next = normalizeClipHistory({
    entries: state.entries,
    paused: obj.paused ?? state.paused,
    ignorePasswords: obj.ignorePasswords ?? state.ignorePasswords,
    max: obj.max ?? state.max,
  })
  setState(trimClipHistory(next))
  return state
}
