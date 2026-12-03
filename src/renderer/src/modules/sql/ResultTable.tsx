import { formatCell } from '@shared/sql'

/** Righe mostrate a schermo (il resto si prende con «Copia CSV»). */
export const DISPLAY_ROWS = 1000

export function ResultTable({ columns, rows }: { columns: string[]; rows: unknown[][] }) {
  const shown = rows.length > DISPLAY_ROWS ? rows.slice(0, DISPLAY_ROWS) : rows
  return (
    <table className="w-max min-w-full border-collapse text-left font-mono text-sm" aria-label="Risultati">
      <thead className="sticky top-0 bg-slate-900">
        <tr>
          <th
            scope="col"
            className="border-slate-800 border-b px-2 py-1 text-right font-normal text-slate-500"
          >
            #
          </th>
          {columns.map((c, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: i nomi delle colonne possono ripetersi
            <th
              key={i}
              scope="col"
              className="whitespace-nowrap border-slate-800 border-b px-2 py-1 font-medium"
            >
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {shown.map((row, r) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: le righe non hanno un id
          <tr key={r} className="border-slate-800/60 border-b hover:bg-slate-800/40">
            <td className="px-2 py-1 text-right text-slate-500">{r + 1}</td>
            {row.map((v, c) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: colonne per posizione
              <td
                key={c}
                title={typeof v === 'string' && v.length > 60 ? v : undefined}
                className={`max-w-md truncate px-2 py-1 ${v === null ? 'text-slate-500 italic' : typeof v === 'number' ? 'text-right' : ''}`}
              >
                {formatCell(v)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
