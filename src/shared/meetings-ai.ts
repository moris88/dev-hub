// Riunioni con AI: prompt, schemi dei tool e lettura delle risposte. Puro e testato.
import { MEETING_LIMITS } from './meetings'

export const MEETING_SUMMARY_SYSTEM = `Analizzi la trascrizione di una riunione di lavoro, in italiano.
Estrai i punti importanti (decisioni, richieste, problemi, scadenze) e le azioni da fare.
Per ogni azione indica cosa fare, chi se ne occupa (se detto) e la scadenza (se detta, altrimenti vuota).
I clienti sono già indicati con alias («Cliente A», «Cliente B»): usa esattamente questi alias e non
cercare né inventare nomi reali. Non aggiungere nulla che non sia nel testo.
Se il testo è un blocco di una riunione più lunga, riassumi solo quel blocco.`

export const MEETING_SUMMARY_TOOL = {
  name: 'submit_meeting_summary',
  description: 'Consegna i punti importanti e le azioni della trascrizione.',
  input_schema: {
    type: 'object' as const,
    properties: {
      points: {
        type: 'array' as const,
        items: { type: 'string' as const },
        description: 'Punti importanti, in ordine di rilevanza (massimo 12)',
      },
      actions: {
        type: 'array' as const,
        items: {
          type: 'object' as const,
          properties: {
            text: {
              type: 'string' as const,
              description: 'Azione da fare, in una frase',
            },
            owner: {
              type: 'string' as const,
              description: 'Chi se ne occupa, o vuoto',
            },
            due: {
              type: 'string' as const,
              description: 'Scadenza detta in riunione, o vuoto',
            },
          },
          required: ['text', 'owner', 'due'],
        },
        description: 'Azioni da fare (massimo 15)',
      },
    },
    required: ['points', 'actions'],
  },
}

export const MEETING_WARNINGS_SYSTEM = `Ricevi le riunioni già avvenute su un progetto (anche nessuna) e il testo o il riassunto di una nuova riunione.
Segnala le cose importanti che cambiano lo stato del progetto:
- decisioni prese o cambiate rispetto alle riunioni precedenti;
- richieste nuove, da chiunque arrivino;
- modifiche a richieste già fatte in precedenza (cambiate, annullate, spostate);
- cambi di pianificazione o di scadenze.
Ogni avviso deve dire cosa è cambiato e, se si capisce, chi lo ha detto o chiesto. Se non c'è nulla di importante, restituisci una lista vuota. Non inventare.
Usa gli alias dei clienti così come sono scritti.`

export const MEETING_WARNINGS_TOOL = {
  name: 'submit_meeting_warnings',
  description:
    'Consegna gli avvisi: decisioni, richieste nuove o modificate, cambi di scadenze o pianificazione.',
  input_schema: {
    type: 'object' as const,
    properties: {
      warnings: {
        type: 'array' as const,
        items: {
          type: 'object' as const,
          properties: {
            text: {
              type: 'string' as const,
              description: 'Avviso in una o due frasi',
            },
          },
          required: ['text'],
        },
        description: 'Avvisi (lista vuota se non ci sono incongruenze)',
      },
    },
    required: ['warnings'],
  },
}

export interface SummaryOutput {
  points: string[]
  actions: { text: string; owner: string; due: string }[]
}

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
const clip = (v: unknown, max = MEETING_LIMITS.textMax): string =>
  typeof v === 'string' ? v.trim().slice(0, max) : ''

/** Legge la risposta del tool di riassunto: scarta voci vuote e tronca le liste. */
export function parseSummaryOutput(raw: unknown): SummaryOutput {
  const o = obj(raw)
  const points = (Array.isArray(o.points) ? o.points : [])
    .map((p) => clip(p))
    .filter(Boolean)
    .slice(0, MEETING_LIMITS.maxPoints)
  const actions = (Array.isArray(o.actions) ? o.actions : [])
    .map((a) => {
      const v = obj(a)
      return { text: clip(v.text), owner: clip(v.owner), due: clip(v.due) }
    })
    .filter((a) => a.text)
    .slice(0, MEETING_LIMITS.maxActions)
  return { points, actions }
}

/** Legge la risposta del tool degli avvisi: senza duplicati, con un tetto. */
export function parseWarningsOutput(raw: unknown): string[] {
  const o = obj(raw)
  const list = Array.isArray(o.warnings) ? o.warnings : []
  const seen = new Set<string>()
  const out: string[] = []
  for (const w of list) {
    const text = clip(obj(w).text)
    if (!text || seen.has(text)) continue
    seen.add(text)
    out.push(text)
  }
  return out.slice(0, MEETING_LIMITS.maxWarnings)
}

/** Unisce i riassunti dei blocchi di una stessa trascrizione (stesso ordine, senza doppioni). */
export function mergeSummaryOutputs(parts: SummaryOutput[]): SummaryOutput {
  const points = [...new Set(parts.flatMap((p) => p.points))].slice(0, MEETING_LIMITS.maxPoints)
  const seen = new Set<string>()
  const actions = parts
    .flatMap((p) => p.actions)
    .filter((a) => {
      const key = a.text.toLowerCase()
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, MEETING_LIMITS.maxActions)
  return { points, actions }
}

/** Prompt di un blocco di trascrizione (il testo è già con alias e oscurato). */
export const summaryPrompt = (chunk: string, index: number, total: number): string =>
  `Blocco ${index + 1} di ${total} della trascrizione.\n\n<trascrizione>\n${chunk}\n</trascrizione>`

/** Prompt degli avvisi: riassunti precedenti e nuova riunione, entrambi già oscurati. */
export const warningsPrompt = (previous: string, current: string): string =>
  `<riunioni_precedenti>\n${previous}\n</riunioni_precedenti>\n\n<nuova_riunione>\n${current}\n</nuova_riunione>`
