import {
  copySelection,
  createEdge,
  createFreeEdge,
  createNode,
  DIAGRAM_COLOR_LABEL,
  DIAGRAM_COLORS,
  DIAGRAM_KINDS,
  DIAGRAM_LINE_MAX,
  DIAGRAM_LINES_MAX,
  DIAGRAM_TEXT_MAX,
  DIAGRAM_TITLE_MAX,
  type Diagram,
  type DiagramColor,
  type DiagramEdge,
  type DiagramFragment,
  type DiagramKind,
  type DiagramNode,
  diagramBounds,
  EDGE_KINDS,
  EDGE_META,
  type EdgeKind,
  edgePoints,
  elbowRoute,
  exportFileName,
  headerHeight,
  isElbow,
  KIND_META,
  LISTED_KINDS,
  lineHeight,
  moveNodes,
  newDiagram,
  nodeRect,
  type PaletteGroup,
  PORTS,
  type Point,
  type Port,
  pasteFragment,
  portPoint,
  recolor,
  removeItems,
  type Segment,
  wrapLabel,
} from '@shared/diagram'
import { DIAGRAM_AI_MAX_REQUEST, DIAGRAM_AI_TYPES, type DiagramAiType } from '@shared/diagram-ai'
import type { Doc, Note, Task } from '@shared/types'
import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import {
  ClipboardPaste,
  Copy,
  Download,
  Paperclip,
  Plus,
  Redo2,
  Scan,
  Scissors,
  Sparkles,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import {
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'
import {
  btnDanger,
  btnPrimary,
  btnSecondary,
  chip,
  field,
  iconBtn,
  iconBtnDanger,
  Label,
  Modal,
  showAlert,
} from '../../components/ui'
import { docsAtom, notesAtom, tasksAtom } from '../../store/atoms'
import { diagramsAtom, persistDiagram, setDiagramTrashed } from '../../store/diagrams'

type Tool = 'select' | 'edge' | 'free' | DiagramKind
type SaveState = 'idle' | 'saving' | 'saved' | 'error'

interface Gesture {
  kind: 'move' | 'pan' | 'label' | 'resize' | 'draw' | 'end' | 'bend'
  /** Quale estremo di una linea libera si sta trascinando. */
  end?: 1 | 2 | 3
  start: Point
  origin: Point
  base: Diagram
  ids: Set<string>
  moved: boolean
  dx: number
  dy: number
}

const GROUPS: PaletteGroup[] = ['Flowchart', 'UML', 'Stati', 'Relazionale', 'Architettura', 'Base']
const HISTORY_MAX = 100
const SAVE_DEBOUNCE_MS = 800
const GRID = 10
const PASTE_STEP = 30
const ZOOM_MIN = 0.2
const ZOOM_MAX = 3
const DEFAULT_VIEW = { x: 40, y: 40, z: 1 }
const STATUS_TEXT: Record<SaveState, string> = {
  idle: '',
  saving: 'Salvataggio…',
  saved: 'Salvato',
  error: 'Errore di salvataggio',
}
const snap = (v: number): number => Math.round(v / GRID) * GRID
const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v))

/** Classi complete (nessuna composizione dinamica): Tailwind le deve vedere per intero. */
const BOX_CLASS: Record<DiagramColor, string> = {
  sky: 'fill-sky-950 stroke-sky-400',
  emerald: 'fill-emerald-950 stroke-emerald-400',
  amber: 'fill-amber-950 stroke-amber-400',
  rose: 'fill-rose-950 stroke-rose-400',
  violet: 'fill-violet-950 stroke-violet-400',
}
const EDGE_CLASS: Record<DiagramColor, string> = {
  sky: 'stroke-sky-400',
  emerald: 'stroke-emerald-400',
  amber: 'stroke-amber-400',
  rose: 'stroke-rose-400',
  violet: 'stroke-violet-400',
}
const SWATCH_CLASS: Record<DiagramColor, string> = {
  sky: 'bg-sky-400',
  emerald: 'bg-emerald-400',
  amber: 'bg-amber-400',
  rose: 'bg-rose-400',
  violet: 'bg-violet-400',
}
const boxClass = (c: DiagramColor | null): string => (c ? BOX_CLASS[c] : 'fill-slate-900 stroke-slate-400')
const edgeClass = (c: DiagramColor | null): string => (c ? EDGE_CLASS[c] : 'stroke-slate-300')

/** Diagrammi: forme, UML, flowchart, stati e schemi relazionali, salvati nei dati dell'app. */
export function DiagramsView() {
  const [all, setAll] = useAtom(diagramsAtom)
  const live = all ? all.filter((d) => !d.deletedAt) : null
  const [doc, setDoc] = useState<Diagram | null>(null)
  const [past, setPast] = useState<Diagram[]>([])
  const [future, setFuture] = useState<Diagram[]>([])
  const [tool, setTool] = useState<Tool>('select')
  const [edgeKind, setEdgeKind] = useState<EdgeKind>('arrow')
  const [sel, setSel] = useState<string[]>([])
  const [pendingFrom, setPendingFrom] = useState<string | null>(null)
  const [pendingPort, setPendingPort] = useState<Port | null>(null)
  const [view, setView] = useState(DEFAULT_VIEW)
  const [saveState, setSaveState] = useState<SaveState>('idle')

  const docRef = useRef<Diagram | null>(null)
  docRef.current = doc
  const svgRef = useRef<SVGSVGElement | null>(null)
  const labelRef = useRef<HTMLInputElement | null>(null)
  const gesture = useRef<Gesture | null>(null)
  const tasks = useAtomValue(tasksAtom)
  const notes = useAtomValue(notesAtom)
  const docs = useAtomValue(docsAtom)
  const setTasks = useSetAtom(tasksAtom)
  const setNotes = useSetAtom(notesAtom)
  const setDocs = useSetAtom(docsAtom)
  const [attachOpen, setAttachOpen] = useState(false)
  const [attachTo, setAttachTo] = useState('')
  const [attachQuery, setAttachQuery] = useState('')
  const [draft, setDraft] = useState<Segment | null>(null)
  const [attachBusy, setAttachBusy] = useState(false)
  const [attachError, setAttachError] = useState<string | null>(null)
  const [aiOpen, setAiOpen] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)
  const [aiText, setAiText] = useState('')
  const [aiType, setAiType] = useState<DiagramAiType | ''>('')
  const editStart = useRef<Diagram | null>(null)
  const clipboard = useRef<{ fragment: DiagramFragment; pastes: number } | null>(null)
  const saveRef = useRef<{ timer: number | null; pending: Diagram | null }>({ timer: null, pending: null })
  const _hasDoc = doc !== null

  const flushSave = useCallback(() => {
    const s = saveRef.current
    if (s.timer !== null) {
      window.clearTimeout(s.timer)
      s.timer = null
    }
    const d = s.pending
    if (!d) return
    s.pending = null
    persistDiagram(d, setAll)
      .then(() => setSaveState('saved'))
      .catch(() => setSaveState('error'))
  }, [setAll])

  const queueSave = useCallback(
    (d: Diagram) => {
      const s = saveRef.current
      s.pending = d
      if (s.timer !== null) window.clearTimeout(s.timer)
      setSaveState('saving')
      s.timer = window.setTimeout(() => {
        s.timer = null
        flushSave()
      }, SAVE_DEBOUNCE_MS)
    },
    [flushSave],
  )

  const open = useCallback(
    (d: Diagram) => {
      flushSave()
      setDoc(d)
      setPast([])
      setFuture([])
      setSel([])
      setPendingFrom(null)
      setView(DEFAULT_VIEW)
      setSaveState('idle')
    },
    [flushSave],
  )

  useEffect(() => () => flushSave(), [flushSave])

  // Apre il primo diagramma attivo quando l'elenco è pronto.
  useEffect(() => {
    if (!doc && live && live[0]) open(live[0])
  }, [doc, live, open])

  // Zoom con la rotella, centrato sul puntatore (listener non passivo per poter annullare lo scorrimento).
  useEffect(() => {
    const el = svgRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const box = el.getBoundingClientRect()
      const mx = e.clientX - box.left
      const my = e.clientY - box.top
      setView((v) => {
        const z = clamp(v.z * (e.deltaY < 0 ? 1.1 : 1 / 1.1), ZOOM_MIN, ZOOM_MAX)
        const k = z / v.z
        return { z, x: mx - (mx - v.x) * k, y: my - (my - v.y) * k }
      })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  /** Modifica con storico: il diagramma precedente torna con Annulla. */
  const apply = (next: Diagram) => {
    const cur = docRef.current
    if (!cur) return
    setPast((p) => [...p.slice(-(HISTORY_MAX - 1)), cur])
    setFuture([])
    setDoc(next)
    queueSave(next)
  }

  /** Chiude una modifica fatta in più passi (trascinamento, testo): una sola voce di storico. */
  const commitLive = (base: Diagram) => {
    const cur = docRef.current
    if (!cur || cur === base) return
    setPast((p) => [...p.slice(-(HISTORY_MAX - 1)), base])
    setFuture([])
    queueSave(cur)
  }

  const liveEdit = (fn: (d: Diagram) => Diagram) => {
    if (!editStart.current) editStart.current = docRef.current
    setDoc((prev) => (prev ? fn(prev) : prev))
  }
  const endEdit = () => {
    const base = editStart.current
    editStart.current = null
    if (base) commitLive(base)
  }

  const undo = () => {
    const cur = docRef.current
    const prev = past[past.length - 1]
    if (!cur || !prev) return
    setPast(past.slice(0, -1))
    setFuture((f) => [cur, ...f])
    setDoc(prev)
    setSel([])
    queueSave(prev)
  }
  const redo = () => {
    const cur = docRef.current
    const next = future[0]
    if (!cur || !next) return
    setFuture(future.slice(1))
    setPast((p) => [...p, cur])
    setDoc(next)
    setSel([])
    queueSave(next)
  }

  const copy = (cut: boolean) => {
    const cur = docRef.current
    if (!cur || sel.length === 0) return
    clipboard.current = { fragment: copySelection(cur, new Set(sel)), pastes: 0 }
    if (cut) apply(removeItems(cur, new Set(sel)))
    if (cut) setSel([])
  }

  const paste = () => {
    const cur = docRef.current
    const clip = clipboard.current
    if (!cur || !clip || clip.fragment.nodes.length === 0) return
    clip.pastes += 1
    const step = PASTE_STEP * clip.pastes
    const frag = pasteFragment(clip.fragment, step, step)
    apply({ ...cur, nodes: [...cur.nodes, ...frag.nodes], edges: [...cur.edges, ...frag.edges] })
    setSel([...frag.nodes.map((n) => n.id), ...frag.edges.map((e) => e.id)])
  }

  const deleteSel = () => {
    const cur = docRef.current
    if (!cur || sel.length === 0) return
    apply(removeItems(cur, new Set(sel)))
    setSel([])
  }

  const selectAll = () => {
    const cur = docRef.current
    if (!cur) return
    setSel([...cur.nodes.map((n) => n.id), ...cur.edges.map((e) => e.id)])
  }

  const fitView = () => {
    const cur = docRef.current
    const el = svgRef.current
    if (!cur || !el) return
    const b = diagramBounds(cur)
    const box = el.getBoundingClientRect()
    const z = clamp(Math.min((box.width - 60) / b.w, (box.height - 60) / b.h, 2), ZOOM_MIN, ZOOM_MAX)
    setView({ z, x: (box.width - b.w * z) / 2 - b.x * z, y: (box.height - b.h * z) / 2 - b.y * z })
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target instanceof HTMLElement ? e.target : null
      if (target?.closest('input,textarea,select')) return
      const mod = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()
      if (mod && key === 'z' && !e.shiftKey) {
        e.preventDefault()
        undo()
      } else if (mod && (key === 'y' || (key === 'z' && e.shiftKey))) {
        e.preventDefault()
        redo()
      } else if (mod && key === 'c') {
        e.preventDefault()
        copy(false)
      } else if (mod && key === 'x') {
        e.preventDefault()
        copy(true)
      } else if (mod && key === 'v') {
        e.preventDefault()
        paste()
      } else if (mod && key === 'd') {
        e.preventDefault()
        copy(false)
        paste()
      } else if (mod && key === 'a') {
        e.preventDefault()
        selectAll()
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (sel.length) {
          e.preventDefault()
          deleteSel()
        }
      } else if (e.key === 'Escape') {
        setPendingFrom(null)
        setSel([])
        setTool('select')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  /** Crea un diagramma nuovo o modifica quello aperto con la risposta dell'AI (si annulla con Annulla). */
  const runAi = async (mode: 'edit' | 'new') => {
    const request = aiText.trim()
    if (!request || !aiType || aiBusy) return
    const from = docRef.current
    setAiBusy(true)
    setAiError(null)
    try {
      const draft = await window.desktop.diagrams.ai({
        request,
        diagram: mode === 'edit' ? from : null,
        type: aiType,
      })
      if (mode === 'edit') {
        if (!from || docRef.current?.id !== from.id)
          throw new Error('Il diagramma aperto è cambiato durante la richiesta: riprova.')
        apply({ ...from, nodes: draft.nodes, edges: draft.edges })
        setSel([])
      } else {
        const d = { ...newDiagram(draft.title), nodes: draft.nodes, edges: draft.edges }
        setAll((prev) => [d, ...(prev ?? [])])
        open(d)
        queueSave(d)
      }
      setAiText('')
      setAiOpen(false)
    } catch (error) {
      setAiError(error instanceof Error ? error.message : String(error))
    } finally {
      setAiBusy(false)
    }
  }

  /** Inserisce l'SVG tra gli allegati di un task o di una nota, oppure incorporato in un documento. */
  const attachList = attachTargets(tasks, notes, docs).filter((t) => {
    const q = attachQuery.trim().toLowerCase()
    return !q || t.label.toLowerCase().includes(q)
  })

  const attachDiagram = async () => {
    const cur = docRef.current
    const xml = buildSvg()
    const sep = attachTo.indexOf(':')
    if (!cur || !xml || sep < 0) return
    const kind = attachTo.slice(0, sep)
    const ownerId = attachTo.slice(sep + 1)
    setAttachBusy(true)
    setAttachError(null)
    try {
      const now = new Date().toISOString()
      if (kind === 'doc') {
        const latest = (await window.desktop.documents.list()).find((d) => d.id === ownerId && !d.deletedAt)
        if (!latest) throw new Error('Documento non trovato: forse è nel Cestino.')
        const saved = await window.desktop.documents.save({
          ...latest,
          content: `${latest.content.trimEnd()}\n\n![${cur.title}](${svgToDataUri(xml)})\n`,
        })
        setDocs((all) => all.map((d) => (d.id === saved.id ? saved : d)))
      } else {
        const att = await window.desktop.attachments.addData(
          ownerId,
          exportFileName(cur.title, 'svg'),
          new TextEncoder().encode(xml),
        )
        if (kind === 'task') {
          setTasks((all) =>
            all.map((t) =>
              t.id === ownerId ? { ...t, attachments: [...t.attachments, att], updatedAt: now } : t,
            ),
          )
        } else {
          const latest = (await window.desktop.notes.list()).find((n) => n.id === ownerId && !n.deletedAt)
          if (!latest) throw new Error('Nota non trovata: forse è nel Cestino.')
          const saved = await window.desktop.notes.save({
            ...latest,
            attachments: [...latest.attachments, att],
          })
          setNotes((all) => all.map((n) => (n.id === saved.id ? saved : n)))
        }
      }
      setAttachOpen(false)
      setAttachTo('')
      setAttachQuery('')
      await showAlert(
        'Diagramma inserito',
        `Il diagramma è stato inserito in «${targetLabel(attachTo, tasks, notes, docs)}».`,
      )
    } catch (error) {
      setAttachError(error instanceof Error ? error.message : String(error))
    } finally {
      setAttachBusy(false)
    }
  }

  const createDiagram = () => {
    const d = newDiagram(`Diagramma ${(live?.length ?? 0) + 1}`)
    setAll((prev) => [d, ...(prev ?? [])])
    open(d)
    queueSave(d)
  }

  const trashDiagram = async (d: Diagram) => {
    const s = saveRef.current
    if (s.timer !== null) window.clearTimeout(s.timer)
    s.timer = null
    s.pending = null
    const base = doc?.id === d.id ? doc : d
    try {
      await setDiagramTrashed(base, true, setAll)
    } catch {
      setSaveState('error')
      return
    }
    if (doc?.id === d.id) {
      const rest = (live ?? []).filter((x) => x.id !== d.id)
      if (rest[0]) open(rest[0])
      else {
        setDoc(null)
        setSaveState('idle')
      }
    }
  }

  const toWorld = (e: { clientX: number; clientY: number }): Point => {
    const box = svgRef.current?.getBoundingClientRect()
    const left = box?.left ?? 0
    const top = box?.top ?? 0
    return { x: (e.clientX - left - view.x) / view.z, y: (e.clientY - top - view.y) / view.z }
  }

  const onBgDown = (e: ReactPointerEvent<SVGRectElement>) => {
    const cur = docRef.current
    if (!cur) return
    if (tool === 'select') {
      setSel([])
      gesture.current = {
        kind: 'pan',
        start: { x: e.clientX, y: e.clientY },
        origin: { x: view.x, y: view.y },
        base: cur,
        ids: new Set(),
        moved: false,
        dx: 0,
        dy: 0,
      }
      svgRef.current?.setPointerCapture(e.pointerId)
      return
    }
    if (tool === 'free') {
      gesture.current = {
        kind: 'draw',
        start: toWorld(e),
        origin: { x: 0, y: 0 },
        base: cur,
        ids: new Set(),
        moved: false,
        dx: 0,
        dy: 0,
      }
      svgRef.current?.setPointerCapture(e.pointerId)
      return
    }
    if (tool === 'edge') {
      setPendingFrom(null)
      return
    }
    const p = toWorld(e)
    const meta = KIND_META[tool]
    const n = createNode(tool, snap(p.x - meta.w / 2), snap(p.y - meta.h / 2))
    apply({ ...cur, nodes: [...cur.nodes, n] })
    setSel([n.id])
    setTool('select')
  }

  /** Collega: primo clic = partenza, secondo clic = arrivo. Un punto verde sul lato sceglie il punto d'attacco. */
  const connectClick = (nodeId: string, port: Port | null) => {
    const cur = docRef.current
    if (!cur) return
    if (pendingFrom === null) {
      setPendingFrom(nodeId)
      setPendingPort(port)
      return
    }
    if (pendingFrom === nodeId && port === pendingPort) {
      setPendingFrom(null)
      setPendingPort(null)
      return
    }
    const edge = { ...createEdge(pendingFrom, nodeId, edgeKind), fromPort: pendingPort, toPort: port }
    apply({ ...cur, edges: [...cur.edges, edge] })
    setPendingFrom(null)
    setPendingPort(null)
    // Dopo una freccia torna il puntatore: la nuova freccia è selezionata e si può cancellare subito.
    setSel([edge.id])
    setTool('select')
  }

  const onPortDown = (e: ReactPointerEvent<SVGCircleElement>, n: DiagramNode, port: Port) => {
    e.stopPropagation()
    if (tool === 'edge') connectClick(n.id, port)
  }

  const onNodeDown = (e: ReactPointerEvent<SVGGElement>, n: DiagramNode) => {
    e.stopPropagation()
    const cur = docRef.current
    if (!cur) return
    if (tool === 'edge') {
      connectClick(n.id, null)
      return
    }
    if (tool !== 'select') return
    let ids: string[]
    if (e.shiftKey) ids = sel.includes(n.id) ? sel.filter((x) => x !== n.id) : [...sel, n.id]
    else ids = sel.includes(n.id) ? sel : [n.id]
    setSel(ids)
    gesture.current = {
      kind: 'move',
      start: toWorld(e),
      origin: { x: 0, y: 0 },
      base: cur,
      ids: new Set(
        ids.filter(
          (id) => cur.nodes.some((m) => m.id === id) || cur.edges.some((x) => x.id === id && x.from === null),
        ),
      ),
      moved: false,
      dx: 0,
      dy: 0,
    }
    svgRef.current?.setPointerCapture(e.pointerId)
  }

  /** Quadratini della piega: uno sposta il tratto verticale (o orizzontale), l'altro il tratto centrale. */
  const onBendDown = (e: ReactPointerEvent<SVGRectElement>, edge: DiagramEdge, which: 1 | 2 | 3) => {
    e.stopPropagation()
    const cur = docRef.current
    if (!cur) return
    setSel([edge.id])
    gesture.current = {
      kind: 'bend',
      end: which,
      start: toWorld(e),
      origin: { x: 0, y: 0 },
      base: cur,
      ids: new Set([edge.id]),
      moved: false,
      dx: 0,
      dy: 0,
    }
    svgRef.current?.setPointerCapture(e.pointerId)
  }

  /** Doppio clic su un quadratino: riporta quella piega alla posizione automatica. */
  const resetBend = (edge: DiagramEdge, which: 1 | 2 | 3) => {
    const cur = docRef.current
    if (!cur) return
    const key = which === 1 ? 'bend' : which === 2 ? 'bend2' : 'bend3'
    apply({ ...cur, edges: cur.edges.map((ed) => (ed.id === edge.id ? { ...ed, [key]: null } : ed)) })
  }

  /** Vertice di una linea libera: trascinarlo ruota la linea attorno all'altro estremo. */
  const onEndDown = (e: ReactPointerEvent<SVGRectElement>, edge: DiagramEdge, which: 1 | 2) => {
    e.stopPropagation()
    const cur = docRef.current
    if (!cur) return
    gesture.current = {
      kind: 'end',
      end: which,
      start: toWorld(e),
      origin: { x: 0, y: 0 },
      base: cur,
      ids: new Set([edge.id]),
      moved: false,
      dx: 0,
      dy: 0,
    }
    svgRef.current?.setPointerCapture(e.pointerId)
  }

  const onEdgeDown = (e: ReactPointerEvent<SVGGElement>, edge: DiagramEdge) => {
    e.stopPropagation()
    setSel([edge.id])
    setPendingFrom(null)
    setTool('select')
    const cur = docRef.current
    if (cur && edge.from === null && edge.to === null) {
      // Una linea libera si trascina come un blocco.
      gesture.current = {
        kind: 'move',
        start: toWorld(e),
        origin: { x: 0, y: 0 },
        base: cur,
        ids: new Set([edge.id]),
        moved: false,
        dx: 0,
        dy: 0,
      }
      svgRef.current?.setPointerCapture(e.pointerId)
    }
  }

  /** Maniglia in basso a destra: ridimensiona il blocco (minimo 40×24 px). */
  const onResizeDown = (e: ReactPointerEvent<SVGRectElement>, node: DiagramNode) => {
    e.stopPropagation()
    const cur = docRef.current
    if (!cur) return
    setSel([node.id])
    setPendingFrom(null)
    setTool('select')
    gesture.current = {
      kind: 'resize',
      start: toWorld(e),
      origin: { x: node.w, y: node.h },
      base: cur,
      ids: new Set([node.id]),
      moved: false,
      dx: 0,
      dy: 0,
    }
    svgRef.current?.setPointerCapture(e.pointerId)
  }

  const onLabelDown = (e: ReactPointerEvent<SVGTextElement>, edge: DiagramEdge) => {
    e.stopPropagation()
    const cur = docRef.current
    if (!cur) return
    setSel([edge.id])
    setPendingFrom(null)
    setTool('select')
    gesture.current = {
      kind: 'label',
      start: toWorld(e),
      origin: { x: edge.lx, y: edge.ly },
      base: cur,
      ids: new Set([edge.id]),
      moved: false,
      dx: 0,
      dy: 0,
    }
    svgRef.current?.setPointerCapture(e.pointerId)
  }

  const onMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const g = gesture.current
    if (!g) return
    if (g.kind === 'pan') {
      setView((v) => ({ ...v, x: g.origin.x + e.clientX - g.start.x, y: g.origin.y + e.clientY - g.start.y }))
      return
    }
    if (g.kind === 'bend') {
      const p = toWorld(e)
      const id = [...g.ids][0]
      const base = g.base.edges.find((x) => x.id === id)
      const pts = base ? edgePoints(g.base, base) : null
      const first = pts?.[0]
      const last = pts?.[pts.length - 1]
      if (!first || !last) return
      const horizontal = Math.abs(last.x - first.x) >= Math.abs(last.y - first.y)
      // Ogni quadratino sposta solo la propria piega: il primo tratto segue l'asse principale, il secondo l'altro.
      // Piega 1 e 3 spostano le coordinate del primo/terzo tratto, la 2 l'altra: l'asse dipende dal verso del percorso.
      const key = g.end === 1 ? 'bend' : g.end === 2 ? 'bend2' : 'bend3'
      const useX = g.end === 2 ? !horizontal : horizontal
      const value = snap(useX ? p.x : p.y)
      g.moved = true
      setDoc({
        ...g.base,
        edges: g.base.edges.map((ed) => (ed.id === id ? { ...ed, [key]: value } : ed)),
      })
      return
    }
    if (g.kind === 'end') {
      const p = toWorld(e)
      const x = snap(p.x)
      const y = snap(p.y)
      const id = [...g.ids][0]
      g.moved = true
      setDoc({
        ...g.base,
        edges: g.base.edges.map((ed) =>
          ed.id === id && ed.seg
            ? { ...ed, seg: g.end === 1 ? { ...ed.seg, x1: x, y1: y } : { ...ed.seg, x2: x, y2: y } }
            : ed,
        ),
      })
      return
    }
    if (g.kind === 'draw') {
      const p = toWorld(e)
      setDraft({ x1: g.start.x, y1: g.start.y, x2: p.x, y2: p.y })
      return
    }
    if (g.kind === 'resize') {
      const p = toWorld(e)
      const dx = snap(p.x - g.start.x)
      const dy = snap(p.y - g.start.y)
      if (dx === g.dx && dy === g.dy) return
      g.dx = dx
      g.dy = dy
      g.moved = true
      const id = [...g.ids][0]
      setDoc({
        ...g.base,
        nodes: g.base.nodes.map((n) =>
          n.id === id ? { ...n, w: Math.max(40, g.origin.x + dx), h: Math.max(24, g.origin.y + dy) } : n,
        ),
      })
      return
    }
    if (g.kind === 'label') {
      const p = toWorld(e)
      const dx = snap(p.x - g.start.x)
      const dy = snap(p.y - g.start.y)
      if (dx === g.dx && dy === g.dy) return
      g.dx = dx
      g.dy = dy
      g.moved = true
      const id = [...g.ids][0]
      setDoc({
        ...g.base,
        edges: g.base.edges.map((ed) =>
          ed.id === id ? { ...ed, lx: g.origin.x + dx, ly: g.origin.y + dy } : ed,
        ),
      })
      return
    }
    const p = toWorld(e)
    const dx = snap(p.x - g.start.x)
    const dy = snap(p.y - g.start.y)
    if (dx === g.dx && dy === g.dy) return
    g.dx = dx
    g.dy = dy
    g.moved = true
    setDoc(moveNodes(g.base, g.ids, dx, dy))
  }

  const onUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    const g = gesture.current
    gesture.current = null
    if (svgRef.current?.hasPointerCapture(e.pointerId)) svgRef.current.releasePointerCapture(e.pointerId)
    if (g?.kind === 'draw') {
      const p = toWorld(e)
      setDraft(null)
      const seg = { x1: snap(g.start.x), y1: snap(g.start.y), x2: snap(p.x), y2: snap(p.y) }
      const cur = docRef.current
      if (cur && Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1) >= GRID) {
        const edge = createFreeEdge(seg, edgeKind)
        apply({ ...cur, edges: [...cur.edges, edge] })
        setSel([edge.id])
      }
      setTool('select')
      return
    }
    if (
      (g?.kind === 'move' ||
        g?.kind === 'label' ||
        g?.kind === 'resize' ||
        g?.kind === 'end' ||
        g?.kind === 'bend') &&
      g.moved
    )
      commitLive(g.base)
  }

  const patchNode = (id: string, patch: Partial<DiagramNode>) =>
    liveEdit((d) => ({ ...d, nodes: d.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)) }))
  const patchEdge = (id: string, patch: Partial<DiagramEdge>) =>
    liveEdit((d) => ({ ...d, edges: d.edges.map((e) => (e.id === id ? { ...e, ...patch } : e)) }))

  const setColor = (color: DiagramColor | null) => {
    const cur = docRef.current
    if (!cur || sel.length === 0) return
    apply(recolor(cur, new Set(sel), color))
  }

  /** SVG del diagramma intero (senza selezione né controlli), come stringa. */
  const buildSvg = (): string | null => {
    const svg = svgRef.current
    if (!doc || !svg) return null
    const b = diagramBounds(doc)
    const pad = 20
    const clone = svg.cloneNode(true) as SVGSVGElement
    clone.querySelectorAll('[data-ui]').forEach((el) => {
      el.remove()
    })
    clone.querySelector('[data-bg]')?.remove()
    clone.querySelector('[data-content]')?.removeAttribute('transform')
    clone.setAttribute('viewBox', `${b.x - pad} ${b.y - pad} ${b.w + pad * 2} ${b.h + pad * 2}`)
    clone.setAttribute('width', String(b.w + pad * 2))
    clone.setAttribute('height', String(b.h + pad * 2))
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    // Le classi Tailwind non esistono fuori dall'app: copio gli stili calcolati nei singoli elementi.
    const originals = svg.querySelectorAll('*')
    const copies = clone.querySelectorAll('*')
    originals.forEach((orig, i) => {
      const copy = copies[i]
      if (!copy) return
      const cs = getComputedStyle(orig)
      copy.setAttribute('fill', cs.fill)
      copy.setAttribute('stroke', cs.stroke)
      copy.setAttribute('stroke-width', cs.strokeWidth)
      copy.setAttribute('font-size', cs.fontSize)
      copy.setAttribute('font-weight', cs.fontWeight)
      copy.setAttribute('font-family', cs.fontFamily)
      copy.removeAttribute('class')
    })
    return new XMLSerializer().serializeToString(clone)
  }

  const exportSvg = () => {
    const xml = buildSvg()
    if (!doc || !xml) return
    const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml' }))
    const a = document.createElement('a')
    a.href = url
    a.download = exportFileName(doc.title, 'svg')
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const sNode = doc && sel.length === 1 ? doc.nodes.find((n) => n.id === sel[0]) : undefined
  const sEdge = doc && sel.length === 1 && !sNode ? doc.edges.find((e) => e.id === sel[0]) : undefined
  const selectedColor = sNode ? sNode.color : sEdge ? sEdge.color : null
  const pickTool = (t: Tool) => {
    setTool(t)
    setPendingFrom(null)
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {attachOpen && (
        <Modal
          title="Inserisci in allegati"
          onClose={() => {
            if (!attachBusy) setAttachOpen(false)
          }}
          footer={
            <>
              <button
                type="button"
                className={btnSecondary}
                onClick={() => setAttachOpen(false)}
                disabled={attachBusy}
              >
                Annulla
              </button>
              <button
                type="button"
                className={btnPrimary}
                onClick={() => void attachDiagram()}
                disabled={attachBusy || !attachTo}
              >
                {attachBusy ? 'Attendi…' : 'Inserisci'}
              </button>
            </>
          }
        >
          <div className="space-y-3">
            <p className="text-slate-400 text-sm">
              Il diagramma diventa un file SVG tra gli allegati di un task o di una nota. In un documento
              viene incorporato nel testo e si vede nell'anteprima Markdown.
            </p>
            <input
              className={field}
              placeholder="Cerca task, nota o documento…"
              value={attachQuery}
              onChange={(e) => setAttachQuery(e.target.value)}
              aria-label="Cerca destinazione"
            />
            <ul className="max-h-64 space-y-1 overflow-y-auto" aria-label="Destinazioni">
              {attachList.map((t) => (
                <li key={t.value}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={attachTo === t.value}
                    onClick={() => setAttachTo(t.value)}
                    className={`w-full px-3 py-2 text-left text-sm ${attachTo === t.value ? 'bg-slate-800 text-slate-100' : 'text-slate-300 hover:bg-slate-900'}`}
                  >
                    {t.label}
                  </button>
                </li>
              ))}
              {attachList.length === 0 && <li className="px-3 text-slate-500 text-sm">Nessun risultato.</li>}
            </ul>
            {attachError && <p className="text-rose-400 text-sm">{attachError}</p>}
          </div>
        </Modal>
      )}
      {aiOpen && (
        <Modal
          title="Diagramma con AI"
          onClose={() => {
            if (!aiBusy) setAiOpen(false)
          }}
          footer={
            <>
              <button
                type="button"
                className={btnSecondary}
                onClick={() => setAiOpen(false)}
                disabled={aiBusy}
              >
                Annulla
              </button>
              {doc && (
                <button
                  type="button"
                  className={btnSecondary}
                  onClick={() => void runAi('edit')}
                  disabled={aiBusy || !aiText.trim() || !aiType}
                >
                  Modifica questo
                </button>
              )}
              <button
                type="button"
                className={btnPrimary}
                onClick={() => void runAi('new')}
                disabled={aiBusy || !aiText.trim() || !aiType}
              >
                {aiBusy ? 'Attendi…' : 'Crea nuovo'}
              </button>
            </>
          }
        >
          <div className="space-y-3">
            <p className="text-slate-400 text-sm">
              Descrivi il diagramma da creare, oppure la modifica da fare a quello aperto. Il risultato si può
              annullare con Annulla.
            </p>
            <select
              className={field}
              value={aiType}
              onChange={(e) => setAiType(e.target.value as DiagramAiType | '')}
              aria-label="Tipo di diagramma"
            >
              <option value="">Scegli il tipo di diagramma (obbligatorio)…</option>
              {DIAGRAM_AI_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
            <textarea
              className={`${field} min-h-40 resize-y`}
              value={aiText}
              maxLength={DIAGRAM_AI_MAX_REQUEST}
              onChange={(e) => setAiText(e.target.value)}
              placeholder="Es. flowchart del login con OTP e blocco dopo 3 tentativi"
            />
            {aiError && <p className="text-rose-400 text-sm">{aiError}</p>}
          </div>
        </Modal>
      )}
      <div className="grid min-h-0 flex-1 grid-cols-[16rem_minmax(0,1fr)_20rem] gap-4 px-6 py-5">
        <aside className="flex min-h-0 flex-col gap-3 border-slate-800 border-r pr-4">
          <h1 className="font-semibold text-slate-100 text-lg">Diagrammi</h1>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={`${btnPrimary} w-full justify-center`} onClick={createDiagram}>
              <Plus size={16} /> Nuovo
            </button>
            <button
              type="button"
              className={`${btnSecondary} w-full justify-center`}
              onClick={() => {
                setAiType('')
                setAiOpen(true)
              }}
            >
              <Sparkles size={16} /> AI
            </button>
          </div>
          <ul className="min-h-0 space-y-1 overflow-y-auto">
            {(live ?? []).map((d) => (
              <li key={d.id} className="flex items-center gap-1">
                <button
                  type="button"
                  aria-current={doc?.id === d.id ? 'true' : undefined}
                  onClick={() => open(d)}
                  className={`min-w-0 flex-1 px-3 py-2 text-left text-sm ${doc?.id === d.id ? 'bg-slate-800 text-slate-100' : 'text-slate-300 hover:bg-slate-900'}`}
                >
                  <span className="block truncate">{d.title}</span>
                  <span className="block text-slate-500 text-xs">
                    {new Date(d.updatedAt).toLocaleString('it-IT')}
                  </span>
                </button>
                <button
                  type="button"
                  className={iconBtnDanger}
                  aria-label={`Sposta nel Cestino: ${d.title}`}
                  onClick={() => void trashDiagram(d)}
                >
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
            {live !== null && live.length === 0 && (
              <li className="px-3 text-slate-500 text-sm">Nessun diagramma.</li>
            )}
          </ul>

          <div className="min-h-0 shrink-0 space-y-2 overflow-y-auto border-slate-800 border-t pt-3">
            <p className="font-medium text-slate-200 text-sm">Elementi</p>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                className={chip(tool === 'select', true)}
                onClick={() => pickTool('select')}
              >
                Seleziona
              </button>
              <button type="button" className={chip(tool === 'edge', true)} onClick={() => pickTool('edge')}>
                Collega
              </button>
              <button type="button" className={chip(tool === 'free', true)} onClick={() => pickTool('free')}>
                Linea libera
              </button>
            </div>
            {tool === 'edge' || tool === 'free' ? (
              <div className="space-y-1">
                <p className="text-slate-500 text-xs">Tipo di freccia</p>
                <div className="grid grid-cols-2 gap-1">
                  {EDGE_KINDS.map((k) => (
                    <button
                      key={k}
                      type="button"
                      className={`${chip(edgeKind === k, true)} text-left`}
                      onClick={() => setEdgeKind(k)}
                    >
                      {EDGE_META[k]}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              GROUPS.map((g) => (
                <div key={g} className="space-y-1">
                  <p className="text-slate-500 text-xs">{g}</p>
                  <div className="grid grid-cols-2 gap-1">
                    {DIAGRAM_KINDS.filter((k) => KIND_META[k].group === g).map((k) => (
                      <button
                        key={k}
                        type="button"
                        className={`${chip(tool === k, true)} text-left`}
                        onClick={() => pickTool(k)}
                      >
                        {KIND_META[k].label}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>

        {doc ? (
          <div className="flex min-h-0 min-w-0 flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="h-5 w-px bg-slate-800" />
              <button
                type="button"
                className={iconBtn}
                aria-label="Annulla"
                disabled={past.length === 0}
                onClick={undo}
              >
                <Undo2 size={16} />
              </button>
              <button
                type="button"
                className={iconBtn}
                aria-label="Ripeti"
                disabled={future.length === 0}
                onClick={redo}
              >
                <Redo2 size={16} />
              </button>
              <span className="h-5 w-px bg-slate-800" />
              <button
                type="button"
                className={iconBtn}
                aria-label="Copia"
                title="Copia (Ctrl+C)"
                disabled={sel.length === 0}
                onClick={() => copy(false)}
              >
                <Copy size={16} />
              </button>
              <button
                type="button"
                className={iconBtn}
                aria-label="Taglia"
                title="Taglia (Ctrl+X)"
                disabled={sel.length === 0}
                onClick={() => copy(true)}
              >
                <Scissors size={16} />
              </button>
              <button
                type="button"
                className={iconBtn}
                aria-label="Incolla"
                title="Incolla (Ctrl+V)"
                onClick={paste}
              >
                <ClipboardPaste size={16} />
              </button>
              <span className="h-5 w-px bg-slate-800" />
              <button
                type="button"
                className={iconBtnDanger}
                aria-label="Elimina selezione"
                title="Elimina selezione (Canc)"
                disabled={sel.length === 0}
                onClick={deleteSel}
              >
                <Trash2 size={16} />
              </button>
              <span className="h-5 w-px bg-slate-800" />
              <button
                type="button"
                className={iconBtn}
                aria-label="Riduci"
                onClick={() => setView((v) => ({ ...v, z: clamp(v.z / 1.2, ZOOM_MIN, ZOOM_MAX) }))}
              >
                <ZoomOut size={16} />
              </button>
              <button
                type="button"
                className="min-w-14 px-2 text-center text-slate-300 text-xs tabular-nums hover:text-white"
                onClick={() => setView(DEFAULT_VIEW)}
                aria-label="Zoom al 100%"
              >
                {Math.round(view.z * 100)}%
              </button>
              <button
                type="button"
                className={iconBtn}
                aria-label="Ingrandisci"
                onClick={() => setView((v) => ({ ...v, z: clamp(v.z * 1.2, ZOOM_MIN, ZOOM_MAX) }))}
              >
                <ZoomIn size={16} />
              </button>
              <button
                type="button"
                className={iconBtn}
                aria-label="Adatta alla vista"
                title="Adatta il diagramma alla vista"
                onClick={fitView}
              >
                <Scan size={16} />
              </button>
              <span className="ml-auto text-slate-500 text-xs">{STATUS_TEXT[saveState]}</span>
            </div>

            <div className="relative min-h-0 flex-1 overflow-hidden border border-slate-800 bg-canvas">
              <svg
                ref={svgRef}
                role="img"
                aria-label="Editor del diagramma"
                className="h-full w-full touch-none select-none"
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={onUp}
              >
                <defs>
                  <marker
                    id="m-arrow"
                    viewBox="0 0 10 10"
                    refX="10"
                    refY="5"
                    markerWidth="12"
                    markerHeight="12"
                    markerUnits="userSpaceOnUse"
                    orient="auto-start-reverse"
                  >
                    <path d="M0,0 L10,5 L0,10 z" className="fill-slate-300" />
                  </marker>
                  <marker
                    id="m-tri"
                    viewBox="0 0 10 10"
                    refX="10"
                    refY="5"
                    markerWidth="14"
                    markerHeight="14"
                    markerUnits="userSpaceOnUse"
                    orient="auto-start-reverse"
                  >
                    <path
                      d="M0,0 L10,5 L0,10 z"
                      className="fill-slate-900 stroke-slate-300"
                      strokeWidth="1.2"
                    />
                  </marker>
                  <marker
                    id="m-dia"
                    viewBox="0 0 10 10"
                    refX="5"
                    refY="5"
                    markerWidth="14"
                    markerHeight="14"
                    markerUnits="userSpaceOnUse"
                    orient="auto-start-reverse"
                  >
                    <path d="M0,5 L5,0 L10,5 L5,10 z" className="fill-slate-300" />
                  </marker>
                  <marker
                    id="m-dia-hollow"
                    viewBox="0 0 10 10"
                    refX="5"
                    refY="5"
                    markerWidth="14"
                    markerHeight="14"
                    markerUnits="userSpaceOnUse"
                    orient="auto-start-reverse"
                  >
                    <path
                      d="M0,5 L5,0 L10,5 L5,10 z"
                      className="fill-slate-900 stroke-slate-300"
                      strokeWidth="1.2"
                    />
                  </marker>
                </defs>
                <rect
                  data-bg
                  x={-100000}
                  y={-100000}
                  width={200000}
                  height={200000}
                  fill="transparent"
                  onPointerDown={onBgDown}
                />
                <g data-content transform={`translate(${view.x} ${view.y}) scale(${view.z})`}>
                  {draft && (
                    <line
                      x1={draft.x1}
                      y1={draft.y1}
                      x2={draft.x2}
                      y2={draft.y2}
                      data-ui
                      className="stroke-sky-400"
                      strokeDasharray="4 3"
                      strokeWidth={1.5}
                    />
                  )}
                  {doc.edges.map((edge) => (
                    <EdgeView
                      key={edge.id}
                      diagram={doc}
                      edge={edge}
                      selected={sel.includes(edge.id)}
                      onDown={(e) => onEdgeDown(e, edge)}
                      onLabelDown={(e) => onLabelDown(e, edge)}
                      onEndDown={(e, which) => onEndDown(e, edge, which)}
                      onBendDown={(e, which) => onBendDown(e, edge, which)}
                      onBendReset={(which) => resetBend(edge, which)}
                    />
                  ))}
                  {doc.nodes.map((node) => (
                    <NodeView
                      key={node.id}
                      node={node}
                      selected={sel.includes(node.id)}
                      pending={pendingFrom === node.id}
                      onDown={(e) => onNodeDown(e, node)}
                      onResizeDown={(e) => onResizeDown(e, node)}
                      showPorts={tool === 'edge'}
                      onPortDown={(e, port) => onPortDown(e, node, port)}
                      onDouble={() => {
                        setSel([node.id])
                        window.setTimeout(() => {
                          labelRef.current?.focus()
                          labelRef.current?.select()
                        }, 0)
                      }}
                    />
                  ))}
                </g>
              </svg>
              <p className="pointer-events-none absolute bottom-2 left-2 bg-slate-950/80 px-2 py-1 text-slate-400 text-xs">
                {tool === 'edge'
                  ? pendingFrom
                    ? 'Ora clicca il nodo di arrivo. Esc annulla.'
                    : 'Clicca il nodo di partenza, poi quello di arrivo.'
                  : 'Rotella: zoom · trascina lo sfondo: sposta la vista · Ctrl+C/V/X/D: copia, incolla, taglia, duplica'}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-slate-500 text-sm">
            {live === null ? 'Caricamento…' : 'Crea un diagramma per iniziare.'}
          </p>
        )}

        {doc && (
          <aside className="min-h-0 space-y-4 overflow-y-auto border-slate-800 border-l pl-4">
            <h2 className="font-medium text-slate-200 text-sm">
              {sNode ? 'Elemento' : sEdge ? 'Freccia' : 'Diagramma'}
            </h2>
            {sNode && (
              <>
                <p className="text-slate-500 text-xs">{KIND_META[sNode.kind].label}</p>
                <Label text="Etichetta">
                  <input
                    ref={labelRef}
                    className={field}
                    value={sNode.label}
                    maxLength={DIAGRAM_TEXT_MAX}
                    onChange={(e) => patchNode(sNode.id, { label: e.target.value })}
                    onBlur={endEdit}
                  />
                </Label>
                {LISTED_KINDS.includes(sNode.kind) && (
                  <Label text="Righe (una per riga)">
                    <textarea
                      className={`${field} min-h-32 resize-y font-mono text-xs`}
                      value={sNode.lines.join('\n')}
                      onChange={(e) =>
                        patchNode(sNode.id, {
                          lines: e.target.value
                            .split('\n')
                            .slice(0, DIAGRAM_LINES_MAX)
                            .map((l) => l.slice(0, DIAGRAM_LINE_MAX)),
                        })
                      }
                      onBlur={endEdit}
                    />
                  </Label>
                )}
              </>
            )}
            {sEdge && (
              <>
                <Label text="Tipo di freccia">
                  <select
                    className={field}
                    value={sEdge.kind}
                    onChange={(e) =>
                      apply({
                        ...doc,
                        edges: doc.edges.map((x) =>
                          x.id === sEdge.id ? { ...x, kind: e.target.value as EdgeKind } : x,
                        ),
                      })
                    }
                  >
                    {EDGE_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {EDGE_META[k]}
                      </option>
                    ))}
                  </select>
                </Label>
                <Label text="Etichetta (es. 1..*)">
                  <input
                    className={field}
                    value={sEdge.label}
                    maxLength={DIAGRAM_TEXT_MAX}
                    onChange={(e) => patchEdge(sEdge.id, { label: e.target.value })}
                    onBlur={endEdit}
                  />
                </Label>
              </>
            )}
            {sel.length > 0 && (
              <div className="space-y-2">
                <p className="text-slate-400 text-xs">Colore</p>
                <div className="flex flex-wrap gap-2">
                  <Swatch
                    label="Predefinito"
                    active={selectedColor === null}
                    className="border-slate-500 bg-slate-900"
                    onClick={() => setColor(null)}
                  />
                  {DIAGRAM_COLORS.map((c) => (
                    <Swatch
                      key={c}
                      label={DIAGRAM_COLOR_LABEL[c]}
                      active={selectedColor === c}
                      className={SWATCH_CLASS[c]}
                      onClick={() => setColor(c)}
                    />
                  ))}
                </div>
              </div>
            )}
            {sel.length > 0 && (
              <button type="button" className={btnDanger} onClick={deleteSel}>
                <Trash2 size={14} /> Elimina selezione
              </button>
            )}
            {sel.length === 0 && (
              <>
                <Label text="Titolo">
                  <input
                    className={field}
                    value={doc.title}
                    maxLength={DIAGRAM_TITLE_MAX}
                    onChange={(e) => liveEdit((d) => ({ ...d, title: e.target.value }))}
                    onBlur={endEdit}
                  />
                </Label>
                <p className="text-slate-500 text-xs">
                  {doc.nodes.length} elementi, {doc.edges.length} frecce. Seleziona un elemento per
                  modificarne il testo e il colore.
                </p>
                <button type="button" className={btnSecondary} onClick={exportSvg}>
                  <Download size={14} /> Esporta SVG
                </button>
                <button
                  type="button"
                  className={btnSecondary}
                  onClick={() => {
                    setAttachQuery('')
                    setAttachOpen(true)
                  }}
                >
                  <Paperclip size={14} /> Inserisci in allegati
                </button>
                <button type="button" className={btnDanger} onClick={() => void trashDiagram(doc)}>
                  <Trash2 size={14} /> Sposta nel Cestino
                </button>
              </>
            )}
          </aside>
        )}
      </div>
    </div>
  )
}

function Swatch({
  label,
  active,
  className,
  onClick,
}: {
  label: string
  active: boolean
  className: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={label}
      onClick={onClick}
      className={`size-6 border ${active ? 'border-white ring-1 ring-white' : 'border-slate-700'} ${className}`}
    />
  )
}

const LABEL = 'fill-slate-100'

function NodeView({
  node,
  selected,
  pending,
  onDown,
  onResizeDown,
  onDouble,
  showPorts,
  onPortDown,
}: {
  node: DiagramNode
  selected: boolean
  pending: boolean
  onDown: (e: ReactPointerEvent<SVGGElement>) => void
  onResizeDown: (e: ReactPointerEvent<SVGRectElement>) => void
  onDouble: () => void
  showPorts: boolean
  onPortDown: (e: ReactPointerEvent<SVGCircleElement>, port: Port) => void
}) {
  const r = nodeRect(node)
  const { w, h } = r
  const listed = LISTED_KINDS.includes(node.kind)
  const head = headerHeight()
  const line = lineHeight()
  const box = boxClass(node.color)
  const stroke = { strokeWidth: 1.5 }
  let shape: ReactNode
  switch (node.kind) {
    case 'note':
      shape = (
        <rect
          width={w}
          height={h}
          className={node.color ? box : 'fill-amber-950 stroke-amber-400'}
          {...stroke}
        />
      )
      break
    case 'ellipse':
      shape = <ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} className={box} {...stroke} />
      break
    case 'terminal':
      shape = <rect width={w} height={h} rx={h / 2} className={box} {...stroke} />
      break
    case 'state':
      shape = <rect width={w} height={h} rx={12} className={box} {...stroke} />
      break
    case 'lifeline':
      shape = (
        <>
          <rect width={w} height={36} className={box} {...stroke} />
          <line
            x1={w / 2}
            x2={w / 2}
            y1={36}
            y2={h}
            strokeDasharray="6 4"
            className="stroke-slate-500"
            strokeWidth={1.5}
          />
        </>
      )
      break
    case 'cloud':
      shape = (
        <path
          d={`M${w * 0.25},${h * 0.85} A${w * 0.2},${h * 0.2} 0 0 1 ${w * 0.2},${h * 0.5} A${w * 0.25},${h * 0.3} 0 0 1 ${w * 0.5},${h * 0.25} A${w * 0.3},${h * 0.35} 0 0 1 ${w * 0.82},${h * 0.45} A${w * 0.2},${h * 0.2} 0 0 1 ${w * 0.75},${h * 0.85} Z`}
          className={box}
          {...stroke}
        />
      )
      break
    case 'server':
      shape = (
        <>
          <rect width={w} height={h} rx={4} className={box} {...stroke} />
          <line x1={0} x2={w} y1={h / 3} y2={h / 3} className="stroke-current" strokeWidth={1} />
          <line x1={0} x2={w} y1={(2 * h) / 3} y2={(2 * h) / 3} className="stroke-current" strokeWidth={1} />
        </>
      )
      break
    case 'queue':
      shape = (
        <>
          <rect width={w} height={h} rx={h / 2} className={box} {...stroke} />
          <line x1={w / 3} x2={w / 3} y1={4} y2={h - 4} className="stroke-current" strokeWidth={1} />
          <line
            x1={(2 * w) / 3}
            x2={(2 * w) / 3}
            y1={4}
            y2={h - 4}
            className="stroke-current"
            strokeWidth={1}
          />
        </>
      )
      break
    case 'external':
      shape = <rect width={w} height={h} className={box} strokeDasharray="6 4" {...stroke} />
      break
    case 'database': {
      const rx = w / 2
      const ry = Math.min(14, h / 4)
      shape = (
        <>
          <path
            d={`M0,${ry} L0,${h - ry} A${rx},${ry} 0 0 0 ${w},${h - ry} L${w},${ry} Z`}
            className={box}
            {...stroke}
          />
          <ellipse cx={rx} cy={ry} rx={rx} ry={ry} className={box} {...stroke} />
        </>
      )
      break
    }
    case 'data':
      shape = <polygon points={`${w * 0.15},0 ${w},0 ${w * 0.85},${h} 0,${h}`} className={box} {...stroke} />
      break
    case 'decision':
      shape = (
        <polygon points={`${w / 2},0 ${w},${h / 2} ${w / 2},${h} 0,${h / 2}`} className={box} {...stroke} />
      )
      break
    case 'state-start':
      shape = (
        <circle cx={12} cy={12} r={12} className={node.color ? EDGE_FILL[node.color] : 'fill-slate-100'} />
      )
      break
    case 'state-end':
      shape = (
        <>
          <circle cx={12} cy={12} r={11} className="fill-transparent stroke-slate-100" strokeWidth={2} />
          <circle cx={12} cy={12} r={6} className={node.color ? EDGE_FILL[node.color] : 'fill-slate-100'} />
        </>
      )
      break
    case 'text':
      shape = null
      break
    case 'actor': {
      // Omino UML: testa, busto, braccia e gambe; l'etichetta va sotto la figura.
      const cx = w / 2
      shape = (
        <g className={`${edgeClass(node.color)} fill-none`} strokeWidth={1.8}>
          <circle cx={cx} cy={10} r={9} />
          <line x1={cx} y1={19} x2={cx} y2={44} />
          <line x1={cx - 16} y1={28} x2={cx + 16} y2={28} />
          <line x1={cx} y1={44} x2={cx - 13} y2={66} />
          <line x1={cx} y1={44} x2={cx + 13} y2={66} />
        </g>
      )
      break
    }
    case 'uml-class':
    case 'er-table':
      shape = (
        <>
          <rect width={w} height={h} className={box} {...stroke} />
          <rect width={w} height={head} className="fill-slate-800 stroke-slate-400" {...stroke} />
          <line x1={0} x2={w} y1={head} y2={head} className="stroke-slate-400" {...stroke} />
          {node.lines.map((text, i) => (
            <text
              key={`${i}-${text}`}
              x={8}
              y={head + line * i + line / 2}
              dominantBaseline="middle"
              className={`${LABEL} text-[12px]`}
              fontFamily={node.kind === 'er-table' ? 'monospace' : undefined}
            >
              {text}
            </text>
          ))}
        </>
      )
      break
    default:
      shape = <rect width={w} height={h} className={box} {...stroke} />
  }
  const showLabel = !['state-start', 'state-end', 'uml-class', 'er-table', 'actor', 'lifeline'].includes(
    node.kind,
  )
  return (
    <g
      transform={`translate(${r.x} ${r.y})`}
      onPointerDown={onDown}
      onDoubleClick={onDouble}
      className="cursor-move"
      role="button"
      aria-label="Elemento del diagramma"
    >
      <rect width={w} height={h} fill="transparent" />
      {shape}
      {showLabel && (
        <Multiline lines={wrapLabel(node.label, w)} x={w / 2} y={h / 2} className={`${LABEL} text-[13px]`} />
      )}
      {node.kind === 'lifeline' && (
        <Multiline
          lines={wrapLabel(node.label, w, 2)}
          x={w / 2}
          y={18}
          className={`${LABEL} text-[13px] font-semibold`}
        />
      )}
      {node.kind === 'actor' && (
        <text
          x={w / 2}
          y={h - 8}
          textAnchor="middle"
          dominantBaseline="middle"
          className={`${LABEL} text-[13px]`}
        >
          {node.label}
        </text>
      )}
      {listed && (
        <Multiline
          lines={wrapLabel(node.label, w, 1)}
          x={w / 2}
          y={head / 2}
          className={`${LABEL} text-[13px] font-semibold`}
        />
      )}
      {selected && (
        <rect
          data-ui
          x={-4}
          y={-4}
          width={w + 8}
          height={h + 8}
          fill="none"
          className="stroke-sky-400"
          strokeDasharray="4 3"
        />
      )}
      {showPorts &&
        PORTS.map((port) => {
          const pt = portPoint({ x: 0, y: 0, w, h }, port)
          return (
            <circle
              key={port}
              data-ui
              cx={pt.x}
              cy={pt.y}
              r={5}
              className="cursor-crosshair fill-emerald-400 stroke-slate-950"
              onPointerDown={(e) => onPortDown(e, port)}
            />
          )
        })}
      {selected && (
        <rect
          data-ui
          x={w - 2}
          y={h - 2}
          width={10}
          height={10}
          className="cursor-nwse-resize fill-sky-400 stroke-slate-950"
          onPointerDown={onResizeDown}
        />
      )}
      {pending && (
        <rect
          data-ui
          x={-6}
          y={-6}
          width={w + 12}
          height={h + 12}
          fill="none"
          className="stroke-amber-400"
          strokeWidth={2}
        />
      )}
    </g>
  )
}

const EDGE_FILL: Record<DiagramColor, string> = {
  sky: 'fill-sky-400',
  emerald: 'fill-emerald-400',
  amber: 'fill-amber-400',
  rose: 'fill-rose-400',
  violet: 'fill-violet-400',
}

/** Destinazioni possibili per l'allegato: task, note e documenti non nel Cestino. */
function attachTargets(tasks: Task[], notes: Note[], docs: Doc[]): { value: string; label: string }[] {
  return [
    ...tasks
      .filter((t) => !t.deletedAt)
      .map((t) => ({ value: `task:${t.id}`, label: `Task: ${t.title || 'Senza titolo'}` })),
    ...notes
      .filter((n) => !n.deletedAt)
      .map((n) => ({
        value: `note:${n.id}`,
        label: `Nota: ${n.title || n.content.split('\n')[0] || 'Nota'}`,
      })),
    ...docs
      .filter((d) => !d.deletedAt)
      .map((d) => ({ value: `doc:${d.id}`, label: `Documento: ${d.title || 'Senza titolo'}` })),
  ]
}

const targetLabel = (value: string, tasks: Task[], notes: Note[], docs: Doc[]): string =>
  attachTargets(tasks, notes, docs)
    .find((t) => t.value === value)
    ?.label.replace(/^[^:]+: /, '') ?? 'destinazione'

/** SVG come `data:` incorporabile in Markdown. */
function svgToDataUri(xml: string): string {
  let binary = ''
  for (const byte of new TextEncoder().encode(xml)) binary += String.fromCharCode(byte)
  return `data:image/svg+xml;base64,${btoa(binary)}`
}

/** Testo su più righe centrato sul punto dato (ogni riga è un tspan). */
function Multiline({ lines, x, y, className }: { lines: string[]; x: number; y: number; className: string }) {
  const top = (-(lines.length - 1) * LINE_STEP) / 2
  return (
    <text x={x} y={y} textAnchor="middle" dominantBaseline="middle" className={className}>
      {lines.map((line, i) => (
        <tspan key={`${i}-${line}`} x={x} dy={i === 0 ? top : LINE_STEP}>
          {line}
        </tspan>
      ))}
    </text>
  )
}

const LINE_STEP = 16

function EdgeView({
  diagram,
  edge,
  selected,
  onDown,
  onLabelDown,
  onEndDown,
  onBendDown,
  onBendReset,
}: {
  diagram: Diagram
  edge: DiagramEdge
  selected: boolean
  onDown: (e: ReactPointerEvent<SVGGElement>) => void
  onLabelDown: (e: ReactPointerEvent<SVGTextElement>) => void
  onEndDown: (e: ReactPointerEvent<SVGRectElement>, which: 1 | 2) => void
  onBendDown: (e: ReactPointerEvent<SVGRectElement>, which: 1 | 2 | 3) => void
  onBendReset: (which: 1 | 2 | 3) => void
}) {
  const pts = edgePoints(diagram, edge)
  if (!pts) return null
  const p1 = pts[0]
  const p2 = pts[pts.length - 1]
  const d = pts.map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x},${pt.y}`).join(' ')
  const dashed = edge.kind === 'dashed-arrow' || edge.kind === 'dependency' || edge.kind === 'dashed-line'
  const markerEnd =
    edge.kind === 'inheritance'
      ? 'url(#m-tri)'
      : edge.kind === 'arrow' ||
          edge.kind === 'dashed-arrow' ||
          edge.kind === 'dependency' ||
          edge.kind === 'message' ||
          edge.kind === 'bidirectional'
        ? 'url(#m-arrow)'
        : undefined
  const markerStart =
    edge.kind === 'composition'
      ? 'url(#m-dia)'
      : edge.kind === 'aggregation'
        ? 'url(#m-dia-hollow)'
        : edge.kind === 'bidirectional'
          ? 'url(#m-arrow)'
          : undefined
  // Il punto dell'etichetta sta a metà del tratto centrale (per le linee ad angolo è il segmento in mezzo).
  const a = pts[Math.floor((pts.length - 1) / 2)]
  const b = pts[Math.ceil((pts.length - 1) / 2)]
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  const route = isElbow(edge.kind) ? elbowRoute(edge, p1, p2) : null
  const horizontalRoute = Math.abs(p2.x - p1.x) >= Math.abs(p2.y - p1.y)
  return (
    <g onPointerDown={onDown} className="cursor-pointer">
      <path d={d} fill="none" stroke="transparent" strokeWidth={12} />
      {selected && (
        <path data-ui d={d} fill="none" className="stroke-sky-400" strokeWidth={4} opacity={0.5} />
      )}
      <path
        d={d}
        fill="none"
        className={edgeClass(edge.color)}
        strokeWidth={1.5}
        strokeDasharray={dashed ? '6 4' : undefined}
        markerEnd={markerEnd}
        markerStart={markerStart}
      />
      {selected && edge.from === null && (
        <>
          <rect
            data-ui
            x={p1.x - 5}
            y={p1.y - 5}
            width={10}
            height={10}
            className="cursor-crosshair fill-sky-400 stroke-slate-950"
            onPointerDown={(e) => onEndDown(e, 1)}
          />
          <rect
            data-ui
            x={p2.x - 5}
            y={p2.y - 5}
            width={10}
            height={10}
            className="cursor-crosshair fill-sky-400 stroke-slate-950"
            onPointerDown={(e) => onEndDown(e, 2)}
          />
        </>
      )}
      {selected && route && (
        <>
          <rect
            data-ui
            x={route.a.x - 5}
            y={route.a.y - 5}
            width={10}
            height={10}
            className={`${horizontalRoute ? 'cursor-ew-resize' : 'cursor-ns-resize'} fill-sky-400 stroke-slate-950`}
            role="button"
            aria-label="Quadratino di piega"
            onPointerDown={(e) => onBendDown(e, 1)}
            onDoubleClick={() => onBendReset(1)}
          />
          <rect
            data-ui
            x={route.b.x - 5}
            y={route.b.y - 5}
            width={10}
            height={10}
            className={`${horizontalRoute ? 'cursor-ns-resize' : 'cursor-ew-resize'} fill-sky-400 stroke-slate-950`}
            role="button"
            aria-label="Quadratino di piega"
            onPointerDown={(e) => onBendDown(e, 2)}
            onDoubleClick={() => onBendReset(2)}
          />
          <rect
            data-ui
            x={route.c.x - 5}
            y={route.c.y - 5}
            width={10}
            height={10}
            className={`${horizontalRoute ? 'cursor-ew-resize' : 'cursor-ns-resize'} fill-sky-400 stroke-slate-950`}
            role="button"
            aria-label="Quadratino di piega"
            onPointerDown={(e) => onBendDown(e, 3)}
            onDoubleClick={() => onBendReset(3)}
          />
        </>
      )}
      {edge.label && (
        <text
          x={mid.x + edge.lx}
          y={mid.y - 6 + edge.ly}
          textAnchor="middle"
          className="cursor-move fill-slate-300 text-[12px]"
          onPointerDown={onLabelDown}
        >
          {edge.label}
        </text>
      )}
    </g>
  )
}
