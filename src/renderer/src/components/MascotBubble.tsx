import { useAtom } from 'jotai'
import { useEffect, useRef } from 'react'
import { mascotBubbleAtom } from '../store/mascot'

/** Distanza in px tra il fumetto e il robottino. */
const GAP = 8
/** Posizione della coda rispetto al bordo sinistro del fumetto (px), e metà della sua larghezza. */
const TAIL_X = 24
const TAIL_HALF = 6
/** Larghezza minima del fumetto (px): con la barra chiusa (w-16) il testo andrebbe a capo lettera per lettera. */
const BUBBLE_MIN_WIDTH = 224

/**
 * Fumetto del robottino. Sta sopra il robottino della barra laterale e lo segue quando la barra cambia
 * altezza (per esempio con i terminali aperti): la posizione si aggiorna a ogni fotogramma finché è aperto.
 * Scompare con un clic.
 */
export function MascotBubble() {
  const [bubble, setBubble] = useAtom(mascotBubbleAtom)
  const ref = useRef<HTMLButtonElement>(null)
  const tailRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!bubble) return
    let frame = 0
    const follow = () => {
      const el = ref.current
      const anchor = document.querySelector<SVGElement>('[data-mascot-anchor="sidebar"]')
      if (el && anchor) {
        const r = anchor.getBoundingClientRect()
        el.style.bottom = `${window.innerHeight - r.top + GAP}px`
        // Se possibile il fumetto resta dentro la barra laterale. Con la barra chiusa è troppo stretta
        // per il testo: in quel caso può uscire sull'area di lavoro, con una larghezza minima leggibile.
        const side = anchor.closest('nav[aria-label="Sezioni"]')?.getBoundingClientRect()
        const minLeft = 8
        const sideRight = side ? side.right - 8 : window.innerWidth - 8
        const maxRight = Math.min(Math.max(sideRight, minLeft + BUBBLE_MIN_WIDTH), window.innerWidth - 8)
        el.style.maxWidth = `${maxRight - minLeft}px`
        // Il fumetto si centra sul robottino e la coda cade sul suo centro (anche ai bordi della barra).
        const cx = r.left + r.width / 2
        const width = el.offsetWidth
        const left = Math.min(Math.max(minLeft, cx - TAIL_X - TAIL_HALF), Math.max(minLeft, maxRight - width))
        el.style.left = `${left}px`
        if (tailRef.current) tailRef.current.style.left = `${cx - left - TAIL_HALF}px`
      }
      frame = requestAnimationFrame(follow)
    }
    frame = requestAnimationFrame(follow)
    return () => cancelAnimationFrame(frame)
  }, [bubble])

  if (!bubble) return null
  return (
    <button
      key={bubble.id}
      ref={ref}
      type="button"
      aria-label="Chiudi il fumetto"
      title="Clicca per chiudere"
      onClick={() => setBubble(null)}
      style={{ bottom: 64, left: 12 }}
      className="mascot-pop fixed z-50 max-w-56 border border-slate-600 bg-slate-900 p-3 text-left text-slate-200 text-sm shadow-xl"
    >
      {bubble.title && <span className="mb-0.5 block font-semibold text-emerald-300">{bubble.title}</span>}
      <span className="block">{bubble.body}</span>
      <span
        aria-hidden="true"
        ref={tailRef}
        style={{ left: TAIL_X }}
        className="absolute -bottom-1.5 h-3 w-3 rotate-45 border-slate-600 border-r border-b bg-slate-900"
      />
    </button>
  )
}
