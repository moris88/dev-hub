import { Loader2 } from 'lucide-react'

/** Copre tutta la finestra mentre l'AI analizza il diff: nessun clic o cambio di sezione finché non finisce. */
export function AiBusyOverlay() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="veil-in fixed inset-0 z-[60] grid cursor-wait place-items-center bg-black/75 p-4"
    >
      <div className="flex max-w-md flex-col items-center gap-4 border border-emerald-500/50 bg-panel p-8 text-center">
        <Loader2 size={44} className="animate-spin text-emerald-300" aria-hidden="true" />
        <p className="font-semibold text-lg text-slate-100">Analisi AI in corso…</p>
        <p className="text-slate-400 text-sm">
          L’AI sta leggendo i file JavaScript e TypeScript in stage per proporre il messaggio di commit.
          Attendi: la pagina resta bloccata finché l’analisi non termina.
        </p>
      </div>
    </div>
  )
}
