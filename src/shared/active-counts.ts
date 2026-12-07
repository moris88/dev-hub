import type { Alarm } from './alarms'
import type { CountdownTimer } from './timers'

export interface ActiveCounts {
  /** Sveglie accese (anche quelle già suonate ma ancora ricorrenti). */
  alarms: number
  /** Countdown in corso (non in pausa, non finiti). */
  timers: number
}

/** Quante sveglie e quanti countdown sono attivi: il numero che mostra la barra laterale. */
export function countActive(alarms: Alarm[], timers: CountdownTimer[]): ActiveCounts {
  return {
    alarms: alarms.filter((a) => a.enabled).length,
    timers: timers.filter((t) => t.state === 'running').length,
  }
}
