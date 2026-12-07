import { describe, expect, it } from 'vitest'
import {
  clipToRect,
  copySelection,
  createEdge,
  createNode,
  type Diagram,
  diagramBounds,
  edgeEnds,
  exportFileName,
  hitEdge,
  hitNode,
  moveNodes,
  newDiagram,
  normalizeDiagram,
  pasteFragment,
  recolor,
  removeItems,
} from '../src/shared/diagram'

/** Gli ingressi malformati sono voluti: qui passano come `unknown` e vengono normalizzati. */
const norm = (raw: unknown) => normalizeDiagram(raw as Diagram)

const base = (): Diagram => {
  const d = newDiagram('Test')
  const a = { ...createNode('process', 0, 0), id: 'a' }
  const b = { ...createNode('process', 300, 0), id: 'b' }
  return {
    ...d,
    nodes: [a, b],
    edges: [
      {
        id: 'e1',
        from: 'a',
        to: 'b',
        kind: 'arrow',
        label: '',
        color: null,
        lx: 0,
        ly: 0,
        my: null,
        seg: null,
        bend: null,
        bend2: null,
        bend3: null,
        fromPort: null,
        toPort: null,
      },
    ],
  }
}

describe('normalizeDiagram', () => {
  it('scarta le frecce con nodi mancanti e i nodi senza id', () => {
    const d = norm({
      id: 'x',
      nodes: [{ id: 'a', kind: 'rect' }, { kind: 'rect' } as never, { id: 'a', kind: 'rect' }],
      edges: [
        { id: 'e1', from: 'a', to: 'a', kind: 'arrow' },
        { id: 'e2', from: 'a', to: 'ghost', kind: 'arrow' },
      ],
    })
    expect(d.nodes.map((n) => n.id)).toEqual(['a'])
    expect(d.edges.map((e) => e.id)).toEqual(['e1'])
  })

  it('sostituisce tipi e dimensioni sbagliati con i valori di default', () => {
    const d = norm({
      id: 'x',
      nodes: [{ id: 'a', kind: 'boh' as never, w: -5, x: 'no' as never }],
    })
    expect(d.nodes[0].kind).toBe('process')
    expect(d.nodes[0].w).toBeGreaterThanOrEqual(12)
    expect(d.nodes[0].x).toBe(0)
  })

  it('tronca le righe troppo lunghe', () => {
    const d = norm({ id: 'x', nodes: [{ id: 'a', kind: 'uml-class', lines: ['z'.repeat(999)] }] })
    expect(d.nodes[0].lines[0]).toHaveLength(160)
  })
})

describe('geometria', () => {
  it('clipToRect porta il punto sul bordo', () => {
    const p = clipToRect({ x: 50, y: 50 }, { x: 500, y: 50 }, { x: 0, y: 0, w: 100, h: 100 })
    expect(p.x).toBeCloseTo(100)
    expect(p.y).toBeCloseTo(50)
  })

  it('edgeEnds parte e arriva sui bordi dei due nodi', () => {
    const ends = edgeEnds(base(), base().edges[0])
    expect(ends).not.toBeNull()
    expect(ends?.p1.x).toBeCloseTo(140)
    expect(ends?.p2.x).toBeCloseTo(300)
  })

  it('hitNode trova il nodo sotto il puntatore', () => {
    expect(hitNode(base(), { x: 10, y: 10 })?.id).toBe('a')
    expect(hitNode(base(), { x: 1000, y: 1000 })).toBeNull()
  })

  it('hitEdge trova la freccia vicina', () => {
    expect(hitEdge(base(), { x: 220, y: 28 }, 6)?.id).toBe('e1')
    expect(hitEdge(base(), { x: 220, y: 60 }, 6)).toBeNull()
  })

  it('diagramBounds copre tutti i nodi', () => {
    const b = diagramBounds(base())
    expect(b.x).toBe(0)
    expect(b.w).toBe(440)
  })
})

describe('modifiche', () => {
  it('removeItems elimina anche le frecce collegate', () => {
    const d = removeItems(base(), new Set(['b']))
    expect(d.nodes.map((n) => n.id)).toEqual(['a'])
    expect(d.edges).toHaveLength(0)
  })

  it('moveNodes sposta solo i nodi scelti', () => {
    const d = moveNodes(base(), new Set(['a']), 10, -5)
    expect(d.nodes[0]).toMatchObject({ x: 10, y: -5 })
    expect(d.nodes[1].x).toBe(300)
  })

  it('createEdge collega i due estremi con il tipo scelto', () => {
    const e = createEdge('a', 'b', 'inheritance')
    expect(e).toMatchObject({ from: 'a', to: 'b', kind: 'inheritance' })
  })

  it('exportFileName toglie i caratteri non sicuri', () => {
    expect(exportFileName('Flusso: login / OTP', 'svg')).toBe('Flusso-login-OTP.svg')
    expect(exportFileName('!!!', 'svg')).toBe('diagramma.svg')
  })
})

describe('copia e incolla', () => {
  it('copySelection tiene solo le frecce tra nodi copiati', () => {
    const d = base()
    const c = copySelection(d, new Set(['a']))
    expect(c.nodes.map((n) => n.id)).toEqual(['a'])
    expect(c.edges).toHaveLength(0)
    expect(copySelection(d, new Set(['a', 'b'])).edges).toHaveLength(1)
  })

  it('pasteFragment crea id nuovi, sposta e ricollega le frecce', () => {
    const d = base()
    let n = 0
    const p = pasteFragment(copySelection(d, new Set(['a', 'b'])), 30, 30, () => `id${++n}`)
    expect(p.nodes.map((x) => x.id)).toEqual(['id1', 'id2'])
    expect(p.nodes[0]).toMatchObject({ x: 30, y: 30 })
    expect(p.edges[0]).toMatchObject({ from: 'id1', to: 'id2' })
    expect(d.nodes[0].id).toBe('a')
  })
})

describe('colore e cestino', () => {
  it('recolor cambia solo gli elementi scelti', () => {
    const d = recolor(base(), new Set(['a', 'e1']), 'rose')
    expect(d.nodes[0].color).toBe('rose')
    expect(d.nodes[1].color).toBeNull()
    expect(d.edges[0].color).toBe('rose')
  })

  it('normalizza colori sconosciuti e data di cestino', () => {
    const d = norm({
      id: 'x',
      deletedAt: 'non-data',
      nodes: [{ id: 'a', kind: 'rect', color: 'pinkish' as never }],
    })
    expect(d.nodes[0].color).toBeNull()
    expect(d.deletedAt).toBeNull()
    expect(norm({ id: 'x', deletedAt: '2026-12-07T10:00:00.000Z' }).deletedAt).toBe(
      '2026-12-07T10:00:00.000Z',
    )
  })
})

describe('attore UML', () => {
  it('conserva il tipo attore e le sue dimensioni', () => {
    const d = norm({ id: 'x', nodes: [{ id: 'a', kind: 'actor' }] })
    expect(d.nodes[0].kind).toBe('actor')
    expect(d.nodes[0].h).toBe(86)
  })
})
