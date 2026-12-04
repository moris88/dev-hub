/** Cattura dello schermo: modalità, rettangolo di selezione e nomi dei file. Puro, senza Electron. */

export type CaptureMode = { kind: 'all' } | { kind: 'screen'; id: string } | { kind: 'region' }

export interface CaptureScreen {
  /** Id dello schermo (quello di Electron, come testo). */
  id: string
  label: string
  primary: boolean
}

/** Rettangolo in pixel dell'immagine catturata (non in pixel CSS: con lo zoom di Windows differiscono). */
export interface CaptureRect {
  x: number
  y: number
  width: number
  height: number
}

/** Lato minimo di una selezione: sotto, un clic involontario non crea un file. */
export const MIN_REGION_SIDE = 4

/** Valida la modalità arrivata dall'interfaccia; `null` se non riconosciuta. */
export function parseCaptureMode(raw: unknown): CaptureMode | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as { kind?: unknown; id?: unknown }
  if (r.kind === 'all') return { kind: 'all' }
  if (r.kind === 'region') return { kind: 'region' }
  if (r.kind === 'screen' && typeof r.id === 'string' && /^\d{1,20}$/.test(r.id))
    return { kind: 'screen', id: r.id }
  return null
}

const whole = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null

/** Rettangolo ricevuto dall'overlay: intero, dentro l'immagine e abbastanza grande; `null` altrimenti. */
export function normalizeRect(raw: unknown, imageWidth: number, imageHeight: number): CaptureRect | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const x0 = whole(r.x)
  const y0 = whole(r.y)
  const w0 = whole(r.width)
  const h0 = whole(r.height)
  if (x0 === null || y0 === null || w0 === null || h0 === null) return null
  const x = Math.min(Math.max(0, x0), imageWidth)
  const y = Math.min(Math.max(0, y0), imageHeight)
  const width = Math.min(w0, imageWidth - x)
  const height = Math.min(h0, imageHeight - y)
  return width >= MIN_REGION_SIDE && height >= MIN_REGION_SIDE ? { x, y, width, height } : null
}

/**
 * Dalla trascinata del mouse (pixel CSS della finestra, in un verso qualsiasi) al rettangolo nei pixel
 * dell'immagine: l'overlay mostra l'istantanea a tutta finestra, quindi basta scalare.
 */
export function selectionRect(
  a: { x: number; y: number },
  b: { x: number; y: number },
  view: { width: number; height: number },
  image: { width: number; height: number },
): CaptureRect | null {
  if (view.width <= 0 || view.height <= 0) return null
  const sx = image.width / view.width
  const sy = image.height / view.height
  return normalizeRect(
    {
      x: Math.min(a.x, b.x) * sx,
      y: Math.min(a.y, b.y) * sy,
      width: Math.abs(a.x - b.x) * sx,
      height: Math.abs(a.y - b.y) * sy,
    },
    image.width,
    image.height,
  )
}

export const screenLabel = (index: number, width: number, height: number, primary: boolean): string =>
  `Schermo ${index + 1} (${width}×${height})${primary ? ' · principale' : ''}`

const two = (n: number) => String(n).padStart(2, '0')

/** `schermata-2026-12-04-153012-<parte>.png`, con data e ora locali. */
export function captureFileName(now: Date, part: string): string {
  const day = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`
  const time = `${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`
  return `schermata-${day}-${time}-${part}.png`
}
