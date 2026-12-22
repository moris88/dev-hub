/** Dino runner: la logica del gioco mentre si aspetta l'AI. Codice puro, senza React. */

/** Larghezza del campo in unità di gioco (il disegno la scala). */
export const WORLD_W = 600
export const DINO_X = 40
export const DINO_W = 22
export const DINO_H = 30
export const OBSTACLE_H = 26
const JUMP_V = 11
const GRAVITY = 1
const SPEED_START = 5
const SPEED_MAX = 12

export interface Obstacle {
  /** Stabile per tutta la partita (serve come chiave di React). */
  id: number
  x: number
  w: number
}

export interface DinoState {
  /** Altezza dal suolo (0 = a terra). */
  y: number
  vy: number
  obstacles: Obstacle[]
  speed: number
  /** Passi fatti dall'inizio: il punteggio è `distance / 10`. */
  distance: number
  over: boolean
}

export const dinoScore = (state: DinoState): number => Math.floor(state.distance / 10)

export function newDino(): DinoState {
  return { y: 0, vy: 0, obstacles: [], speed: SPEED_START, distance: 0, over: false }
}

/** Un passo di gioco. `jump` chiede il salto, che parte solo da terra. */
export function stepDino(state: DinoState, jump: boolean, random: () => number = Math.random): DinoState {
  if (state.over) return state
  const onGround = state.y === 0
  let vy = jump && onGround ? JUMP_V : state.vy
  let y = state.y + vy
  vy -= GRAVITY
  if (y <= 0) {
    y = 0
    vy = 0
  }
  const speed = Math.min(SPEED_MAX, state.speed + 0.002)
  const moved = state.obstacles.map((o) => ({ ...o, x: o.x - speed })).filter((o) => o.x + o.w > 0)
  // un ostacolo nuovo solo quando l'ultimo è abbastanza lontano; la distanza minima cresce con la velocità
  const last = moved[moved.length - 1]
  const gap = WORLD_W / 2 + random() * (WORLD_W / 2) + speed * 10
  const spawn = (!last || WORLD_W - (last.x + last.w) >= gap) && random() < 0.08
  const obstacles = spawn
    ? [...moved, { id: state.distance + 1, x: WORLD_W, w: 14 + Math.floor(random() * 3) * 7 }]
    : moved
  const hit = obstacles.some((o) => o.x < DINO_X + DINO_W && o.x + o.w > DINO_X && y < OBSTACLE_H)
  return {
    y,
    vy,
    obstacles,
    speed,
    distance: state.distance + 1,
    over: hit,
  }
}
