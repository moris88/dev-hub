/** Riga «Cartella attiva»: la cartella di lavoro che la sezione sta usando, nello stile di Planning. */
export function ActiveFolder({
  folder,
  empty = 'nessuna cartella di lavoro',
}: {
  folder: string
  empty?: string
}) {
  return (
    <p className="w-full min-w-0 break-all text-slate-300 text-sm">
      Cartella attiva:{' '}
      {folder ? (
        <span className="font-mono text-emerald-300">{folder}</span>
      ) : (
        <span className="text-slate-500">{empty}</span>
      )}
    </p>
  )
}
