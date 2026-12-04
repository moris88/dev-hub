import { Sparkles } from 'lucide-react'

/** Guida comprimibile: cos'è il rebase guidato con l'AI e come usarlo passo per passo. */
export function RebaseHelp() {
  return (
    <details className="border border-slate-800 p-2 text-slate-300 text-sm">
      <summary className="cursor-pointer text-slate-200">
        <Sparkles size={14} className="mr-1 inline" />
        Come fare un rebase con l’AI
      </summary>
      <div className="mt-2 space-y-2">
        <p>
          <strong>Rebase su un ramo</strong> (la scheda predefinita) fa come «Rebase current branch» di GitHub
          Desktop: scegli il ramo (di solito <code className="font-mono">main</code>), vedi quanti commit del
          tuo ramo verranno riapplicati sopra la sua punta, e avvii. Se c’è un conflitto risolvi i file,
          mettili in stage e premi <strong>Continua</strong> (o <strong>Salta</strong> /{' '}
          <strong>Annulla rebase</strong>); a fine lavoro, se i commit erano già pubblicati, ti propone il
          push forzato. <strong>Riordina i commit</strong> è il rebase interattivo: riordina, unisci, elimina
          o riscrivi i messaggi, anche con l’AI.
        </p>
        <p>
          Il rebase riscrive gli ultimi commit del ramo: puoi riordinarli, unirli, eliminarli o cambiarne il
          messaggio, così la storia resta pulita prima di aprire una pull request. L’AI legge i messaggi e le
          modifiche dei commit e propone un piano; sei tu a rivederlo e a decidere se eseguirlo.
        </p>
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            In <strong>Quali commit</strong> scegli l’intervallo: gli ultimi N commit, quelli non ancora
            pubblicati oppure quelli rispetto a un ramo (es. <code className="font-mono">main</code>), poi
            premi <strong>Carica commit</strong> (massimo 50, niente commit di merge).
          </li>
          <li>
            Premi <strong>Proponi con l’AI</strong>: si apre il riepilogo di cosa viene inviato (file, token
            stimati). Escludi i file che non vuoi mandare; se ci sono possibili segreti vanno esclusi per
            proseguire.
          </li>
          <li>
            Conferma: l’AI propone ordine e azioni (mantieni, riscrivi il messaggio, unisci, elimina) e nuovi
            messaggi coerenti con lo stile della repo e con le regole di Impostazioni → Git. In alto trovi il
            riassunto e gli eventuali avvisi.
          </li>
          <li>
            Controlla il piano: puoi cambiare azioni, ordine e messaggi a mano. Sotto vedi l’anteprima del
            risultato.
          </li>
          <li>
            Se hai modifiche non committate, spunta l’opzione per accantonarle, poi premi{' '}
            <strong>Riscrivi la storia</strong>.
          </li>
          <li>
            In caso di conflitti risolvili, mettili in stage dalla scheda Modifiche e premi{' '}
            <strong>Continua</strong> (oppure <strong>Salta</strong> o <strong>Annulla rebase</strong>).
          </li>
        </ol>
        <p className="text-slate-400 text-xs">
          Prima di ogni rebase viene creato un backup: per tornare indietro usa{' '}
          <code className="font-mono">git reset --hard &lt;ref&gt;</code> con il riferimento mostrato. Se i
          commit sono già pubblicati, dopo il rebase serve un push forzato; sui rami protetti non è permesso.
          Il pulsante dell’AI è disattivato se la repo è segnata come «Non inviare all’AI».
        </p>
      </div>
    </details>
  )
}
