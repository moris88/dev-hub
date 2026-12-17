import { MASCOT_APP_TIPS, MASCOT_TIP_EVERY_MS, pickOther } from '@shared/mascot'
import { useAtomValue } from 'jotai'
import { useEffect, useState } from 'react'
import { settingsAtom } from '../store/atoms'
import { mascotActivityAtom } from '../store/mascot'
import { Mascot } from './Mascot'

/** Il robottino grande in Bacheca e Chat AI: mostra sempre un consiglio d'uso dell'app, che cambia da solo o con un clic. */
export function MascotTipPanel({ bare = false }: { bare?: boolean }) {
  const animated = useAtomValue(settingsAtom).mascot.motion
  const pose = useAtomValue(mascotActivityAtom)
  const [tip, setTip] = useState(() => pickOther(MASCOT_APP_TIPS, null) ?? '')

  useEffect(() => {
    const timer = window.setInterval(
      () => setTip((t) => pickOther(MASCOT_APP_TIPS, t) ?? t),
      MASCOT_TIP_EVERY_MS,
    )
    return () => window.clearInterval(timer)
  }, [])

  const nextTip = () => setTip((t) => pickOther(MASCOT_APP_TIPS, t) ?? t)

  return (
    <section
      aria-label="Consiglio del robottino"
      className={`flex items-center gap-5 ${bare ? '' : 'border border-slate-800 bg-panel p-4'}`}
    >
      <div className="shrink-0 text-slate-200">
        <Mascot size={80} animated={animated} activity={pose} />
      </div>
      <button
        type="button"
        key={tip}
        onClick={nextTip}
        className="mascot-pop relative min-w-0 flex-1 border border-slate-600 bg-slate-900 px-4 py-3 text-left text-slate-200 text-sm"
      >
        <span className="block">{tip}</span>
        <span className="mt-1 block text-slate-500 text-xs">Clic per un altro consiglio</span>
        <span
          aria-hidden="true"
          className="absolute top-1/2 -left-1.5 h-3 w-3 -translate-y-1/2 rotate-45 border-slate-600 border-b border-l bg-slate-900"
        />
      </button>
    </section>
  )
}
