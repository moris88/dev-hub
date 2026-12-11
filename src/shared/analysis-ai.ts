/** Riassunto AI dell'analisi con il cliente: domande, risposte e note riscritte per la stima. */

export const MAX_ANALYSIS_INPUT = 40_000
export const MAX_ANALYSIS_SUMMARY = 20_000

export const ANALYSIS_SUMMARY_SYSTEM = `Sei un analista tecnico. Ricevi un'analisi fatta con un cliente: risposte a un questionario, domande da porre al cliente e note libere (spesso una domanda seguita dalla risposta del cliente).
Riscrivi tutto in italiano come requisiti chiari e leggibili, utili a chi deve stimare il lavoro.
- Usa Markdown con sezioni brevi (Obiettivo, Ambito, Funzionalità, Integrazioni e dati, Requisiti non funzionali, Punti aperti) e solo quelle pertinenti.
- Integra le risposte del cliente scritte nelle note nei punti giusti; correggi refusi e forma senza cambiare il senso.
- Non inventare nulla: ciò che non è noto va in «Punti aperti».
- Niente premesse né saluti.`

export const ANALYSIS_SUMMARY_TOOL = {
  name: 'submit_analysis_summary',
  description: "Consegna l'analisi riscritta in Markdown.",
  input_schema: {
    type: 'object' as const,
    properties: { summary: { type: 'string' as const, description: 'Analisi riscritta in Markdown' } },
    required: ['summary'],
  },
}

export function parseAnalysisInput(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) throw new Error("L'analisi è vuota.")
  if (raw.length > MAX_ANALYSIS_INPUT) throw new Error("L'analisi è troppo lunga per il riassunto.")
  return raw
}

export function parseAnalysisSummary(raw: unknown): string {
  const s = raw && typeof raw === 'object' ? (raw as Record<string, unknown>).summary : undefined
  if (typeof s !== 'string' || !s.trim()) throw new Error("L'AI non ha restituito un riassunto valido.")
  return s.trim().slice(0, MAX_ANALYSIS_SUMMARY)
}
