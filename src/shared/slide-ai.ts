// AI sulle presentazioni: revisione, modifica e creazione di Markdown a slide. Puro e testato.
import { slideGuidePrompt } from './slide-guide'

export type SlideAiKind = 'review' | 'edit' | 'create'

export interface SlideAiRequest {
  kind: SlideAiKind
  /** Testo completo del file (per revisione e modifica). */
  markdown?: string
  /** Argomento o richiesta per una presentazione nuova. */
  topic?: string
  /** Indicazioni facoltative dell'utente (es. «più sintetica», «pubblico tecnico»). */
  hint?: string
}

export type SlideFindingLevel = 'info' | 'warning' | 'error'

export interface SlideFinding {
  /** Slide interessata (da 0), oppure -1 per osservazioni sull'intero file. */
  slide: number
  level: SlideFindingLevel
  text: string
}

export type SlideAiResult =
  | { kind: 'review'; summary: string; findings: SlideFinding[]; redactions: Record<string, number> }
  | { kind: 'edit' | 'create'; summary: string; markdown: string; redactions: Record<string, number> }

/** Tetto di caratteri per il file: la risposta deve stare nei token di output. */
export const SLIDE_AI_MAX_CHARS = 40_000
export const SLIDE_FINDINGS_MAX = 40

export const SLIDE_AI_SYSTEM = `Lavori su presentazioni scritte in Markdown per un team di sviluppo, in italiano.
Le slide sono separate da righe \`---\`. Le note del relatore stanno dopo il marcatore \`<!-- notes -->\`.
Mantieni sempre questa convenzione. Segnaposto come [EMAIL_1] vanno lasciati identici.`

export const SLIDE_REVIEW_TOOL = {
  name: 'submit_slide_review',
  description: 'Consegna la revisione della presentazione: un riepilogo e le osservazioni per slide.',
  input_schema: {
    type: 'object' as const,
    properties: {
      summary: { type: 'string' as const, description: 'Giudizio generale in due o tre frasi' },
      findings: {
        type: 'array' as const,
        description: 'Osservazioni concrete, al massimo 40',
        items: {
          type: 'object' as const,
          properties: {
            slide: { type: 'integer' as const, description: 'Numero della slide da 1; 0 = intero file' },
            level: { type: 'string' as const, enum: ['info', 'warning', 'error'] },
            text: { type: 'string' as const },
          },
          required: ['slide', 'level', 'text'],
        },
      },
    },
    required: ['summary', 'findings'],
  },
}

export const SLIDE_DECK_TOOL = {
  name: 'submit_slide_deck',
  description: 'Consegna il Markdown completo della presentazione con un breve riepilogo delle modifiche.',
  input_schema: {
    type: 'object' as const,
    properties: {
      summary: { type: 'string' as const, description: 'Cosa è cambiato, in una o due frasi' },
      markdown: { type: 'string' as const, description: 'Il file completo, con slide separate da ---' },
    },
    required: ['summary', 'markdown'],
  },
}

export function slideAiPrompt(request: SlideAiRequest): {
  system: string
  prompt: string
  tool: 'review' | 'deck'
} {
  const hint = request.hint?.trim()
  const hintBlock = hint ? `\n\n<indicazioni_utente>${hint}</indicazioni_utente>` : ''
  if (request.kind === 'review')
    return {
      system: `${SLIDE_AI_SYSTEM}\nRivedi la presentazione: chiarezza, struttura, errori di battitura, slide troppo dense, note mancanti. Non riscrivere il testo: segnala. Numera le slide da 1.`,
      prompt: `<presentazione>\n${request.markdown ?? ''}\n</presentazione>${hintBlock}`,
      tool: 'review',
    }
  if (request.kind === 'edit')
    return {
      system: `${SLIDE_AI_SYSTEM}\nApplica le modifiche richieste mantenendo il resto invariato (struttura, codice, link, note). Restituisci il file completo.\n\nGuida alla realizzazione delle presentazioni:\n${slideGuidePrompt()}`,
      prompt: `<presentazione>\n${request.markdown ?? ''}\n</presentazione>${hintBlock}`,
      tool: 'deck',
    }
  return {
    system: `${SLIDE_AI_SYSTEM}\nCrea una presentazione nuova sull'argomento indicato: una slide titolo, poi slide brevi (titolo e pochi punti), note del relatore dove utile. Restituisci il file completo.\n\nGuida alla realizzazione delle presentazioni:\n${slideGuidePrompt()}`,
    prompt: `<argomento>\n${request.topic ?? ''}\n</argomento>${hintBlock}`,
    tool: 'deck',
  }
}

const LEVELS = new Set<string>(['info', 'warning', 'error'])

/** Legge la revisione: scarta le osservazioni malformate e tronca il numero. */
export function parseSlideReview(raw: unknown): { summary: string; findings: SlideFinding[] } {
  const data = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const list = Array.isArray(data.findings) ? data.findings : []
  const findings: SlideFinding[] = []
  for (const item of list) {
    if (findings.length >= SLIDE_FINDINGS_MAX) break
    if (!item || typeof item !== 'object') continue
    const f = item as Record<string, unknown>
    const level = typeof f.level === 'string' && LEVELS.has(f.level) ? (f.level as SlideFindingLevel) : 'info'
    const text = typeof f.text === 'string' ? f.text.trim() : ''
    const num = typeof f.slide === 'number' && Number.isInteger(f.slide) ? f.slide : 0
    if (!text) continue
    // Nel tool la numerazione parte da 1; 0 = intero file (-1 internamente).
    findings.push({ slide: num > 0 ? num - 1 : -1, level, text })
  }
  return {
    summary: typeof data.summary === 'string' ? data.summary.trim() : '',
    findings,
  }
}

/** Legge il file proposto dall'AI: serve un Markdown non vuoto. */
export function parseSlideDeck(raw: unknown): { summary: string; markdown: string } {
  const data = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const markdown = typeof data.markdown === 'string' ? data.markdown.replace(/\r\n?/g, '\n').trim() : ''
  if (!markdown) throw new Error('Il modello non ha restituito una presentazione: riprova.')
  return { summary: typeof data.summary === 'string' ? data.summary.trim() : '', markdown: `${markdown}\n` }
}
