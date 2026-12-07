import { newId } from './factories'

/** Colori delle forme e delle frecce: nomi fissi, così le classi Tailwind restano complete nel bundle. */
export const DIAGRAM_COLORS = ['sky', 'emerald', 'amber', 'rose', 'violet'] as const
export type DiagramColor = (typeof DIAGRAM_COLORS)[number]
export const DIAGRAM_COLOR_LABEL: Record<DiagramColor, string> = {
  sky: 'Azzurro',
  emerald: 'Verde',
  amber: 'Ambra',
  rose: 'Rosa',
  violet: 'Viola',
}
const isColor = (v: unknown): v is DiagramColor => (DIAGRAM_COLORS as readonly unknown[]).includes(v)

/** Diagrammi: forme e frecce con geometria pura (niente DOM), usati da editor e test. */

export const DIAGRAM_KINDS = [
  'process',
  'decision',
  'terminal',
  'data',
  'uml-class',
  'actor',
  'state',
  'state-start',
  'state-end',
  'er-table',
  'database',
  'lifeline',
  'cloud',
  'server',
  'queue',
  'external',
  'rect',
  'ellipse',
  'note',
  'text',
] as const
export type DiagramKind = (typeof DIAGRAM_KINDS)[number]

export const EDGE_KINDS = [
  'arrow',
  'dashed-arrow',
  'line',
  'dashed-line',
  'inheritance',
  'composition',
  'aggregation',
  'dependency',
  'message',
  'bidirectional',
  'elbow',
  'elbow-arrow',
] as const
export type EdgeKind = (typeof EDGE_KINDS)[number]

export type PaletteGroup = 'Flowchart' | 'UML' | 'Stati' | 'Relazionale' | 'Architettura' | 'Base'

export const KIND_META: Record<DiagramKind, { label: string; group: PaletteGroup; w: number; h: number }> = {
  process: { label: 'Processo', group: 'Flowchart', w: 140, h: 56 },
  decision: { label: 'Decisione', group: 'Flowchart', w: 140, h: 80 },
  terminal: { label: 'Inizio/Fine', group: 'Flowchart', w: 140, h: 44 },
  data: { label: 'Dati', group: 'Flowchart', w: 140, h: 56 },
  'uml-class': { label: 'Classe', group: 'UML', w: 180, h: 80 },
  actor: { label: 'Attore', group: 'UML', w: 60, h: 86 },
  state: { label: 'Stato', group: 'Stati', w: 140, h: 56 },
  'state-start': { label: 'Iniziale', group: 'Stati', w: 24, h: 24 },
  'state-end': { label: 'Finale', group: 'Stati', w: 24, h: 24 },
  'er-table': { label: 'Tabella', group: 'Relazionale', w: 180, h: 80 },
  database: { label: 'Database', group: 'Relazionale', w: 120, h: 72 },
  lifeline: { label: 'Linea di vita', group: 'UML', w: 120, h: 360 },
  cloud: { label: 'Cloud', group: 'Architettura', w: 150, h: 84 },
  server: { label: 'Server', group: 'Architettura', w: 130, h: 76 },
  queue: { label: 'Coda', group: 'Architettura', w: 160, h: 44 },
  external: { label: 'Sistema esterno', group: 'Architettura', w: 150, h: 64 },
  rect: { label: 'Rettangolo', group: 'Base', w: 140, h: 70 },
  ellipse: { label: 'Ellisse', group: 'Base', w: 140, h: 70 },
  note: { label: 'Nota', group: 'Base', w: 160, h: 80 },
  text: { label: 'Testo', group: 'Base', w: 120, h: 28 },
}

export const EDGE_META: Record<EdgeKind, string> = {
  arrow: 'Freccia',
  'dashed-arrow': 'Freccia tratteggiata',
  line: 'Linea',
  'dashed-line': 'Linea tratteggiata',
  inheritance: 'Ereditarietà',
  composition: 'Composizione',
  aggregation: 'Aggregazione',
  dependency: 'Dipendenza',
  message: 'Messaggio (sequenza)',
  bidirectional: 'Bidirezionale',
  elbow: 'Linea ad angolo',
  'elbow-arrow': 'Freccia ad angolo',
}

/** Tipi di nodo che mostrano un elenco di righe (attributi, colonne) sotto l'intestazione. */
export const LISTED_KINDS: DiagramKind[] = ['uml-class', 'er-table']
const HEADER_H = 28
const LINE_H = 18

export const DIAGRAM_TITLE_MAX = 120
export const DIAGRAM_TEXT_MAX = 300
export const DIAGRAM_LINE_MAX = 160
export const DIAGRAM_LINES_MAX = 40
export const DIAGRAM_MAX_NODES = 400
export const DIAGRAM_MAX_EDGES = 800

export interface DiagramNode {
  id: string
  kind: DiagramKind
  x: number
  y: number
  w: number
  h: number
  label: string
  /** Righe sotto l'intestazione per classi UML e tabelle. */
  lines: string[]
  /** Colore scelto; null = colore predefinito dell'app. */
  color: DiagramColor | null
}

/** Estremi di una linea libera, in coordinate del diagramma. */
export interface Segment {
  x1: number
  y1: number
  x2: number
  y2: number
}

/** Punti di attacco di una freccia sui lati del blocco. */
export const PORTS = ['n', 'e', 's', 'w'] as const
export type Port = (typeof PORTS)[number]

/** Posizione di un punto di attacco sul bordo del rettangolo. */
export function portPoint(r: Rect, port: Port): Point {
  if (port === 'n') return { x: r.x + r.w / 2, y: r.y }
  if (port === 's') return { x: r.x + r.w / 2, y: r.y + r.h }
  if (port === 'e') return { x: r.x + r.w, y: r.y + r.h / 2 }
  return { x: r.x, y: r.y + r.h / 2 }
}

export interface DiagramEdge {
  id: string
  /** Null per le linee libere, non collegate a nessun blocco. */
  from: string | null
  to: string | null
  /** Estremi della linea libera (solo quando from e to sono null). */
  seg: Segment | null
  kind: EdgeKind
  label: string
  color: DiagramColor | null
  /** Spostamento dell'etichetta rispetto al punto medio della freccia. */
  lx: number
  ly: number
  /** Altezza del messaggio di sequenza (solo kind `message`); null = a metà tra i due nodi. */
  my: number | null
  /** Posizione della piega delle linee ad angolo (x o y secondo l'orientamento); null = a metà. */
  bend: number | null
  /** Seconda coordinata della piega: sposta il tratto orizzontale (o verticale) in entrambe le direzioni. */
  bend2: number | null
  /** Terza piega: sposta il tratto che entra nel blocco d'arrivo. */
  bend3: number | null
  /** Lato del blocco da cui parte la freccia; null = punto automatico (verso l'altro estremo). */
  fromPort: Port | null
  /** Lato del blocco su cui arriva la freccia; null = punto automatico. */
  toPort: Port | null
}

export interface Diagram {
  id: string
  title: string
  nodes: DiagramNode[]
  edges: DiagramEdge[]
  createdAt: string
  updatedAt: string
  /** Data dello spostamento nel Cestino; null = attivo. */
  deletedAt: string | null
}

/** Elementi copiati: gli id sono nuovi a ogni incolla. */
export interface DiagramFragment {
  nodes: DiagramNode[]
  edges: DiagramEdge[]
}

export interface Point {
  x: number
  y: number
}
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

const str = (v: unknown, max: number, fallback = ''): string =>
  typeof v === 'string' ? v.slice(0, max) : fallback
const num = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback
const isoOr = (v: unknown, fallback: string): string =>
  typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : fallback
const isKind = (v: unknown): v is DiagramKind => (DIAGRAM_KINDS as readonly unknown[]).includes(v)
const isEdgeKind = (v: unknown): v is EdgeKind => (EDGE_KINDS as readonly unknown[]).includes(v)

export function createNode(kind: DiagramKind, x: number, y: number): DiagramNode {
  const meta = KIND_META[kind]
  return { id: newId(), kind, x, y, w: meta.w, h: meta.h, label: meta.label, lines: [], color: null }
}

export function createEdge(from: string, to: string, kind: EdgeKind): DiagramEdge {
  return {
    id: newId(),
    from,
    to,
    kind,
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
  }
}

/** Linea o freccia libera: non collegata a nessun blocco. */
export function createFreeEdge(seg: Segment, kind: EdgeKind): DiagramEdge {
  return {
    id: newId(),
    from: null,
    to: null,
    seg,
    kind,
    label: '',
    color: null,
    lx: 0,
    ly: 0,
    my: null,
    bend: null,
    bend2: null,
    bend3: null,
    fromPort: null,
    toPort: null,
  }
}

export function newDiagram(title: string): Diagram {
  const now = new Date().toISOString()
  return {
    id: newId(),
    title: str(title, DIAGRAM_TITLE_MAX, 'Diagramma'),
    nodes: [],
    edges: [],
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  }
}

/** File vecchi o modificati a mano: campi mancanti o sbagliati tornano a valori sicuri, i riferimenti rotti si scartano. */
const parsePort = (v: unknown): Port | null =>
  (PORTS as readonly unknown[]).includes(v) ? (v as Port) : null

const parseSegment = (v: unknown): Segment | null => {
  if (!v || typeof v !== 'object') return null
  const s = v as Record<string, unknown>
  const ok = [s.x1, s.y1, s.x2, s.y2].every((n) => typeof n === 'number' && Number.isFinite(n))
  return ok ? { x1: s.x1 as number, y1: s.y1 as number, x2: s.x2 as number, y2: s.y2 as number } : null
}

export function normalizeDiagram(raw: Partial<Diagram>): Diagram {
  const created = isoOr(raw.createdAt, new Date(0).toISOString())
  const nodes: DiagramNode[] = []
  const seen = new Set<string>()
  for (const r of Array.isArray(raw.nodes) ? raw.nodes : []) {
    if (nodes.length >= DIAGRAM_MAX_NODES) break
    if (!r || typeof r.id !== 'string' || !r.id || seen.has(r.id)) continue
    seen.add(r.id)
    const kind: DiagramKind = isKind(r.kind) ? r.kind : 'process'
    const meta = KIND_META[kind]
    nodes.push({
      id: r.id,
      kind,
      x: num(r.x, 0),
      y: num(r.y, 0),
      w: Math.max(12, num(r.w, meta.w)),
      h: Math.max(12, num(r.h, meta.h)),
      label: str(r.label, DIAGRAM_TEXT_MAX),
      lines: (Array.isArray(r.lines) ? r.lines : [])
        .filter((l): l is string => typeof l === 'string')
        .slice(0, DIAGRAM_LINES_MAX)
        .map((l) => l.slice(0, DIAGRAM_LINE_MAX)),
      color: isColor(r.color) ? r.color : null,
    })
  }
  const edges: DiagramEdge[] = []
  const edgeIds = new Set<string>()
  for (const r of Array.isArray(raw.edges) ? raw.edges : []) {
    if (edges.length >= DIAGRAM_MAX_EDGES) break
    if (!r || typeof r.id !== 'string' || !r.id || edgeIds.has(r.id)) continue
    const seg = parseSegment(r.seg)
    const free = r.from == null && r.to == null
    const valid = free ? seg !== null : seen.has(r.from as string) && seen.has(r.to as string)
    if (!valid) continue
    edgeIds.add(r.id)
    edges.push({
      id: r.id,
      from: free ? null : (r.from as string),
      to: free ? null : (r.to as string),
      seg: free ? seg : null,
      kind: isEdgeKind(r.kind) ? r.kind : 'arrow',
      label: str(r.label, DIAGRAM_TEXT_MAX),
      lx: num(r.lx, 0),
      ly: num(r.ly, 0),
      my: typeof r.my === 'number' && Number.isFinite(r.my) ? Math.round(r.my) : null,
      bend: typeof r.bend === 'number' && Number.isFinite(r.bend) ? Math.round(r.bend) : null,
      bend2: typeof r.bend2 === 'number' && Number.isFinite(r.bend2) ? Math.round(r.bend2) : null,
      bend3: typeof r.bend3 === 'number' && Number.isFinite(r.bend3) ? Math.round(r.bend3) : null,
      fromPort: parsePort(r.fromPort),
      toPort: parsePort(r.toPort),
      color: isColor(r.color) ? r.color : null,
    })
  }
  return {
    id: str(raw.id, 64, ''),
    title: str(raw.title, DIAGRAM_TITLE_MAX, 'Diagramma') || 'Diagramma',
    nodes,
    edges,
    createdAt: created,
    updatedAt: isoOr(raw.updatedAt, created),
    deletedAt:
      typeof raw.deletedAt === 'string' && !Number.isNaN(Date.parse(raw.deletedAt)) ? raw.deletedAt : null,
  }
}

/** Rettangolo effettivo: le classi e le tabelle crescono con il numero di righe. */
export function nodeRect(n: DiagramNode): Rect {
  const h = LISTED_KINDS.includes(n.kind) ? Math.max(n.h, HEADER_H + n.lines.length * LINE_H + 10) : n.h
  return { x: n.x, y: n.y, w: n.w, h }
}

export const headerHeight = (): number => HEADER_H
export const lineHeight = (): number => LINE_H

export const centerOf = (r: Rect): Point => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 })

/** Punto sul bordo del rettangolo, nella direzione di `toward` a partire dal centro. */
export function clipToRect(center: Point, toward: Point, r: Rect): Point {
  const dx = toward.x - center.x
  const dy = toward.y - center.y
  if (dx === 0 && dy === 0) return center
  const tx = dx !== 0 ? r.w / 2 / Math.abs(dx) : Number.POSITIVE_INFINITY
  const ty = dy !== 0 ? r.h / 2 / Math.abs(dy) : Number.POSITIVE_INFINITY
  const t = Math.min(tx, ty)
  return { x: center.x + dx * t, y: center.y + dy * t }
}

/** Estremi di una freccia: partono e arrivano sul bordo dei due nodi. */
const LABEL_CHAR_W = 7.2

/** Spezza un'etichetta in righe che stanno nella larghezza del blocco (max `maxLines`, con «…»). */
export function wrapLabel(text: string, width: number, maxLines = 4): string[] {
  const max = Math.max(4, Math.floor((width - 16) / LABEL_CHAR_W))
  const out: string[] = []
  for (const para of text.split('\n')) {
    let line = ''
    for (const word of para.split(/\s+/).filter(Boolean)) {
      let rest = word
      while (rest.length > max) {
        if (line) {
          out.push(line)
          line = ''
        }
        out.push(rest.slice(0, max))
        rest = rest.slice(max)
      }
      const candidate = line ? `${line} ${rest}` : rest
      if (candidate.length > max) {
        out.push(line)
        line = rest
      } else line = candidate
    }
    out.push(line)
  }
  if (out.length <= maxLines) return out
  const kept = out.slice(0, maxLines)
  kept[maxLines - 1] = `${kept[maxLines - 1].slice(0, max - 1)}…`
  return kept
}

export function edgeEnds(diagram: Diagram, edge: DiagramEdge): { p1: Point; p2: Point } | null {
  if (edge.from === null || edge.to === null) {
    const s = edge.seg
    return s ? { p1: { x: s.x1, y: s.y1 }, p2: { x: s.x2, y: s.y2 } } : null
  }
  const a = diagram.nodes.find((n) => n.id === edge.from)
  const b = diagram.nodes.find((n) => n.id === edge.to)
  if (!a || !b) return null
  const ra = nodeRect(a)
  const rb = nodeRect(b)
  const ca = centerOf(ra)
  const cb = centerOf(rb)
  if (edge.kind === 'message') {
    // Messaggio di sequenza: orizzontale alla quota `my`, tra le due linee di vita.
    const y = edge.my ?? (ca.y + cb.y) / 2
    return { p1: { x: ca.x, y }, p2: { x: cb.x, y } }
  }
  const p1 = edge.fromPort ? portPoint(ra, edge.fromPort) : clipToRect(ca, cb, ra)
  const p2 = edge.toPort ? portPoint(rb, edge.toPort) : clipToRect(cb, ca, rb)
  return { p1, p2 }
}

/** Nodo più in alto sotto il punto (l'ultimo nell'elenco è disegnato sopra). */
export function hitNode(diagram: Diagram, p: Point): DiagramNode | null {
  for (let i = diagram.nodes.length - 1; i >= 0; i--) {
    const n = diagram.nodes[i]
    const r = nodeRect(n)
    if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) return n
  }
  return null
}

const distToSegment = (p: Point, a: Point, b: Point): number => {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

/** Freccia più vicina al punto, entro la tolleranza (in coordinate del diagramma). */
/** Linee ad angolo retto: percorso orizzontale-verticale-orizzontale (o verticale-orizzontale-verticale). */
export const isElbow = (kind: EdgeKind): boolean => kind === 'elbow' || kind === 'elbow-arrow'

/** Rimuove i punti doppi consecutivi (tratti di lunghezza zero). */
const dedupe = (pts: Point[]): Point[] =>
  pts.filter(
    (pt, i) => i === 0 || Math.abs(pt.x - pts[i - 1].x) > 0.01 || Math.abs(pt.y - pts[i - 1].y) > 0.01,
  )

/**
 * Percorso ad angolo tra p1 e p2 con due pieghe indipendenti:
 * `bend` sposta il primo tratto (orizzontale o verticale secondo l'orientamento),
 * `bend2` sposta il tratto centrale. Restituisce anche i punti dei due quadratini di controllo.
 */
export function elbowRoute(
  edge: DiagramEdge,
  p1: Point,
  p2: Point,
): { pts: Point[]; a: Point; b: Point; c: Point } {
  if (Math.abs(p2.x - p1.x) >= Math.abs(p2.y - p1.y)) {
    const A = edge.bend ?? (p1.x + p2.x) / 2
    const B = edge.bend2 ?? p2.y
    const C = edge.bend3 ?? (A + p2.x) / 2
    return {
      pts: dedupe([p1, { x: A, y: p1.y }, { x: A, y: B }, { x: C, y: B }, { x: C, y: p2.y }, p2]),
      a: { x: A, y: (p1.y + B) / 2 },
      b: { x: (A + C) / 2, y: B },
      c: { x: C, y: (B + p2.y) / 2 },
    }
  }
  const A = edge.bend ?? (p1.y + p2.y) / 2
  const B = edge.bend2 ?? p2.x
  const C = edge.bend3 ?? (A + p2.y) / 2
  return {
    pts: dedupe([p1, { x: p1.x, y: A }, { x: B, y: A }, { x: B, y: C }, { x: p2.x, y: C }, p2]),
    a: { x: (p1.x + B) / 2, y: A },
    b: { x: B, y: (A + C) / 2 },
    c: { x: (B + p2.x) / 2, y: C },
  }
}

/** Punti da cui è disegnata una freccia: due per le linee dritte, più le pieghe per quelle ad angolo. */
export function edgePoints(diagram: Diagram, edge: DiagramEdge): Point[] | null {
  const ends = edgeEnds(diagram, edge)
  if (!ends) return null
  const { p1, p2 } = ends
  if (!isElbow(edge.kind)) return [p1, p2]
  return elbowRoute(edge, p1, p2).pts
}

export function hitEdge(diagram: Diagram, p: Point, tolerance: number): DiagramEdge | null {
  let best: DiagramEdge | null = null
  let bestDist = tolerance
  for (const e of diagram.edges) {
    const pts = edgePoints(diagram, e)
    if (!pts) continue
    for (let i = 0; i < pts.length - 1; i++) {
      const d = distToSegment(p, pts[i], pts[i + 1])
      if (d <= bestDist) {
        best = e
        bestDist = d
      }
    }
  }
  return best
}

/** Rettangolo che contiene tutto il diagramma (per l'adattamento e l'esportazione). */
export function diagramBounds(diagram: Diagram): Rect {
  if (!diagram.nodes.length) return { x: 0, y: 0, w: 400, h: 300 }
  const rects = diagram.nodes.map(nodeRect)
  const minX = Math.min(...rects.map((r) => r.x))
  const minY = Math.min(...rects.map((r) => r.y))
  const maxX = Math.max(...rects.map((r) => r.x + r.w))
  const maxY = Math.max(...rects.map((r) => r.y + r.h))
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
}

/** Toglie nodi e frecce collegate; le frecce di un nodo eliminato non restano pendenti. */
export function removeItems(diagram: Diagram, ids: Set<string>): Diagram {
  return {
    ...diagram,
    nodes: diagram.nodes.filter((n) => !ids.has(n.id)),
    edges: diagram.edges.filter(
      (e) => !ids.has(e.id) && (e.from === null || !ids.has(e.from)) && (e.to === null || !ids.has(e.to)),
    ),
  }
}

/** Sposta i nodi indicati di (dx, dy) senza toccare il resto. */
export function moveNodes(diagram: Diagram, ids: Set<string>, dx: number, dy: number): Diagram {
  return {
    ...diagram,
    nodes: diagram.nodes.map((n) => (ids.has(n.id) ? { ...n, x: n.x + dx, y: n.y + dy } : n)),
    edges: diagram.edges.map((e) =>
      ids.has(e.id) && e.seg
        ? { ...e, seg: { x1: e.seg.x1 + dx, y1: e.seg.y1 + dy, x2: e.seg.x2 + dx, y2: e.seg.y2 + dy } }
        : e,
    ),
  }
}

/** Nome file sicuro per l'esportazione. */
export const exportFileName = (title: string, ext: string): string =>
  `${(title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'diagramma').slice(0, 80)}.${ext}`

/** Copia gli elementi selezionati: un nodo entra sempre, una freccia solo se collega due nodi copiati. */
export function copySelection(diagram: Diagram, ids: Set<string>): DiagramFragment {
  const nodes = diagram.nodes.filter((n) => ids.has(n.id))
  const nodeIds = new Set(nodes.map((n) => n.id))
  const edges = diagram.edges.filter((e) =>
    e.from === null || e.to === null ? ids.has(e.id) : nodeIds.has(e.from) && nodeIds.has(e.to),
  )
  return { nodes, edges }
}

/** Ricrea gli elementi con nuovi id, spostati di (dx, dy); le frecce seguono i nodi nuovi. */
export function pasteFragment(
  fragment: DiagramFragment,
  dx: number,
  dy: number,
  newIdFn: () => string = newId,
): DiagramFragment {
  const map = new Map<string, string>()
  const nodes = fragment.nodes.map((n) => {
    const id = newIdFn()
    map.set(n.id, id)
    return { ...n, id, x: n.x + dx, y: n.y + dy }
  })
  const edges = fragment.edges.flatMap((e): DiagramEdge[] => {
    if (e.from === null || e.to === null) {
      const s = e.seg
      return s
        ? [{ ...e, id: newIdFn(), seg: { x1: s.x1 + dx, y1: s.y1 + dy, x2: s.x2 + dx, y2: s.y2 + dy } }]
        : []
    }
    if (!map.has(e.from) || !map.has(e.to)) return []
    return [{ ...e, id: newIdFn(), from: map.get(e.from) ?? e.from, to: map.get(e.to) ?? e.to, seg: null }]
  })
  return { nodes, edges }
}

/** Cambia il colore di nodi e frecce selezionati (null = predefinito). */
export function recolor(diagram: Diagram, ids: Set<string>, color: DiagramColor | null): Diagram {
  return {
    ...diagram,
    nodes: diagram.nodes.map((n) => (ids.has(n.id) ? { ...n, color } : n)),
    edges: diagram.edges.map((e) => (ids.has(e.id) ? { ...e, color } : e)),
  }
}
