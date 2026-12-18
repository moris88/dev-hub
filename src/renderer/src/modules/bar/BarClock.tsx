import { useEffect, useState } from 'react'

/** Ogni quanto si rilegge l'orario: il minuto cambia con al più questo ritardo. */
const TICK_MS = 15_000

/** L'orario dentro la barra: «14:05», o ore e minuti uno sopra l'altro sulle barre verticali. */
export function BarClock({ vertical }: { vertical: boolean }) {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), TICK_MS)
    return () => window.clearInterval(id)
  }, [])

  const hours = String(now.getHours()).padStart(2, '0')
  const minutes = String(now.getMinutes()).padStart(2, '0')

  return vertical ? (
    <span className="flex flex-col items-center font-medium text-xs leading-tight tabular-nums">
      <span>{hours}</span>
      <span>{minutes}</span>
    </span>
  ) : (
    <span className="font-medium text-xs tabular-nums">{`${hours}:${minutes}`}</span>
  )
}
