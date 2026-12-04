/** Corsie del grafo dei commit (come `git log --graph`): codice puro, nessun accesso a git. */

export interface GraphSegment {
  /** Colonna di partenza (in alto nel tratto superiore, al centro in quello inferiore). */
  from: number
  /** Colonna di arrivo (al centro nel tratto superiore, in basso in quello inferiore). */
  to: number
  /** Indice di colore: chi disegna lo riduce alla propria tavolozza. */
  color: number
}

export interface GraphRow {
  hash: string
  /** Colonna del pallino del commit. */
  column: number
  color: number
  /** Metà superiore della riga: linee che arrivano dai commit più recenti. */
  up: GraphSegment[]
  /** Metà inferiore: linee che proseguono verso i genitori. */
  down: GraphSegment[]
  /** Commit di merge (più genitori). */
  merge: boolean
}

export interface Graph {
  rows: GraphRow[]
  /** Numero massimo di colonne usate. */
  width: number
}

export interface GraphInput {
  hash: string
  parents: string[]
}

/**
 * Calcola le corsie. I commit vanno in ordine topologico (figli prima dei genitori, come `git log --topo-order`).
 * I genitori non presenti nell'elenco (pagina successiva) lasciano la linea aperta fino in fondo.
 */
export function layoutGraph(commits: readonly GraphInput[]): Graph {
  const lanes: (string | null)[] = []
  const colors: number[] = []
  let nextColor = 0
  let width = 0
  const rows: GraphRow[] = []

  const freeSlot = (): number => {
    const i = lanes.indexOf(null)
    return i === -1 ? lanes.length : i
  }

  for (const commit of commits) {
    const incoming: number[] = []
    lanes.forEach((v, i) => {
      if (v === commit.hash) incoming.push(i)
    })
    const isNew = incoming.length === 0
    const column = isNew ? freeSlot() : (incoming[0] as number)
    if (isNew) {
      lanes[column] = commit.hash
      colors[column] = nextColor++
    }
    const color = colors[column] as number

    const up: GraphSegment[] = []
    lanes.forEach((v, i) => {
      if (v === null) return
      if (isNew && i === column) return
      up.push({ from: i, to: v === commit.hash ? column : i, color: colors[i] as number })
    })

    // una punta nuova non ha linee in arrivo: la sua corsia si libera finché non si conoscono i genitori
    if (isNew) lanes[column] = null
    for (const i of incoming) lanes[i] = null
    const down: GraphSegment[] = []
    const passing = new Map<number, GraphSegment>()
    lanes.forEach((v, i) => {
      if (v === null) return
      const seg = { from: i, to: i, color: colors[i] as number }
      passing.set(i, seg)
      down.push(seg)
    })

    const [first, ...others] = commit.parents
    if (first !== undefined) {
      const j = lanes.indexOf(first)
      if (j === -1) {
        lanes[column] = first
        colors[column] = color
        down.push({ from: column, to: column, color })
      } else if (j > column) {
        // il ramo principale resta a sinistra: l'altra corsia si ricongiunge qui
        lanes[column] = first
        colors[column] = color
        lanes[j] = null
        const seg = passing.get(j)
        if (seg) seg.to = column
        down.push({ from: column, to: column, color })
      } else down.push({ from: column, to: j, color })
    }
    for (const p of others) {
      const j = lanes.indexOf(p)
      if (j === -1) {
        const slot = freeSlot()
        lanes[slot] = p
        colors[slot] = nextColor++
        down.push({ from: column, to: slot, color: colors[slot] as number })
      } else down.push({ from: column, to: j, color: colors[j] as number })
    }

    while (lanes.length && lanes[lanes.length - 1] === null) lanes.pop()
    const used = Math.max(
      column + 1,
      ...up.flatMap((s) => [s.from + 1, s.to + 1]),
      ...down.flatMap((s) => [s.from + 1, s.to + 1]),
    )
    width = Math.max(width, used)
    rows.push({ hash: commit.hash, column, color, up, down, merge: commit.parents.length > 1 })
  }
  return { rows, width }
}
