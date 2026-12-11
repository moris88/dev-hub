import { parseAiEngine } from '@shared/ai-engine'
import type { RetrospectiveInput } from '@shared/ipc'
import { callToolWith } from './ai-engine-call'

const RETRO_TOOL = {
  name: 'submit_retrospective',
  description: 'Consegna la nota retrospettiva in Markdown.',
  input_schema: {
    type: 'object' as const,
    properties: {
      text: { type: 'string' as const, description: 'Elenco puntato Markdown, massimo 10 righe' },
    },
    required: ['text'],
  },
}

/** Nota retrospettiva della settimana, con l'API o Claude Code (senza strumenti). */
export async function retrospective(input: RetrospectiveInput, engine: unknown): Promise<string> {
  const lines = input.events
    .map(
      (e) =>
        `- ${e.start.slice(0, 16).replace('T', ' ')}–${e.end.slice(11, 16)} · ${e.type} · ${e.title}${e.declined ? ' (rifiutato)' : ''}`,
    )
    .join('\n')
  const prompt = `Scrivi una breve nota retrospettiva in italiano (massimo 10 righe, elenco puntato Markdown) sulla settimana ${input.weekLabel}.
Evidenzia cosa è stato fatto, cosa è rimasto fuori dal calendario e cosa portare alla settimana successiva. Non inventare nulla oltre ai dati.

Slot della settimana:
${lines || '(nessuno)'}

Avvisi del piano:
${input.alerts.map((a) => `- ${a}`).join('\n') || '(nessuno)'}

Note già scritte dall'utente:
${input.notes || '(nessuna)'}`
  const { input: out } = await callToolWith(parseAiEngine(engine), undefined, prompt, RETRO_TOOL, 1_200)
  const text = out && typeof out === 'object' ? (out as { text?: unknown }).text : ''
  if (typeof text !== 'string' || !text.trim()) throw new Error("L'AI non ha restituito la nota: riprova.")
  return text.trim()
}
