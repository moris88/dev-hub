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

/** Scarica un file con il token (un link semplice non può mandare l'header). */
export async function downloadFile(name: string): Promise<void> {
  const res = await fetch(`/api/files/${encodeURIComponent(name)}`, {
    headers: { Authorization: `Bearer ${localStorage.getItem(KEY) ?? ''}` },
  })
  if (!res.ok) throw new Error('Download non riuscito.')
  const url = URL.createObjectURL(await res.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
