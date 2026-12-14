import type { SeasonId } from '@shared/seasons'
import type { ReactNode } from 'react'

/** Decorazione SVG del periodo: colori fissi della ricorrenza, animazioni CSS di `index.css`. */
export function SeasonArt({ id }: { id: SeasonId }) {
  switch (id) {
    case 'natale':
      return <ChristmasTree />
    case 'halloween':
      return <HalloweenScene />
    case 'estate':
      return <SummerSun />
    case 'pasqua':
      return <EasterEggs />
    case 'carnevale':
      return <CarnivalMask />
  }
}

function Scene({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 220 80" width={220} height={80} aria-hidden="true" focusable="false">
      {children}
    </svg>
  )
}

/** Albero di Natale con palline e luci che lampeggiano a turno. */
function ChristmasTree() {
  const lights: [number, number, string][] = [
    [110, 16, '#fde047'],
    [101, 30, '#f87171'],
    [121, 31, '#60a5fa'],
    [92, 46, '#fde047'],
    [110, 45, '#f87171'],
    [129, 47, '#fde047'],
    [84, 62, '#60a5fa'],
    [102, 60, '#fde047'],
    [120, 62, '#f87171'],
    [138, 62, '#fde047'],
  ]
  const baubles: [number, number, string][] = [
    [114, 34, '#e11d48'],
    [96, 54, '#fbbf24'],
    [124, 56, '#e11d48'],
    [108, 70, '#fbbf24'],
  ]
  return (
    <Scene>
      <rect x="104" y="72" width="12" height="8" fill="#78350f" />
      <polygon points="110,8 130,36 90,36" fill="#15803d" />
      <polygon points="110,22 141,56 79,56" fill="#166534" />
      <polygon points="110,38 152,72 68,72" fill="#15803d" />
      <polygon points="110,0 113,6 110,8 107,6" fill="#fde047" className="season-twinkle" />
      {baubles.map(([x, y, c]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="2.8" fill={c} />
      ))}
      {lights.map(([x, y, c], i) => (
        <circle
          key={`${x}-${y}`}
          cx={x}
          cy={y}
          r="1.9"
          fill={c}
          className="season-twinkle"
          style={{ animationDelay: `${(i * 0.3).toFixed(1)}s` }}
        />
      ))}
    </Scene>
  )
}

/** Zucca con occhi che lampeggiano, luna e pipistrelli che ondeggiano. */
function HalloweenScene() {
  return (
    <Scene>
      <circle cx="186" cy="16" r="10" fill="#fef9c3" />
      <g className="season-bob" style={{ animationDelay: '0s' }}>
        <path d="M22 18 Q28 10 34 18 Q28 15 22 18 Z M34 18 Q40 10 46 18 Q40 15 34 18 Z" fill="#1c1917" />
        <path d="M24 16 L28 19 L30 16 L32 19 L36 16 L34 22 L26 22 Z" fill="#1c1917" />
      </g>
      <g className="season-bob" style={{ animationDelay: '1s' }}>
        <path d="M150 12 Q156 6 160 12 Q164 6 170 12 Q164 14 160 12 Q156 14 150 12 Z" fill="#1c1917" />
      </g>
      <rect x="118" y="34" width="6" height="8" fill="#15803d" />
      <ellipse cx="120" cy="56" rx="26" ry="20" fill="#f97316" />
      <polygon points="108,50 114,50 111,56" fill="#1c1917" className="season-twinkle" />
      <polygon points="126,50 132,50 129,56" fill="#1c1917" className="season-twinkle" />
      <path d="M108 64 Q120 74 132 64 Q120 68 108 64 Z" fill="#1c1917" />
    </Scene>
  )
}

/** Sole con raggi che ruotano e onde in primo piano. */
function SummerSun() {
  const rays = Array.from({ length: 8 }, (_, i) => i * 45)
  return (
    <Scene>
      <g className="season-spin" style={{ transformOrigin: '180px 30px' }}>
        {rays.map((deg) => (
          <line
            key={deg}
            x1="180"
            y1="6"
            x2="180"
            y2="0"
            stroke="#fde047"
            strokeWidth="3"
            strokeLinecap="round"
            transform={`rotate(${deg} 180 30)`}
          />
        ))}
      </g>
      <circle cx="180" cy="30" r="15" fill="#fde047" />
      <path
        d="M0 66 Q20 56 40 66 T80 66 T120 66 T160 66 T220 66 V80 H0 Z"
        fill="#06b6d4"
        opacity="0.7"
        className="season-bob"
      />
      <path
        d="M0 74 Q20 66 40 74 T80 74 T120 74 T160 74 T220 74 V80 H0 Z"
        fill="#0891b2"
        className="season-bob"
        style={{ animationDelay: '1.5s' }}
      />
    </Scene>
  )
}

/** Uova colorate che ondeggiano su un prato. */
function EasterEggs() {
  const eggs: [number, number, string][] = [
    [128, 52, '#f9a8d4'],
    [158, 44, '#fde68a'],
    [190, 54, '#7dd3fc'],
  ]
  return (
    <Scene>
      {eggs.map(([x, y, c], i) => (
        <g key={x} className="season-bob" style={{ animationDelay: `${i * 0.6}s` }}>
          <ellipse cx={x} cy={y} rx="11" ry="14" fill={c} />
          <path d={`M${x - 11} ${y} H${x + 11}`} stroke="#ffffff" strokeWidth="2.5" opacity="0.8" />
          <path d={`M${x - 8} ${y - 6} H${x + 8}`} stroke="#ffffff" strokeWidth="1.5" opacity="0.6" />
        </g>
      ))}
      <path d="M0 80 V70 Q55 62 110 70 T220 70 V80 Z" fill="#65a30d" />
    </Scene>
  )
}

/** Maschera e coriandoli colorati che ondeggiano. */
function CarnivalMask() {
  const confetti: [number, number, string, number][] = [
    [28, 20, '#f43f5e', 20],
    [60, 52, '#facc15', -30],
    [44, 66, '#22d3ee', 45],
    [170, 16, '#a3e635', 60],
    [198, 62, '#f43f5e', -20],
    [150, 70, '#facc15', 15],
  ]
  return (
    <Scene>
      {confetti.map(([x, y, c, r], i) => (
        <rect
          key={`${x}-${y}`}
          x={x}
          y={y}
          width="6"
          height="3"
          fill={c}
          transform={`rotate(${r} ${x} ${y})`}
          className="season-bob"
          style={{ animationDelay: `${i * 0.4}s` }}
        />
      ))}
      <path d="M92 26 Q110 14 128 26 Q124 56 110 60 Q96 56 92 26 Z" fill="#a855f7" />
      <ellipse cx="103" cy="35" rx="5" ry="3.5" fill="#1e1b4b" className="season-twinkle" />
      <ellipse cx="117" cy="35" rx="5" ry="3.5" fill="#1e1b4b" className="season-twinkle" />
      <path d="M104 46 Q110 50 116 46" stroke="#1e1b4b" strokeWidth="2" fill="none" />
    </Scene>
  )
}
