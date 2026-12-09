// Base64 ↔ file (Strumenti → Base64): logica pura, senza dipendenze dal DOM.

/** Oltre questa dimensione il testo base64 diventa troppo pesante da mostrare e copiare. */
export const BASE64_FILE_MAX = 10 * 1024 * 1024

const SIGNATURES: { mime: string; ext: string; bytes: number[] }[] = [
  { mime: 'image/png', ext: 'png', bytes: [0x89, 0x50, 0x4e, 0x47] },
  { mime: 'image/jpeg', ext: 'jpg', bytes: [0xff, 0xd8, 0xff] },
  { mime: 'image/gif', ext: 'gif', bytes: [0x47, 0x49, 0x46, 0x38] },
  { mime: 'image/webp', ext: 'webp', bytes: [0x52, 0x49, 0x46, 0x46] },
  { mime: 'application/pdf', ext: 'pdf', bytes: [0x25, 0x50, 0x44, 0x46] },
  { mime: 'application/zip', ext: 'zip', bytes: [0x50, 0x4b, 0x03, 0x04] },
]

const EXT_BY_MIME: Record<string, string> = {
  'image/svg+xml': 'svg',
  'text/plain': 'txt',
  'application/json': 'json',
  ...Object.fromEntries(SIGNATURES.map((s) => [s.mime, s.ext])),
}

/** Tipo del file dai primi byte (firma); `null` se non riconosciuto. */
export function detectMime(bytes: Uint8Array): { mime: string; ext: string } | null {
  const hit = SIGNATURES.find((s) => s.bytes.every((b, i) => bytes[i] === b))
  return hit ? { mime: hit.mime, ext: hit.ext } : null
}

export const extForMime = (mime: string): string => EXT_BY_MIME[mime] ?? 'bin'

export type ParsedBase64 = { ok: true; mime: string | null; data: string } | { ok: false; error: string }

/** Accetta base64 semplice, URL-safe o data URL (`data:image/png;base64,...`); toglie spazi e a capo. */
export function parseBase64Input(raw: string): ParsedBase64 {
  let text = raw.trim()
  let mime: string | null = null
  const m = /^data:([\w.+-]+\/[\w.+-]+)?(;[\w-]+=[\w-]+)*;base64,/i.exec(text)
  if (m) {
    mime = m[1]?.toLowerCase() ?? null
    text = text.slice(m[0].length)
  } else if (text.startsWith('data:')) return { ok: false, error: 'Data URL senza ;base64.' }
  text = text.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/')
  if (!text) return { ok: false, error: 'Nessun dato.' }
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(text) || text.length % 4 === 1)
    return { ok: false, error: 'Il testo non è base64 valido.' }
  return {
    ok: true,
    mime,
    data: text.padEnd(Math.ceil(text.length / 4) * 4, '='),
  }
}

export const formatBytes = (n: number): string =>
  n < 1024 ? `${n} B` : n < 1024 ** 2 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 ** 2).toFixed(1)} MB`
