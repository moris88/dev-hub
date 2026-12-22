import { DINO_X, dinoScore, newDino, OBSTACLE_H, stepDino } from '@shared/dino'
import { describe, expect, it } from 'vitest'

/** Un numero casuale fisso: 0.99 non fa mai comparire ostacoli. */
const never = () => 0.99

describe('Dino runner (puro)', () => {
  it('parte a terra, senza ostacoli', () => {
    const s = newDino()
    expect(s).toMatchObject({ y: 0, obstacles: [], over: false, distance: 0 })
  })

  it('il salto parte da terra e si torna a terra', () => {
    let s = stepDino(newDino(), true, never)
    expect(s.y).toBeGreaterThan(0)
    for (let i = 0; i < 60; i++) s = stepDino(s, false, never)
    expect(s.y).toBe(0)
  })

  it('non salta in aria', () => {
    const up = stepDino(newDino(), true, never)
    const again = stepDino(up, true, never)
    expect(again.vy).toBeLessThan(up.vy)
  })

  it('finisce contro un ostacolo a terra', () => {
    const s = stepDino({ ...newDino(), obstacles: [{ id: 1, x: DINO_X, w: 14 }] }, false, never)
    expect(s.over).toBe(true)
  })

  it('passa sopra un ostacolo se è abbastanza in alto', () => {
    const s = stepDino(
      { ...newDino(), y: OBSTACLE_H + 4, vy: 0, obstacles: [{ id: 1, x: DINO_X, w: 14 }] },
      false,
      never,
    )
    expect(s.over).toBe(false)
  })

  it('il punteggio cresce con la distanza', () => {
    expect(dinoScore({ ...newDino(), distance: 95 })).toBe(9)
  })

  it('una partita finita non cambia più', () => {
    const over = { ...newDino(), over: true, distance: 3 }
    expect(stepDino(over, true, never)).toBe(over)
  })
})
