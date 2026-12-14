import { useCallback, useEffect, useRef } from 'react'

/** Dopo quanti millisecondi di pressione il pulsante passa dal tocco allo scorrimento continuo. */
const HOLD_DELAY_MS = 400
/** Ogni quanti millisecondi si ripete l'azione mentre il pulsante è premuto. */
const HOLD_REPEAT_MS = 100

/**
 * Pulsante con due comportamenti: un tocco esegue `onTap`; tenendolo premuto dopo `HOLD_DELAY_MS`
 * ripete `onHold` ogni `HOLD_REPEAT_MS` finché non si rilascia. Il clic che chiude una pressione
 * prolungata non esegue `onTap`.
 */
export function useHoldRepeat(onTap: () => void, onHold: () => void) {
  const delay = useRef<number | null>(null)
  const repeat = useRef<number | null>(null)
  const fast = useRef(false)

  const stop = useCallback(() => {
    if (delay.current !== null) window.clearTimeout(delay.current)
    if (repeat.current !== null) window.clearInterval(repeat.current)
    delay.current = null
    repeat.current = null
  }, [])

  useEffect(() => stop, [stop])

  const onPointerDown = useCallback(() => {
    fast.current = false
    stop()
    delay.current = window.setTimeout(() => {
      fast.current = true
      onHold()
      repeat.current = window.setInterval(onHold, HOLD_REPEAT_MS)
    }, HOLD_DELAY_MS)
  }, [onHold, stop])

  const onClick = useCallback(() => {
    if (fast.current) {
      fast.current = false
      return
    }
    onTap()
  }, [onTap])

  return {
    onPointerDown,
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onClick,
  }
}
