// Client dell'API del server remoto. Il token arriva dal frammento `#t=` del QR code.
const KEY = 'devhub.remote.token'

export function initToken(): string | null {
  const m = /[#&]t=([A-Za-z0-9_-]+)/.exec(location.hash)
  if (m?.[1]) {
    localStorage.setItem(KEY, m[1])
    history.replaceState(null, '', location.pathname)
  }
  return localStorage.getItem(KEY)
}

export class AuthError extends Error {}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${localStorage.getItem(KEY) ?? ''}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data: unknown = await res.json().catch(() => null)
  const error =
    data && typeof data === 'object' && 'error' in data && typeof data.error === 'string' ? data.error : null
  if (res.status === 401) throw new AuthError(error ?? 'Non autorizzato.')
  if (!res.ok) throw new Error(error ?? `Errore ${res.status}`)
  // I dati arrivano dal nostro server, con la forma dichiarata dal chiamante.
  return data as T
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body: unknown) => request<T>('POST', path, body),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  del: (path: string) => request<{ ok: true }>('DELETE', path),
}

/** Upload di un file come corpo grezzo (nome nell'header). */
export async function uploadFile(file: File, onProgress: (ratio: number) => void): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/files')
    xhr.setRequestHeader('Authorization', `Bearer ${localStorage.getItem(KEY) ?? ''}`)
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name))
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total)
    xhr.onload = () => {
      if (xhr.status < 300) return resolve()
      let message = `Errore ${xhr.status}`
      try {
        message = (JSON.parse(xhr.responseText) as { error?: string }).error ?? message
      } catch {}
      reject(new Error(message))
    }
    xhr.onerror = () => reject(new Error('Connessione interrotta.'))
    xhr.send(file)
  })
}

export interface DownloadState {
  ratio: number
  paused: boolean
}

export interface DownloadHandle {
  /** Ferma la lettura: il server smette di inviare (per la rete il trasferimento si ferma). */
  pause(): void
  resume(): void
  /** Annulla: scarta quanto già ricevuto, senza salvare nulla. */
  stop(): void
  /** Risolve a download salvato o annullato; rifiuta in caso di errore reale. */
  done: Promise<void>
}

export class DownloadCancelled extends Error {}

/**
 * Scarica un file con il token (un link semplice non può mandare l'header), a blocchi.
 * `size` è la dimensione nota dall'elenco, usata se il server non manda Content-Length.
 * Pausa e ripresa fermano e riprendono la lettura del flusso: la rete si regola da sola.
 */
export function startDownload(
  name: string,
  size: number,
  onState: (state: DownloadState) => void,
): DownloadHandle {
  const abort = new AbortController()
  let paused = false
  let stopped = false
  let wake: (() => void) | null = null
  let ratio = 0
  const emit = () => onState({ ratio, paused })

  const done = (async () => {
    const res = await fetch(`/api/files/${encodeURIComponent(name)}`, {
      headers: { Authorization: `Bearer ${localStorage.getItem(KEY) ?? ''}` },
      signal: abort.signal,
    })
    if (!res.ok || !res.body) throw new Error('Download non riuscito.')
    const total = Number(res.headers.get('Content-Length')) || size
    const reader = res.body.getReader()
    const chunks: BlobPart[] = []
    let received = 0
    try {
      for (;;) {
        while (paused && !stopped) await new Promise<void>((resolve) => (wake = resolve))
        if (stopped) throw new DownloadCancelled('Download annullato.')
        const { done: finished, value } = await reader.read()
        if (finished) break
        chunks.push(value)
        received += value.byteLength
        if (total > 0) {
          ratio = Math.min(1, received / total)
          emit()
        }
      }
    } catch (e) {
      await reader.cancel().catch(() => undefined)
      if (stopped) throw new DownloadCancelled('Download annullato.')
      throw e
    }
    ratio = 1
    emit()
    const url = URL.createObjectURL(new Blob(chunks))
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  })()

  emit()
  return {
    pause() {
      if (stopped || paused) return
      paused = true
      emit()
    },
    resume() {
      if (stopped || !paused) return
      paused = false
      wake?.()
      emit()
    },
    stop() {
      if (stopped) return
      stopped = true
      abort.abort()
      wake?.()
    },
    done: done.catch((e: unknown) => {
      if (e instanceof DownloadCancelled || (e instanceof DOMException && e.name === 'AbortError')) return
      throw e
    }),
  }
}
