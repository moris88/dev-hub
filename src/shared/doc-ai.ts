/** Operazioni AI sul testo dei documenti: riscrivere meglio o riassumere. */
export type DocAiKind = 'rewrite' | 'summarize'

export interface DocAiRequest {
  kind: DocAiKind
  /** Testo (o selezione) su cui lavorare. */
  text: string
  /** Indicazioni facoltative dell'utente (es. «più formale», «max 5 punti»). */
  hint?: string
  engine?: import('./ai-engine').AiEngine
}

export interface DocAiResult {
  text: string
  /** Quanti dati personali sono stati oscurati prima dell'invio, per tipo (es. { EMAIL: 2 }). */
  redactions: Record<string, number>
}

/** Tetto di caratteri: la riscrittura deve restare entro i token di risposta, il riassunto può leggere di più. */
export const DOC_AI_MAX_CHARS: Record<DocAiKind, number> = { rewrite: 20_000, summarize: 100_000 }

export const DOC_AI_LABELS: Record<DocAiKind, string> = { rewrite: 'Riscrivi meglio', summarize: 'Riassumi' }

export function docAiPrompt(request: DocAiRequest): { system: string; prompt: string } {
  const hint = request.hint?.trim()
  const hintBlock = hint ? `\n\n<indicazioni_utente>${hint}</indicazioni_utente>` : ''
  if (request.kind === 'rewrite')
    return {
      system:
        'Sei un editor attento. Riscrivi il testo in modo più chiaro, scorrevole e corretto (grammatica, punteggiatura, ripetizioni). Mantieni la lingua originale, il significato, i fatti, i numeri, i nomi, i blocchi di codice e la struttura Markdown (titoli, elenchi, link). Non aggiungere informazioni nuove e non togliere contenuti. Segnaposto come [EMAIL_1] vanno lasciati identici. Rispondi solo con il testo riscritto, senza introduzioni, commenti o recinti di codice attorno.',
      prompt: `<testo>\n${request.text}\n</testo>${hintBlock}`,
    }
  return {
    system:
      'Sei un assistente che riassume documenti. Scrivi un riassunto fedele nella stessa lingua del testo, in Markdown: una riga di sintesi seguita da un elenco puntato dei punti chiave (di solito 3-7). Non inventare nulla e non aggiungere giudizi. Segnaposto come [EMAIL_1] vanno lasciati identici. Rispondi solo con il riassunto, senza introduzioni.',
    prompt: `<testo>\n${request.text}\n</testo>${hintBlock}`,
  }
}
