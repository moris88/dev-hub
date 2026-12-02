import { useEffect, useState } from 'react'

/** Data/ora corrente aggiornata ogni `ms` millisecondi (solo se `active`). */
export function useNow(ms = 1000, active = true): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    if (!active) return
    setNow(new Date())
    const id = setInterval(() => setNow(new Date()), ms)
    return () => clearInterval(id)
  }, [ms, active])
  return now
}
