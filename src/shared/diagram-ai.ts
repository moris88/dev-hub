import {
  createNode,
  DIAGRAM_COLORS,
  DIAGRAM_KINDS,
  DIAGRAM_LINE_MAX,
  DIAGRAM_LINES_MAX,
  DIAGRAM_MAX_EDGES,
  DIAGRAM_MAX_NODES,
  DIAGRAM_TEXT_MAX,
  DIAGRAM_TITLE_MAX,
  type Diagram,
  type DiagramColor,
  type DiagramEdge,
  type DiagramKind,
  type DiagramNode,
  EDGE_KINDS,
  type EdgeKind,
} from './diagram'

/** Lunghezza massima della richiesta data all'AI. */
export const DIAGRAM_AI_MAX_REQUEST = 2000

/** Tipi di diagramma scelti dall'utente: determinano come l'AI li costruisce. */
export const DIAGRAM_AI_TYPES = [
  { id: 'flowchart', label: 'Flowchart' },
  { id: 'uml-class', label: 'Diagramma delle classi UML' },
  { id: 'sequence', label: 'Diagramma di sequenza' },
  { id: 'state', label: 'Diagramma di stato' },
  { id: 'er', label: 'Relazionale / ER' },
  { id: 'architecture', label: 'Architettura' },
  { id: 'use-case', label: "Casi d'uso" },
  { id: 'generic', label: 'Libero (forme base)' },
] as const
export type DiagramAiType = (typeof DIAGRAM_AI_TYPES)[number]['id']

export const isDiagramAiType = (v: unknown): v is DiagramAiType => DIAGRAM_AI_TYPES.some((t) => t.id === v)

/** Input dell'IPC `diagrams:ai`: `diagram` è null per un diagramma nuovo, `type` è obbligatorio. */
export interface DiagramAiInput {
  request: string
  diagram: Diagram | null
  type: DiagramAiType
}

/** Esito dell'AI: un diagramma da applicare, non ancora salvato. */
export interface DiagramDraft {
  title: string
  nodes: DiagramNode[]
  edges: DiagramEdge[]
}

export const DIAGRAM_AI_SYSTEM = [
  "Sei un assistente che disegna diagrammi per l'editor dell'app Dev Hub (sezione Diagrammi). Rispondi solo chiamando lo strumento submit_diagram. Scrivi etichette e testi in italiano, brevi (massimo 4 parole per etichetta).",
  `Forme ammesse (kind): ${DIAGRAM_KINDS.join(', ')}. Frecce ammesse (kind): ${EDGE_KINDS.join(', ')}.`,
  'Regole comuni: ogni nodo ha id univoco (es. "n1"); ogni freccia collega due id di nodi (from, to) ed è univoca (id "e1"...). Coordinate in pixel, griglia di 200 px in orizzontale e 140 px in verticale, nessun nodo sovrapposto. Il flusso va da sinistra a destra o dall\'alto in basso. Il colore è opzionale: usalo solo per distinguere gruppi di elementi. Le etichette non si devono sovrapporre né coprire forme o altre frecce: lascia almeno 40 px tra nodi vicini quando hanno frecce con etichetta, distribuisci i collegamenti paralleli su nodi diversi, usa etichette brevi e non ripetere più volte la stessa etichetta vicino allo stesso punto. Non creare linee libere (non collegate): l\'app non le genera. Per stratificazioni e livelli chiari usa "elbow" o "elbow-arrow" (linee ad angolo retto) tra blocchi su livelli diversi, e allinea i blocchi di uno stesso livello in colonna o in riga.',
  'Scegli il tipo di diagramma dalla richiesta e costruiscilo così:',
  '- Flowchart (processo, algoritmo, procedura): inizio e fine con "terminal"; azioni con "process"; domande con "decision" con due uscite etichettate "sì" e "no" (archi "arrow"); dati in ingresso o uscita con "data". Ogni decisione ha esattamente due uscite.',
  '- Diagramma delle classi UML: una "uml-class" per classe; label = nome della classe; lines = attributi e metodi, uno per riga (es. "- id: number", "+ salva(): void"). Relazioni: "inheritance" dalla sottoclasse alla superclasse; "composition" o "aggregation" dal contenitore al contenuto; "dependency" per l\'uso; etichetta con la molteplicità (es. "1", "0..*"). Nessuna freccia generica tra classi.',
  '- Diagramma di sequenza o temporale: ogni partecipante è una "lifeline" con la stessa y (es. 40) e la stessa altezza (es. 360), spaziate di 200 px in orizzontale. Ogni messaggio è un arco "message" tra due linee di vita, con "my" crescente nell\'ordine temporale (es. 110, 160, 210…); l\'etichetta è l\'azione, come "POST /ordini". Non usare forme e frecce da flowchart.',
  '- Diagramma di stato: ogni stato è "state" (label = nome); uno "state-start" pieno e uno "state-end" finale; transizioni "arrow" con etichetta evento/condizione (es. "pagamento ricevuto"). Ogni stato raggiungibile.',
  '- Diagramma relazionale o ER: ogni tabella è "er-table" con label = nome tabella e lines = colonne, una per riga (es. "id PK", "cliente_id FK"); relazioni "line" o "arrow" tra tabelle con etichetta di cardinalità ("1", "1..*").',
  '- Architettura o infrastruttura: attori "actor" per gli utenti; "server" per applicazioni e servizi; "cloud" per servizi esterni o hosting; "queue" per code di messaggi; "database" per i dati; "external" per sistemi che non controlli. Collegamenti "arrow" con etichetta del protocollo o dell\'azione (es. "HTTP", "query SQL"); "bidirectional" per i canali a doppio senso.',
  '- Casi d\'uso: attori "actor" e casi come "ellipse" con label = azione; collegamenti "line" tra attore e caso.',
  '- Altri casi: usa "rect" e "ellipse" per i blocchi, "note" per i commenti, "text" per le didascalie, "arrow" per i collegamenti.',
  'Se stai modificando un diagramma esistente: restituisci il diagramma intero, mantieni id e posizioni degli elementi che non cambi, usa id nuovi per quelli aggiunti. Mantieni il tipo di diagramma già in uso, a meno che la richiesta non lo cambi.',
  `Non superare ${DIAGRAM_MAX_NODES} nodi e ${DIAGRAM_MAX_EDGES} frecce.`,
].join('\n')

/** Messaggio utente: richiesta più, se c'è, il diagramma attuale ridotto a id, forme e testi. */
export function diagramAiPrompt(request: string, current: Diagram | null, type: DiagramAiType): string {
  const label = DIAGRAM_AI_TYPES.find((t) => t.id === type)?.label ?? type
  const parts = [
    `Richiesta: ${request}`,
    `Tipo di diagramma: ${label}. Costruiscilo seguendo le regole di questo tipo.`,
  ]
  if (current) {
    const snapshot = {
      title: current.title,
      nodes: current.nodes.map((n) => ({
        id: n.id,
        kind: n.kind,
        label: n.label,
        lines: n.lines,
        x: n.x,
        y: n.y,
        color: n.color,
      })),
      edges: current.edges.map((e) => ({
        id: e.id,
        from: e.from,
        to: e.to,
        kind: e.kind,
        label: e.label,
        color: e.color,
      })),
    }
    parts.push(`Diagramma attuale (modificalo secondo la richiesta):\n${JSON.stringify(snapshot)}`)
  } else {
    parts.push('Crea un diagramma nuovo.')
  }
  return parts.join('\n\n')
}

const strProp = (description: string) => ({ type: 'string', description })
const colorProp = { type: 'string', enum: [...DIAGRAM_COLORS], description: 'Colore opzionale' }

export const DIAGRAM_TOOL = {
  name: 'submit_diagram',
  description: 'Consegna il diagramma completo: titolo, nodi e frecce.',
  input_schema: {
    type: 'object' as const,
    properties: {
      title: strProp('Titolo breve del diagramma'),
      nodes: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: strProp('Id univoco (lettere, cifre, trattino)'),
            kind: { type: 'string', enum: [...DIAGRAM_KINDS], description: 'Tipo di forma' },
            label: strProp('Testo principale'),
            lines: { type: 'array', items: { type: 'string' }, description: 'Righe per classi e tabelle' },
            x: { type: 'number', description: 'Coordinata x' },
            y: { type: 'number', description: 'Coordinata y' },
            color: colorProp,
          },
          required: ['id', 'kind', 'label'],
        },
      },
      edges: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: strProp('Id univoco'),
            from: strProp('Id del nodo di partenza'),
            to: strProp('Id del nodo di arrivo'),
            kind: { type: 'string', enum: [...EDGE_KINDS], description: 'Tipo di freccia' },
            label: strProp('Etichetta opzionale, per esempio 1..*'),
            my: { type: 'number', description: 'Solo per messaggi di sequenza: quota verticale' },
            color: colorProp,
          },
          required: ['id', 'from', 'to'],
        },
      },
    },
    required: ['title', 'nodes', 'edges'],
  },
}

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '')
const finite = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null
const pick = <T extends string>(v: unknown, allowed: readonly T[]): T | null =>
  typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : null
const clipId = (v: unknown): string =>
  typeof v === 'string' ? v.replace(/[^a-zA-Z0-9-]/g, '-').slice(0, 64) : ''

/**
 * Converte la risposta dell'AI in un diagramma valido. Gli elementi già presenti tengono
 * dimensioni e posizione se l'AI non le cambia; i nuovi ricevono una griglia di default.
 */
export function parseDiagramDraft(raw: unknown, current: Diagram | null): DiagramDraft {
  const r = obj(raw)
  const title = text(r.title, DIAGRAM_TITLE_MAX).trim() || current?.title || 'Diagramma'
  const before = new Map((current?.nodes ?? []).map((n) => [n.id, n]))
  const beforeEdges = new Map((current?.edges ?? []).map((e) => [e.id, e]))

  const nodes: DiagramNode[] = []
  const ids = new Set<string>()
  for (const item of Array.isArray(r.nodes) ? r.nodes : []) {
    if (nodes.length >= DIAGRAM_MAX_NODES) break
    const n = obj(item)
    const id = clipId(n.id)
    if (!id || ids.has(id)) continue
    ids.add(id)
    const kind: DiagramKind = pick(n.kind, DIAGRAM_KINDS) ?? 'process'
    const prev = before.get(id)
    const same = prev !== undefined && prev.kind === kind
    const index = nodes.length
    const fallbackX = 100 + (index % 5) * 200
    const fallbackY = 100 + Math.floor(index / 5) * 140
    const made = same && prev ? { ...prev } : createNode(kind, fallbackX, fallbackY)
    nodes.push({
      ...made,
      id,
      kind,
      x: finite(n.x) ?? (same && prev ? prev.x : fallbackX),
      y: finite(n.y) ?? (same && prev ? prev.y : fallbackY),
      label: text(n.label, DIAGRAM_TEXT_MAX),
      lines: (Array.isArray(n.lines) ? n.lines : [])
        .filter((l): l is string => typeof l === 'string')
        .slice(0, DIAGRAM_LINES_MAX)
        .map((l) => l.slice(0, DIAGRAM_LINE_MAX)),
      color: pick<DiagramColor>(n.color, DIAGRAM_COLORS),
    })
  }

  const edges: DiagramEdge[] = []
  const edgeIds = new Set<string>()
  for (const item of Array.isArray(r.edges) ? r.edges : []) {
    if (edges.length >= DIAGRAM_MAX_EDGES) break
    const e = obj(item)
    const id = clipId(e.id)
    const from = clipId(e.from)
    const to = clipId(e.to)
    if (!id || edgeIds.has(id) || !ids.has(from) || !ids.has(to)) continue
    edgeIds.add(id)
    const prev = beforeEdges.get(id)
    edges.push({
      id,
      from,
      to,
      kind: pick<EdgeKind>(e.kind, EDGE_KINDS) ?? 'arrow',
      label: text(e.label, DIAGRAM_TEXT_MAX),
      color: pick<DiagramColor>(e.color, DIAGRAM_COLORS),
      lx: prev && prev.from === from && prev.to === to ? prev.lx : 0,
      my: finite(e.my),
      seg: null,
      bend: prev && prev.from === from && prev.to === to ? prev.bend : null,
      bend2: prev && prev.from === from && prev.to === to ? prev.bend2 : null,
      bend3: prev && prev.from === from && prev.to === to ? prev.bend3 : null,
      fromPort: prev && prev.from === from && prev.to === to ? prev.fromPort : null,
      toPort: prev && prev.from === from && prev.to === to ? prev.toPort : null,
      ly: prev && prev.from === from && prev.to === to ? prev.ly : 0,
    })
  }
  // Le linee libere non le genera l'AI: quelle esistenti restano invariate.
  for (const e of current?.edges ?? []) {
    if (e.from === null && e.to === null && !edgeIds.has(e.id) && edges.length < DIAGRAM_MAX_EDGES)
      edges.push(e)
  }
  return { title, nodes, edges }
}
