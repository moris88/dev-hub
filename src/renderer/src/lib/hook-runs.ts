import { stripAnsi } from '@shared/ansi'
import { useSyncExternalStore } from 'react'

/**
 * Operazioni Git con hook in corso, tenute fuori dai componenti: cambiando scheda il componente si smonta,
 * ma il comando continua nel main e il suo output e lo stato di «in corso» restano qui, così si ritrovano
 * quando si torna alla scheda. Ogni operazione ha una «scope» (es. `<repoId>:commit`).
 */
export interface HookRunState {
  runId: string
  /** Azione in corso (es. `push`), per ritrovarla quando si torna alla scheda. */
  action?: string
  /** Output accumulato per id di hook (o per fase nativa). */
  live: Record<string, string>
}

const runs = new Map<string, HookRunState>()
const scopeOfRun = new Map<string, string>()
const listeners = new Set<() => void>()
/** Ponte su cui è agganciato l'ascolto: se cambia (es. nei test), ci si riaggancia. */
let listeningOn: typeof window.desktop | undefined

function emit(): void {
  for (const listener of listeners) listener()
}

function ensureListening(): void {
  if (listeningOn === window.desktop) return
  listeningOn = window.desktop
  window.desktop.onGitOutput((event) => {
    const scope = scopeOfRun.get(event.runId)
    const current = scope === undefined ? undefined : runs.get(scope)
    if (scope === undefined || !current) return
    // Si ripulisce tutto il testo accumulato: un codice colore può arrivare spezzato in due eventi.
    const text = stripAnsi((current.live[event.hookId] ?? '') + event.text)
    runs.set(scope, {
      runId: current.runId,
      action: current.action,
      live: { ...current.live, [event.hookId]: text },
    })
    emit()
  })
}

/**
 * Avvia un'operazione con output in diretta: `run` riceve il `runId` da passare al main.
 * `action` dice che cosa è in corso (es. `push`): chi torna alla scheda lo legge da qui.
 */
export async function runWithOutput<T>(
  scope: string,
  run: (runId: string) => Promise<T>,
  action?: string,
): Promise<T> {
  ensureListening()
  const runId = crypto.randomUUID()
  runs.set(scope, { runId, action, live: {} })
  scopeOfRun.set(runId, scope)
  emit()
  try {
    return await run(runId)
  } finally {
    scopeOfRun.delete(runId)
    if (runs.get(scope)?.runId === runId) runs.delete(scope)
    emit()
  }
}

/** Interrompe l'operazione in corso nella scope: il main ferma i comandi e non passa ai successivi. */
export function cancelRunWithOutput(scope: string): void {
  const current = runs.get(scope)
  if (current) void window.desktop.git.cancelRun(current.runId)
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Operazione in corso nella scope (o `undefined`), aggiornata in diretta. */
export function useHookRun(scope: string): HookRunState | undefined {
  return useSyncExternalStore(subscribe, () => runs.get(scope))
}
