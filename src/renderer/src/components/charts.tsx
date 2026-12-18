import { type ReactNode, useState } from 'react'

/** Palette categorica per tema scuro, nell'ordine fisso (non ciclare: oltre le serie previste si raggruppa). */
export const SERIES = {
  blue: '#338ced',
  orange: '#e76624',
  aqua: '#00a888',
  yellow: '#d28e05',
} as const
/** Colore di stato riservato (sempre accompagnato da etichetta testuale). */
export const CRITICAL = '#dc3c3d'
const GRID = '#303030'
const AXIS = '#474747'
const INK2 = '#9c9c9c'

export interface TableData {
  head: string[]
  rows: (string | number)[][]
}

/** Scheda di un grafico: titolo, legenda per 2+ serie, filtri e vista a tabella accessibile. */
export function ChartCard({
  title,
  subtitle,
  legend,
  actions,
  table,
  className = '',
  children,
}: {
  title: string
  subtitle?: string
  legend?: { label: string; color: string }[]
  actions?: ReactNode
  table?: TableData
  className?: string
  children: ReactNode
}) {
  return (
    <section
      className={`flex flex-col border border-slate-800 bg-slate-900/60 p-4 ${className}`}
      aria-label={title}
    >
      <header className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold text-slate-100 text-sm">{title}</h3>
          {subtitle && <p className="text-slate-500 text-xs">{subtitle}</p>}
        </div>
        {actions}
      </header>
      {legend && legend.length > 1 && (
        <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-slate-400 text-xs">
          {legend.map((item) => (
            <li key={item.label} className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5" style={{ background: item.color }} /> {item.label}
            </li>
          ))}
        </ul>
      )}
      <div className="min-h-0 flex-1">{children}</div>
      {table && (
        <details className="mt-3 text-slate-500 text-xs">
          <summary className="cursor-pointer select-none hover:text-slate-300">Mostra come tabella</summary>
          <table className="mt-2 w-full text-left">
            <thead className="text-slate-500">
              <tr>
                {table.head.map((h) => (
                  <th key={h} className="py-1 pr-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-slate-300">
              {table.rows.map((row) => (
                <tr key={String(row[0])}>
                  {row.map((cell, i) => (
                    <td key={`${row[0]}-${table.head[i]}`} className="py-1 pr-3">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </section>
  )
}

export interface BarRow {
  label: string
  value: number
  /** Testo del valore mostrato a destra. */
  text: string
  color?: string
  hint?: string
}

/** Barre orizzontali sottili con etichetta e valore, terminali arrotondati a destra. */
export function HBars({
  rows,
  color = SERIES.blue,
  empty = 'Nessun dato.',
}: {
  rows: BarRow[]
  color?: string
  empty?: string
}) {
  const max = Math.max(...rows.map((r) => r.value), 0)
  if (rows.length === 0 || max === 0)
    return <p className="py-6 text-center text-slate-500 text-sm">{empty}</p>
  return (
    <ul className="space-y-2">
      {rows.map((row) => (
        <li
          key={row.label}
          title={row.hint ?? `${row.label}: ${row.text}`}
          className="group flex items-center gap-3 text-sm"
        >
          <span className="w-32 shrink-0 truncate text-slate-300 group-hover:text-white">{row.label}</span>
          <span className="h-2.5 flex-1 bg-slate-800/60">
            {row.value > 0 && (
              <span
                className="block h-full transition-[filter] group-hover:brightness-125"
                style={{
                  width: `${(row.value / max) * 100}%`,
                  background: row.color ?? color,
                }}
              />
            )}
          </span>
          <span className="w-16 shrink-0 text-right text-slate-300 tabular-nums">{row.text}</span>
        </li>
      ))}
    </ul>
  )
}

/** Barra di avanzamento sottile (0-100). */
export function Meter({
  value,
  color = SERIES.aqua,
  label,
}: {
  value: number
  color?: string
  label: string
}) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-1.5 bg-slate-800"
    >
      <div
        className="h-full"
        style={{
          width: `${Math.min(100, Math.max(0, value))}%`,
          background: color,
        }}
      />
    </div>
  )
}

export interface GroupPoint {
  label: string
  values: number[]
}

const W = 640
const H = 220
const PAD = { l: 34, r: 8, t: 10, b: 24 }

/** Barre raggruppate per periodo (2 serie al massimo), con griglia leggera e tooltip al passaggio. */
export function GroupedBars({
  points,
  series,
  unit = '',
}: {
  points: GroupPoint[]
  series: { label: string; color: string }[]
  unit?: string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const rawMax = Math.max(1, ...points.flatMap((p) => p.values))
  const step = rawMax <= 4 ? 1 : rawMax <= 10 ? 2 : rawMax <= 20 ? 5 : 10
  const max = Math.ceil(rawMax / step) * step
  const ticks = Array.from({ length: max / step + 1 }, (_, i) => i * step)
  const innerW = W - PAD.l - PAD.r
  const innerH = H - PAD.t - PAD.b
  const slot = innerW / Math.max(1, points.length)
  const barW = Math.min(14, (slot - 10) / series.length - 2)
  const y = (v: number) => PAD.t + innerH - (v / max) * innerH
  const cx = (i: number) => PAD.l + slot * i + slot / 2

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Grafico a barre per settimana" className="w-full">
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={PAD.l}
              x2={W - PAD.r}
              y1={y(t)}
              y2={y(t)}
              stroke={t === 0 ? AXIS : GRID}
              strokeWidth={1}
            />
            <text x={PAD.l - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill={INK2}>
              {t}
            </text>
          </g>
        ))}
        {points.map((p, i) => {
          const total = series.length * (barW + 2) - 2
          return (
            <g key={p.label}>
              {hover === i && (
                <rect
                  x={PAD.l + slot * i}
                  y={PAD.t}
                  width={slot}
                  height={innerH}
                  fill="#ffffff"
                  opacity={0.05}
                />
              )}
              {p.values.map((v, k) => {
                const h = (v / max) * innerH
                return v > 0 ? (
                  <path
                    key={series[k]?.label}
                    d={`M${cx(i) - total / 2 + k * (barW + 2)},${y(0)} v${-(h - Math.min(4, h))} q0,${-Math.min(4, h)} ${Math.min(4, barW / 2)},${-Math.min(4, h)} h${barW - 2 * Math.min(4, barW / 2)} q${Math.min(4, barW / 2)},0 ${Math.min(4, barW / 2)},${Math.min(4, h)} v${h - Math.min(4, h)} z`}
                    fill={series[k]?.color}
                  />
                ) : null
              })}
              <text x={cx(i)} y={H - 6} textAnchor="middle" fontSize={11} fill={INK2}>
                {p.label}
              </text>
              {/* biome-ignore lint/a11y/noStaticElementInteractions: area di hover del tooltip; i dati sono nella tabella */}
              <rect
                x={PAD.l + slot * i}
                y={PAD.t}
                width={slot}
                height={innerH + PAD.b}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
              />
            </g>
          )
        })}
      </svg>
      {hover !== null && points[hover] && (
        <div
          role="status"
          className="pointer-events-none absolute top-1 z-10 -translate-x-1/2 border border-slate-600 bg-slate-950 px-2.5 py-1.5 text-xs shadow-lg"
          style={{ left: `${(cx(hover) / W) * 100}%` }}
        >
          <div className="mb-0.5 text-slate-400">Settimana dal {points[hover].label}</div>
          {series.map((s, k) => (
            <div key={s.label} className="flex items-center gap-1.5 text-slate-100">
              <span className="inline-block h-2 w-2" style={{ background: s.color }} /> {s.label}:{' '}
              <b>
                {points[hover]?.values[k]}
                {unit}
              </b>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export interface LinePoint {
  label: string
  values: (number | null)[]
}

/** Linee (2 serie al massimo, una può essere tratteggiata) con griglia leggera e tooltip. */
export function LineChart({
  points,
  series,
  unit = '',
}: {
  points: LinePoint[]
  series: { label: string; color: string; dashed?: boolean }[]
  unit?: string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const rawMax = Math.max(1, ...points.flatMap((p) => p.values.map((v) => v ?? 0)))
  const step = rawMax <= 4 ? 1 : rawMax <= 10 ? 2 : rawMax <= 20 ? 5 : rawMax <= 60 ? 10 : 20
  const max = Math.ceil(rawMax / step) * step
  const ticks = Array.from({ length: max / step + 1 }, (_, i) => i * step)
  const innerW = W - PAD.l - PAD.r
  const innerH = H - PAD.t - PAD.b
  const x = (i: number) => PAD.l + (points.length > 1 ? (innerW * i) / (points.length - 1) : innerW / 2)
  const y = (v: number) => PAD.t + innerH - (v / max) * innerH
  const every = Math.max(1, Math.ceil(points.length / 8))
  const slot = innerW / Math.max(1, points.length - 1)

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Grafico a linee" className="w-full">
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={PAD.l}
              x2={W - PAD.r}
              y1={y(t)}
              y2={y(t)}
              stroke={t === 0 ? AXIS : GRID}
              strokeWidth={1}
            />
            <text x={PAD.l - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill={INK2}>
              {t}
            </text>
          </g>
        ))}
        {points.map((p, i) =>
          i % every === 0 ? (
            <text key={p.label} x={x(i)} y={H - 6} textAnchor="middle" fontSize={11} fill={INK2}>
              {p.label}
            </text>
          ) : null,
        )}
        {series.map((s, k) => {
          const path = points
            .map((p, i) =>
              p.values[k] == null
                ? null
                : `${i === 0 || points[i - 1]?.values[k] == null ? 'M' : 'L'}${x(i)},${y(p.values[k] as number)}`,
            )
            .filter(Boolean)
            .join(' ')
          return (
            <path
              key={s.label}
              d={path}
              fill="none"
              stroke={s.color}
              strokeWidth={2}
              strokeDasharray={s.dashed ? '6 4' : undefined}
            />
          )
        })}
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={PAD.t + innerH} stroke={AXIS} />
            {series.map((s, k) => {
              const v = points[hover]?.values[k]
              return v == null ? null : (
                <circle
                  key={s.label}
                  cx={x(hover)}
                  cy={y(v)}
                  r={4}
                  fill={s.color}
                  stroke="#0f172a"
                  strokeWidth={2}
                />
              )
            })}
          </g>
        )}
        {points.map((p, i) => (
          // biome-ignore lint/a11y/noStaticElementInteractions: area di hover del tooltip; i dati sono nella tabella
          <rect
            key={p.label}
            x={x(i) - slot / 2}
            y={PAD.t}
            width={slot}
            height={innerH + PAD.b}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          />
        ))}
      </svg>
      {hover !== null && points[hover] && (
        <div
          role="status"
          className="pointer-events-none absolute top-1 z-10 -translate-x-1/2 border border-slate-600 bg-slate-950 px-2.5 py-1.5 text-xs shadow-lg"
          style={{ left: `${(x(hover) / W) * 100}%` }}
        >
          <div className="mb-0.5 text-slate-400">{points[hover].label}</div>
          {series.map((s, k) => (
            <div key={s.label} className="flex items-center gap-1.5 text-slate-100">
              <span className="inline-block h-2 w-2" style={{ background: s.color }} /> {s.label}:{' '}
              <b>
                {points[hover]?.values[k] == null
                  ? '—'
                  : `${Math.round((points[hover]?.values[k] as number) * 10) / 10}${unit}`}
              </b>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
