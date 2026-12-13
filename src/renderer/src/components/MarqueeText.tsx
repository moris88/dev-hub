import { useLayoutEffect, useRef, useState } from 'react'

/**
 * Testo su una riga che scorre da destra a sinistra solo se non ci sta nel suo contenitore.
 * Con «riduci movimento» attivo resta fermo e troncato.
 */
export function MarqueeText({ text, className = '' }: { text: string; className?: string }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const textRef = useRef<HTMLSpanElement>(null)
  const [overflows, setOverflows] = useState(false)

  useLayoutEffect(() => {
    const box = boxRef.current
    const inner = textRef.current
    if (!box || !inner) return
    const measure = () => setOverflows(inner.scrollWidth > box.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  return (
    <div
      ref={boxRef}
      className={`min-w-0 overflow-hidden whitespace-nowrap ${overflows ? '[mask-image:linear-gradient(to_right,transparent,black_12%,black_88%,transparent)]' : ''} ${className}`}
      title={text}
    >
      <span
        ref={textRef}
        className={`inline-block ${overflows ? 'motion-safe:animate-[music-marquee_12s_linear_infinite]' : 'truncate'}`}
      >
        {text}
      </span>
    </div>
  )
}
