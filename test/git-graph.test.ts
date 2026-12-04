import { layoutGraph } from '@shared/git-graph'
import { describe, expect, it } from 'vitest'

const c = (hash: string, ...parents: string[]) => ({ hash, parents })
const cols = (rows: { column: number }[]) => rows.map((r) => r.column)

describe('git-graph', () => {
  it('una storia lineare sta tutta in una colonna', () => {
    const g = layoutGraph([c('C', 'B'), c('B', 'A'), c('A')])
    expect(cols(g.rows)).toEqual([0, 0, 0])
    expect(g.width).toBe(1)
    expect(g.rows[0]?.up).toEqual([])
    expect(g.rows[0]?.down).toEqual([{ from: 0, to: 0, color: 0 }])
    expect(g.rows[2]?.down).toEqual([])
  })

  it('un ramo che si unisce con un merge (rombo) torna sulla colonna principale', () => {
    // M = merge di B (principale) e C (ramo), entrambi figli di A
    const g = layoutGraph([c('M', 'B', 'C'), c('C', 'A'), c('B', 'A'), c('A')])
    expect(cols(g.rows)).toEqual([0, 1, 0, 0])
    expect(g.width).toBe(2)
    expect(g.rows[0]?.merge).toBe(true)
    // M apre una corsia verso C
    expect(g.rows[0]?.down.some((s) => s.from === 0 && s.to === 1)).toBe(true)
    // B: la corsia di A a destra si ricongiunge a sinistra
    expect(g.rows[2]?.down.some((s) => s.from === 1 && s.to === 0)).toBe(true)
    // A riceve una sola linea
    expect(g.rows[3]?.up).toEqual([{ from: 0, to: 0, color: g.rows[0]?.color }])
  })

  it('due rami paralleli senza merge usano colonne diverse', () => {
    // X e Y sono punte di due rami che partono da A
    const g = layoutGraph([c('X', 'A'), c('Y', 'A'), c('A')])
    expect(cols(g.rows)).toEqual([0, 1, 0])
    expect(g.rows[1]?.up.some((s) => s.from === 0 && s.to === 0)).toBe(true)
    // Y si ricongiunge subito alla corsia di A, che resta a sinistra
    expect(g.rows[1]?.down.some((s) => s.from === 1 && s.to === 0)).toBe(true)
    expect(g.rows[2]?.up).toHaveLength(1)
  })

  it('un commit non ancora caricato lascia la linea aperta', () => {
    const g = layoutGraph([c('B', 'A')])
    expect(g.rows[0]?.down).toEqual([{ from: 0, to: 0, color: 0 }])
  })

  it('un merge octopus apre una corsia per ogni genitore', () => {
    const g = layoutGraph([c('M', 'A', 'B', 'C'), c('A'), c('B'), c('C')])
    expect(g.rows[0]?.down.map((s) => s.to)).toEqual([0, 1, 2])
    expect(g.width).toBe(3)
    expect(cols(g.rows)).toEqual([0, 0, 1, 2])
  })

  it('radici multiple e colori distinti per corsia', () => {
    const g = layoutGraph([c('A'), c('B')])
    expect(cols(g.rows)).toEqual([0, 0])
    const colors = layoutGraph([c('M', 'B', 'C'), c('B'), c('C')]).rows[0]?.down.map((s) => s.color)
    expect(new Set(colors).size).toBe(2)
  })

  it('invariante: ogni colonna sta dentro la larghezza e ogni riga ha i suoi genitori collegati', () => {
    const commits = [
      c('H', 'G', 'F'),
      c('G', 'E'),
      c('F', 'D'),
      c('E', 'C', 'D'),
      c('D', 'B'),
      c('C', 'B'),
      c('B', 'A'),
      c('A'),
    ]
    const g = layoutGraph(commits)
    for (const r of g.rows) {
      expect(r.column).toBeLessThan(g.width)
      for (const s of [...r.up, ...r.down]) {
        expect(s.from).toBeLessThan(g.width)
        expect(s.to).toBeLessThan(g.width)
      }
      const merges = commits.find((x) => x.hash === r.hash)?.parents.length ?? 0
      const fromNode = r.down.filter((s) => s.from === r.column)
      expect(fromNode.length).toBeGreaterThanOrEqual(Math.min(merges, 1))
    }
    expect(g.rows.at(-1)?.down).toEqual([])
  })

  it('input vuoto', () => {
    expect(layoutGraph([])).toEqual({ rows: [], width: 0 })
  })
})
