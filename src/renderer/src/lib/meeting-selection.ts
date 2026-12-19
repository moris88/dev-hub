/** Riunione da mostrare nella sezione Riunioni: la chiede l'indicatore di registrazione della barra. */
export interface MeetingRequest {
  key: string
  id: string
}

type Listener = (request: MeetingRequest) => void

let latest: MeetingRequest | null = null
const listeners = new Set<Listener>()

/** Chiede di aprire una riunione: chi è già montato la riceve subito, gli altri la prendono al montaggio. */
export function requestMeeting(request: MeetingRequest): void {
  latest = request
  for (const listener of listeners) listener(request)
}

/** Legge e svuota la richiesta in attesa (all'apertura della sezione). */
export function takeMeetingRequest(): MeetingRequest | null {
  const request = latest
  latest = null
  return request
}

export function subscribeMeetingRequest(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
