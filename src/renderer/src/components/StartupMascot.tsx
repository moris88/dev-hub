import { MASCOT_GREETINGS, pickOther } from '@shared/mascot'
import { MASCOT_SEASON_GREETINGS } from '@shared/mascot-text'
import { seasonOn } from '@shared/seasons'
import { useState } from 'react'
import { Mascot } from './Mascot'

/** Il robottino che saluta nella schermata di avvio, con un benvenuto scelto a caso (anche del periodo). */
export function StartupMascot() {
  const [greeting] = useState(() => {
    const season = seasonOn(new Date())
    const pool = season ? [...MASCOT_GREETINGS, ...MASCOT_SEASON_GREETINGS[season.id]] : MASCOT_GREETINGS
    return pickOther(pool, null) ?? ''
  })
  return (
    <div className="flex items-center gap-3 text-slate-300">
      <Mascot size={40} animated activity="idle" />
      <p className="mascot-pop relative max-w-xs border border-slate-600 bg-slate-900 px-3 py-2 text-left text-slate-200 text-sm">
        {greeting}
        <span
          aria-hidden="true"
          className="absolute -left-1.5 top-1/2 h-3 w-3 -translate-y-1/2 rotate-45 border-slate-600 border-b border-l bg-slate-900"
        />
      </p>
    </div>
  )
}
