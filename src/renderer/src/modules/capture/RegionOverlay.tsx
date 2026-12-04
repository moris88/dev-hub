import { type CaptureRect, selectionRect } from '@shared/capture'
import { useCallback, useEffect, useRef, useState } from 'react'

interface Shot {
  url: string
  width: number
  height: number
}
type Point = { x: number; y: number }

/**
 * Finestra a tutto schermo per scegliere una porzione: mostra l'istantanea «congelata» dello schermo,
 * si trascina un rettangolo e al rilascio la porzione viene salvata. Esc o clic destro annullano.
 */
export function RegionOverlay() {
  const [shot, setShot] = useState<Shot | null>(null)
  const [from, setFrom] = useState<Point | null>(null)
  const [to, setTo] = useState<Point | null>(null)
  const finished = useRef(false)

  const finish = useCallback((rect: CaptureRect | null) => {
    if (finished.current) return
    finished.current = true
    void window.desktop.capture.done(rect)
  }, [])

  useEffect(() => {
    void window.desktop.capture.shot().then((s) => {
      if (s) setShot(s)
      else finish(null)
    })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [finish])

  const view = () => ({ width: window.innerWidth, height: window.innerHeight })
  const box =
    from && to
      ? {
          left: Math.min(from.x, to.x),
          top: Math.min(from.y, to.y),
          width: Math.abs(from.x - to.x),
          height: Math.abs(from.y - to.y),
        }
      : null
  const pixels = from && to && shot ? selectionRect(from, to, view(), shot) : null

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: finestra di selezione a tutto schermo, gestita col puntatore
    <div
      className="fixed inset-0 select-none overflow-hidden"
      style={{ cursor: 'crosshair' }}
      onContextMenu={(e) => e.preventDefault()}
      onMouseDown={(e) => {
        if (e.button === 2) return finish(null)
        setFrom({ x: e.clientX, y: e.clientY })
        setTo({ x: e.clientX, y: e.clientY })
      }}
      onMouseMove={(e) => from && setTo({ x: e.clientX, y: e.clientY })}
      onMouseUp={(e) => {
        if (!from || !shot) return
        finish(selectionRect(from, { x: e.clientX, y: e.clientY }, view(), shot))
      }}
    >
      {shot && (
        <img
          src={shot.url}
          alt=""
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
      )}
      {/* Velo scuro fuori dalla selezione: l'ombra enorme del rettangolo copre tutto il resto. */}
      {box ? (
        <div
          className="pointer-events-none absolute border border-white"
          style={{ ...box, boxShadow: '0 0 0 9999px rgba(0,0,0,0.5)' }}
        />
      ) : (
        <div className="pointer-events-none absolute inset-0 bg-black/40" />
      )}
      <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 bg-black/80 px-3 py-1 text-white text-xs">
        {pixels
          ? `${pixels.width} × ${pixels.height} px · rilascia per salvare`
          : 'Trascina per scegliere la porzione'}{' '}
        · Esc = annulla
      </div>
    </div>
  )
}
