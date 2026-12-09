import type { EditWeekInput, EditWeekResult } from '@shared/ipc'
import { parseWeekEdits } from '@shared/planner/week-edit'
import { callTool } from './ai'

const MAX_REQUEST = 2_000
const str = (description: string) => ({ type: 'string', description })

const EDIT_WEEK_TOOL = {
  name: 'submit_week_edit',
  description: 'Restituisce le modifiche agli slot di progetto della settimana.',
  input_schema: {
    type: 'object' as const,
    properties: {
      changes: {
        type: 'array',
        description: 'Modifiche in ordine di applicazione. Vuoto se la richiesta non si può soddisfare.',
        items: {
          type: 'object',
          properties: {
            kind: { type: 'string', enum: ['move', 'delete', 'add'], description: 'Tipo di modifica' },
            slotId: str('Per move/delete: id dello slot, esattamente come fornito'),
            projectId: str('Per add: id del progetto, esattamente come fornito'),
            start: str('Per move/add: inizio, ora locale AAAA-MM-GGTHH:MM, minuti 00/15/30/45'),
            end: str('Per move/add: fine, ora locale AAAA-MM-GGTHH:MM, minuti 00/15/30/45'),
            reason: str('Motivo in una frase breve, in italiano'),
          },
          required: ['kind', 'reason'],
        },
      },
      summary: str('Cosa cambia, in 1-2 frasi in italiano; se qualcosa non si può fare, dillo qui'),
    },
    required: ['changes', 'summary'],
  },
}

/** L'AI traduce una richiesta scritta in modifiche agli slot di progetto; la validazione la fa il renderer prima di mostrarle. */
export async function editWeek(input: EditWeekInput): Promise<EditWeekResult> {
  const request = String(input.request ?? '')
    .trim()
    .slice(0, MAX_REQUEST)
  if (!request) throw new Error('Scrivi cosa vuoi cambiare nella settimana.')
  if (!input.slots.length && !input.projects.length)
    throw new Error('Non ci sono slot di progetto né progetti in priorità in questa settimana.')
  const prompt = `Sei un assistente di pianificazione per uno sviluppatore. Adesso è ${input.now}.
Modifica SOLO gli slot di lavoro sui progetti (P1/P2/P3) della settimana secondo la richiesta, poi chiama submit_week_edit.

Regole fisse:
- Puoi spostare (move), togliere (delete) o aggiungere (add) slot di progetto. Non toccare mai gli eventi in "busy" (meeting, ferie, permessi, obbligatori, emergenze).
- Gli slot stanno solo dentro le fasce di lavoro di ogni giorno (la pausa pranzo è esclusa), mai nel passato, a multipli di 15 minuti, senza sovrapporsi a nulla.
- Per gli slot nuovi usa solo i progetti forniti. Non inventare id.
- Fai solo ciò che viene chiesto; se qualcosa non è possibile non proporlo e spiegalo nel riepilogo.

Richiesta dell'utente:
"""${request}"""

Fasce di lavoro (JSON):
${JSON.stringify(input.days)}

Slot di progetto modificabili (JSON):
${JSON.stringify(input.slots)}

Eventi da non toccare (JSON):
${JSON.stringify(input.busy)}

Progetti in priorità (JSON):
${JSON.stringify(input.projects)}`
  const { input: raw } = await callTool(undefined, prompt, EDIT_WEEK_TOOL, 4_000)
  return parseWeekEdits(raw)
}
