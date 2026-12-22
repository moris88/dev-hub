/** Notifiche dei planning: passi, attese, fine ed errori. Il testo lo scrive l'app, non l'AI. */
import { stepLabel } from '@shared/planning/machine'
import { planningStatus } from '@shared/planning/summary'
import type { PlanningSession } from '@shared/planning/types'
import { notifyApp } from '../app-notify'

const MAX_TITLE = 60

/** Il nome di un planning è la prima riga dei requisiti; senza testo resta generico. */
const nameOf = (session: PlanningSession): string =>
  session.requirements.functional
    .split('\n')
    .find((l) => l.trim())
    ?.trim()
    .slice(0, MAX_TITLE) || 'Planning'

function say(session: PlanningSession, text: string): void {
  void notifyApp(`Planning: ${nameOf(session)}`, text)
}

/** Confronta due versioni della sessione e notifica il cambio di passo, la fine e le attese. */
export function announce(prev: PlanningSession, next: PlanningSession): void {
  if (next.phase === 'completed' && prev.phase !== 'completed') {
    say(next, 'Planning concluso: puoi archiviarlo dalla lista.')
    return
  }
  if (next.step !== prev.step) say(next, `Passo «${stepLabel(next.step, next.scenario)}».`)
  if (planningStatus(next, false) === 'waiting' && planningStatus(prev, false) !== 'waiting')
    say(next, 'In attesa: serve che avvii il prossimo task.')
}

/** Fine di un'operazione dell'AI (bozza pronta da rivedere). */
export function announceDone(session: PlanningSession, text: string): void {
  say(session, text)
}

/** Un'operazione fallita o interrotta; il planning può non essere più leggibile. */
export function announceError(session: PlanningSession | null, message: string): void {
  const text = message.slice(0, 200)
  if (session) say(session, `Errore: ${text}`)
  else void notifyApp('Planning: errore', text)
}
