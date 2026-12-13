import { useEffect, useState } from 'react'

/** Restituisce `value` solo dopo `delayMs` millisecondi senza nuove modifiche (evita il lavoro a ogni tasto). */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs])
  return settled
}
