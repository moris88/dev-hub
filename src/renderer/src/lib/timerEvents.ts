/** Evento della stessa finestra: avvisa le sezioni che mostrano i countdown di aggiornarsi. */
export const TIMERS_CHANGED_EVENT = 'devhub:timers-changed'

export const notifyTimersChanged = (): void => {
  window.dispatchEvent(new Event(TIMERS_CHANGED_EVENT))
}
