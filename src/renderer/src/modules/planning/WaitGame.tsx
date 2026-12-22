import { DINO_H, DINO_W, DINO_X, dinoScore, newDino, OBSTACLE_H, stepDino, WORLD_W } from '@shared/dino'
import { Gamepad2, RotateCcw, Square } from 'lucide-react'
import { type KeyboardEvent, useEffect, useRef, useState } from 'react'
import { btnSecondary } from '../../components/ui'

const TICK_MS = 40
const GROUND_Y = 120
const WORLD_H = 150

/**
 * Un gioco mentre l'AI ragiona. Parte da solo, si ferma con «Ferma il gioco» e non torna per questa
 * richiesta: alla richiesta successiva il componente si monta di nuovo.
 */
export function WaitGame() {
  const [game, setGame] = useState(newDino)
  const [stopped, setStopped] = useState(false)
  const jumpRef = useRef(false)
  // lo stato vero sta qui; `game` serve solo a ridisegnare
  const world = useRef(game)
  const wrap = useRef<HTMLDivElement>(null)

  // passo fisso a 40 ms, agganciato allo schermo: niente scatti se il browser rallenta
  useEffect(() => {
    if (stopped || game.over) return
    let raf = 0
    let last = performance.now()
    let acc = 0
    const frame = (now: number) => {
      acc = Math.min(acc + now - last, TICK_MS * 5)
      last = now
      let moved = false
      while (acc >= TICK_MS) {
        acc -= TICK_MS
        const jump = jumpRef.current
        jumpRef.current = false
        world.current = stepDino(world.current, jump)
        moved = true
      }
      if (moved) setGame(world.current)
      if (!world.current.over) raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [stopped, game.over])

  const restart = () => {
    world.current = newDino()
    setGame(world.current)
  }

  const jump = () => {
    if (!game.over) jumpRef.current = true
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === ' ' || e.key === 'ArrowUp') {
      e.preventDefault()
      jump()
    }
  }

  if (stopped) return <p className="text-slate-500 text-xs">Gioco fermato. L’AI sta ancora lavorando.</p>

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex w-full max-w-xl flex-wrap items-center gap-3 text-slate-400 text-xs">
        <Gamepad2 size={14} aria-hidden />
        <span>Dino runner · punti {dinoScore(game)}</span>
        <span className="text-slate-600">Spazio, freccia su o clic per saltare</span>
        <button type="button" className={`${btnSecondary} ml-auto`} onClick={() => setStopped(true)}>
          <Square size={13} /> Ferma il gioco
        </button>
      </div>
      <div
        ref={wrap}
        role="button"
        aria-label="Dino runner: premi per saltare"
        tabIndex={0}
        onKeyDown={onKey}
        onPointerDown={jump}
        className="w-full max-w-xl cursor-pointer border border-slate-800 bg-slate-950 focus-visible:outline-emerald-400"
      >
        <svg viewBox={`0 0 ${WORLD_W} ${WORLD_H}`} className="block h-auto w-full" aria-hidden>
          <line
            x1="0"
            x2={WORLD_W}
            y1={GROUND_Y}
            y2={GROUND_Y}
            className="stroke-slate-700"
            strokeWidth="2"
          />
          <rect
            x={DINO_X}
            y={GROUND_Y - game.y - DINO_H}
            width={DINO_W}
            height={DINO_H}
            className="fill-emerald-300"
          />
          {game.obstacles.map((o) => (
            <rect
              key={o.id}
              x={o.x}
              y={GROUND_Y - OBSTACLE_H}
              width={o.w}
              height={OBSTACLE_H}
              className="fill-slate-400"
            />
          ))}
        </svg>
        {game.over && (
          <div className="flex items-center justify-between gap-3 border-slate-800 border-t px-3 py-2 text-sm">
            <span className="text-slate-200">Hai preso un ostacolo: {dinoScore(game)} punti.</span>
            <button type="button" className={btnSecondary} onClick={restart}>
              <RotateCcw size={13} /> Ricomincia
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
