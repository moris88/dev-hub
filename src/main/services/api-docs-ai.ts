import { parseAiEngine } from '@shared/ai-engine'
import {
  API_DOCS_SYSTEM,
  type ApiDocNote,
  apiDocsPrompt,
  normalizeAiOps,
  normalizeDocNotes,
} from '@shared/openapi'
import { callToolWith } from './ai-engine-call'

const str = (description: string) => ({ type: 'string', description })

const DOCS_TOOL = {
  name: 'submit_api_docs',
  description: 'Consegna riepilogo, descrizione e tag per ogni operazione.',
  input_schema: {
    type: 'object' as const,
    properties: {
      operations: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: str("Id dell'operazione, uguale a quello ricevuto"),
            summary: str('Riepilogo breve (massimo 10 parole)'),
            description: str('Una o due frasi su cosa fa'),
            tag: str('Gruppo, per esempio Ordini o Utenti'),
          },
          required: ['id', 'summary'],
        },
      },
    },
    required: ['operations'],
  },
}

/** Testi di documentazione per le richieste indicate. Riceve solo nomi di campi, mai valori. */
export async function describeApi(raw: unknown, engine?: unknown): Promise<Record<string, ApiDocNote>> {
  const ops = normalizeAiOps(raw)
  if (ops.length === 0) return {}
  const { input } = await callToolWith(
    parseAiEngine(engine),
    API_DOCS_SYSTEM,
    apiDocsPrompt(ops),
    DOCS_TOOL,
    8_192,
  )
  return normalizeDocNotes(input, new Set(ops.map((o) => o.id)))
}
