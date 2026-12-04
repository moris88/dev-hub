import type { GraphRow, GraphSegment } from '@shared/git-graph'

export const ROW_HEIGHT = 52
const LANE = 14
const PAD = 9
const RADIUS = 4.5
const MAX_COLUMNS = 10

/** Colori delle corsie: restano leggibili sia sul tema scuro sia su quello chiaro. */
const PALETTE = ['#34d399', '#60a5fa', '#f472b6', '#fbbf24', '#a78bfa', '#22d3ee', '#fb923c', '#a3e635']
const colorOf = (i: number) => PALETTE[i % PALETTE.length] as string

const x = (col: number) => PAD + col * LANE

export const graphWidth = (columns: number) =>
  PAD * 2 + (Math.min(Math.max(columns, 1), MAX_COLUMNS) - 1) * LANE

/** Linea retta o curva dolce tra due colonne, nella metà superiore (`top`) o inferiore della riga. */
function Line({ seg, top }: { seg: GraphSegment; top: boolean }) {
  const mid = ROW_HEIGHT / 2
  const [y1, y2] = top ? [0, mid] : [mid, ROW_HEIGHT]
  const x1 = x(seg.from)
  const x2 = x(seg.to)
  const d =
    x1 === x2
      ? `M${x1} ${y1}L${x2} ${y2}`
      : `M${x1} ${y1}C${x1} ${(y1 + y2) / 2} ${x2} ${(y1 + y2) / 2} ${x2} ${y2}`
  return <path d={d} stroke={colorOf(seg.color)} strokeWidth={2} fill="none" strokeLinecap="round" />
}

/** Un tratto del grafo: le linee della riga e il pallino del commit. Decorativo (il testo ha già le informazioni). */
export function GraphCell({ row, columns }: { row: GraphRow; columns: number }) {
  const w = graphWidth(columns)
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={w}
      height={ROW_HEIGHT}
      viewBox={`0 0 ${w} ${ROW_HEIGHT}`}
      className="shrink-0"
    >
      {row.up.map((s) => (
        <Line key={`u${s.from}-${s.to}`} seg={s} top />
      ))}
      {row.down.map((s) => (
        <Line key={`d${s.from}-${s.to}`} seg={s} top={false} />
      ))}
      <circle
        cx={x(row.column)}
        cy={ROW_HEIGHT / 2}
        r={RADIUS}
        fill={row.merge ? '#0b1120' : colorOf(row.color)}
        stroke={colorOf(row.color)}
        strokeWidth={2}
      />
    </svg>
  )
}
