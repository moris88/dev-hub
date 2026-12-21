import { useEffect } from 'react'

/**
 * Navigazione da tastiera delle slide: frecce, PagSu/PagGiù, barra spaziatrice, Home/Fine.
 * Esc chiama `onEscape` (es. chiude la presentazione). Ignorato mentre si scrive in un campo.
 */
export function useSlideKeys(
  count: number,
  index: number,
  go: (index: number) => void,
  onEscape?: () => void,
): void {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const last = Math.max(0, count - 1)
      switch (event.key) {
        case 'ArrowRight':
        case 'ArrowDown':
        case 'PageDown':
        case ' ':
          event.preventDefault()
          if (index < last) go(index + 1)
          break
        case 'ArrowLeft':
        case 'ArrowUp':
        case 'PageUp':
          event.preventDefault()
          if (index > 0) go(index - 1)
          break
        case 'Home':
          go(0)
          break
        case 'End':
          go(last)
          break
        case 'Escape':
          onEscape?.()
          break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [count, index, go, onEscape])
}
