import type { MascotPose } from '../store/mascot'
import { MascotProps } from './MascotProps'

/** Il robottino squadrato della barra laterale. Usa il colore del testo (`currentColor`), quindi segue lo stato del pulsante.
 * Con un'attività ogni pezzo si muove a modo suo (classi `mascot-*` in `styles/index.css`). */
export function Mascot({
  size,
  animated,
  activity,
  anchor,
}: {
  size: number
  animated: boolean
  activity: MascotPose
  /** Nome dell'ancora: il fumetto del robottino la segue (vedi MascotBubble). */
  anchor?: string
}) {
  const act = animated ? activity : 'idle'
  const idle = act === 'idle'
  const bob = animated && idle
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      data-mascot-anchor={anchor}
      className={['shrink-0 overflow-visible', bob && 'mascot-bob', !idle && `mascot-act mascot-act-${act}`]
        .filter(Boolean)
        .join(' ')}
    >
      <rect x="11" y="0" width="2" height="3" className="fill-current" />
      <rect x="10" y="0" width="4" height="2" className={`fill-current ${bob ? 'mascot-antenna' : ''}`} />
      <rect x="4" y="3" width="16" height="12" className="fill-slate-900 stroke-current" strokeWidth="1.5" />
      <rect x="7" y="7" width="3" height="3" className={eyeClass(act, animated)} />
      <rect x="14" y="7" width="3" height="3" className={eyeClass(act, animated)} />
      <rect
        x="9"
        y="12"
        width="6"
        height="1.5"
        className={`fill-current ${act === 'sandwich' ? 'mascot-munch' : ''}`}
      />
      <rect x="1" y="7" width="2" height="5" className={`fill-current ${leftArmClass(act)}`} />
      <rect x="21" y="7" width="2" height="5" className={`fill-current ${rightArmClass(act, animated)}`} />
      <rect x="7" y="15" width="3" height="5" className={`fill-current ${legClass(act, 'a')}`} />
      <rect x="14" y="15" width="3" height="5" className={`fill-current ${legClass(act, 'b')}`} />
      <MascotProps activity={act} />
    </svg>
  )
}

/** Gli occhi lampeggiano in ogni attività; dormendo sono chiusi. */
function eyeClass(act: MascotPose, animated: boolean): string {
  if (act === 'nap') return 'fill-current mascot-nap-eye'
  return animated ? 'fill-current mascot-eye' : 'fill-current'
}

/** Le braccia ballano anche con la musica. */
function isDancing(act: MascotPose): boolean {
  return act === 'dance' || act === 'music'
}

function leftArmClass(act: MascotPose): string {
  if (act === 'stretch') return 'mascot-stretch-l'
  if (isDancing(act)) return 'mascot-dance-arm'
  if (act === 'game') return 'mascot-game-hand'
  return ''
}

function rightArmClass(act: MascotPose, animated: boolean): string {
  if (act === 'coffee') return 'mascot-coffee-arm'
  if (act === 'stretch') return 'mascot-stretch-r'
  if (isDancing(act)) return 'mascot-dance-arm'
  if (act === 'game') return 'mascot-game-hand'
  if (animated && (act === 'idle' || act === 'ball')) return 'mascot-wave origin-top'
  return ''
}

function legClass(act: MascotPose, side: 'a' | 'b'): string {
  return act === 'walk' ? `mascot-leg mascot-leg-${side}` : ''
}
