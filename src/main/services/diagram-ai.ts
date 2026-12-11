import { parseAiEngine } from '@shared/ai-engine'
import { normalizeDiagram } from '@shared/diagram'
import {
  DIAGRAM_AI_MAX_REQUEST,
  DIAGRAM_AI_SYSTEM,
  DIAGRAM_TOOL,
  type DiagramAiInput,
  type DiagramDraft,
  diagramAiPrompt,
  isDiagramAiType,
  parseDiagramDraft,
} from '@shared/diagram-ai'
import { callToolWith } from './ai-engine-call'

/** Crea o modifica un diagramma dalla richiesta. Non salva: il renderer applica e salva. */
export async function generateDiagram(raw: unknown, engine?: unknown): Promise<DiagramDraft> {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<DiagramAiInput>
  const request = typeof r.request === 'string' ? r.request.trim() : ''
  if (!request) throw new Error('Descrivi il diagramma da creare o la modifica da fare.')
  if (request.length > DIAGRAM_AI_MAX_REQUEST)
    throw new Error(`Richiesta troppo lunga (massimo ${DIAGRAM_AI_MAX_REQUEST} caratteri).`)
  if (!isDiagramAiType(r.type)) throw new Error('Scegli il tipo di diagramma.')
  const current = r.diagram && typeof r.diagram === 'object' ? normalizeDiagram(r.diagram) : null
  const { input } = await callToolWith(
    parseAiEngine(engine),
    DIAGRAM_AI_SYSTEM,
    diagramAiPrompt(request, current, r.type),
    DIAGRAM_TOOL,
    16_384,
  )
  return parseDiagramDraft(input, current)
}
