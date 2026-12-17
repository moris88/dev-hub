import type { MascotPose } from '../store/mascot'

/** Gli oggetti che il robottino usa in un'attività, disegnati dentro lo stesso riquadro 24×24. */
export function MascotProps({ activity }: { activity: MascotPose }) {
  switch (activity) {
    case 'coffee':
      return (
        <g className="fill-current">
          <rect x="18" y="15" width="4" height="4" />
          <rect x="22" y="16" width="1" height="2" />
          <rect x="18.5" y="11" width="1" height="2" className="mascot-steam" />
          <rect x="20.5" y="10" width="1" height="2" className="mascot-steam mascot-steam-late" />
        </g>
      )
    case 'sandwich':
      return (
        <g className="fill-current">
          <rect x="0" y="16" width="6" height="1.5" />
          <rect x="0" y="17.5" width="6" height="1" className="opacity-60" />
          <rect x="0" y="18.5" width="6" height="1.5" />
        </g>
      )
    case 'ball':
      return <circle cx="20" cy="20" r="2" className="fill-current mascot-ball" />
    case 'game':
      return (
        <g className="fill-current">
          <rect x="5" y="21" width="14" height="2.5" />
          <rect x="7" y="22" width="1" height="1" className="fill-slate-900" />
          <rect x="16" y="21.6" width="1" height="1" className="fill-slate-900" />
        </g>
      )
    case 'music':
      return (
        <g>
          <path d="M4.5 7 C4.5 -5 19.5 -5 19.5 7" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <rect x="2.5" y="6" width="2.5" height="4" className="fill-current" />
          <rect x="19" y="6" width="2.5" height="4" className="fill-current" />
        </g>
      )
    case 'nap':
      return (
        <text x="17" y="6" fontSize="6" className="fill-current mascot-zz">
          z
        </text>
      )
    default:
      return null
  }
}
