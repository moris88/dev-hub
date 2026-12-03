import { useCallback, useEffect, useRef, useState } from 'react'

const GRID = 11 // pixel campionati per lato
const CELL = 12 // dimensione a schermo di ogni pixel ingrandito
const LOUPE = GRID * CELL

const hex2 = (n: number) => n.toString(16).padStart(2, '0')

/**
 * Finestra a tutto schermo del contagocce: mostra l'istantanea dello schermo, cursore a croce
 * e lente d'ingrandimento. Clic sinistro = scegli, Esc o clic destro = annulla.
 */
export function ColorPickerOverlay() {
  const imageRef = useRef<HTMLImageElement | null>(null)
  const sampler = useRef<CanvasRenderingContext2D | null>(null)
  const loupe = useRef<HTMLCanvasElement | null>(null)
  const [shot, setShot] = useState<string | null>(null)
  const [point, setPoint] = useState<{ x: number; y: number; hex: string } | null>(null)

  useEffect(() => {
    void window.desktop.colorPicker
      .shot()
      .then((url) => (url ? setShot(url) : void window.desktop.colorPicker.done(null)))
  }, [])

  const onLoad = useCallback(() => {
    const img = imageRef.current
    if (!img) return
    const canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth
    canvas.height = img.naturalHeight
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    ctx?.drawImage(img, 0, 0)
    sampler.current = ctx
  }, [])

  /** Pixel dell'istantanea sotto il puntatore (le coordinate CSS vanno scalate sulla risoluzione reale). */
  const pixelAt = (clientX: number, clientY: number) => {
    const img = imageRef.current
    const ctx = sampler.current
    if (!img || !ctx) return null
    const sx = Math.min(
      img.naturalWidth - 1,
      Math.max(0, Math.floor((clientX / window.innerWidth) * img.naturalWidth)),
    )
    const sy = Math.min(
      img.naturalHeight - 1,
      Math.max(0, Math.floor((clientY / window.innerHeight) * img.naturalHeight)),
    )
    const [r = 0, g = 0, b = 0] = ctx.getImageData(sx, sy, 1, 1).data
    return { sx, sy, hex: `#${hex2(r)}${hex2(g)}${hex2(b)}` }
  }

  const onMove = (e: React.MouseEvent) => {
    const p = pixelAt(e.clientX, e.clientY)
    const ctx = sampler.current
    const target = loupe.current?.getContext('2d')
    if (!p || !ctx || !target) return
    const half = Math.floor(GRID / 2)
    const area = ctx.getImageData(p.sx - half, p.sy - half, GRID, GRID).data
    target.clearRect(0, 0, LOUPE, LOUPE)
    for (let j = 0; j < GRID; j++) {
      for (let i = 0; i < GRID; i++) {
        const k = (j * GRID + i) * 4
        target.fillStyle = `rgb(${area[k]},${area[k + 1]},${area[k + 2]})`
        target.fillRect(i * CELL, j * CELL, CELL, CELL)
      }
    }
    // Mirino sul pixel centrale.
    target.strokeStyle = '#fff'
    target.lineWidth = 2
    target.strokeRect(half * CELL + 1, half * CELL + 1, CELL - 2, CELL - 2)
    target.strokeStyle = '#000'
    target.lineWidth = 1
    target.strokeRect(half * CELL, half * CELL, CELL, CELL)
    setPoint({ x: e.clientX, y: e.clientY, hex: p.hex })
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void window.desktop.colorPicker.done(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // La lente sta sotto-destra al puntatore e si sposta dall'altra parte vicino ai bordi.
  const flipX = point ? point.x + LOUPE + 40 > window.innerWidth : false
  const flipY = point ? point.y + LOUPE + 70 > window.innerHeight : false

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: finestra di prelievo a tutto schermo, gestita col puntatore
    <div
      className="fixed inset-0 select-none overflow-hidden"
      style={{ cursor: 'crosshair' }}
      onMouseMove={onMove}
      onMouseDown={(e) => {
        if (e.button === 2) return void window.desktop.colorPicker.done(null)
        const p = pixelAt(e.clientX, e.clientY)
        void window.desktop.colorPicker.done(p?.hex ?? null)
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {shot && (
        <img
          ref={imageRef}
          src={shot}
          alt=""
          onLoad={onLoad}
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
      )}
      {point && (
        <div
          className="pointer-events-none absolute"
          style={{
            left: flipX ? point.x - LOUPE - 24 : point.x + 24,
            top: flipY ? point.y - LOUPE - 56 : point.y + 24,
            width: LOUPE,
          }}
        >
          <canvas
            ref={loupe}
            width={LOUPE}
            height={LOUPE}
            className="border-2 border-white shadow-[0_0_0_1px_#000]"
            style={{ width: LOUPE, height: LOUPE }}
          />
          <div className="mt-1 flex items-center justify-center gap-2 bg-black/85 px-2 py-1 font-mono text-white text-xs">
            <span className="inline-block h-3 w-3 border border-white" style={{ background: point.hex }} />
            {point.hex} · clic = scegli · Esc = annulla
          </div>
        </div>
      )}
    </div>
  )
}
