import { createPrivacySession } from '@shared/email/redact'
import {
  parseSlideDeck,
  parseSlideReview,
  SLIDE_AI_MAX_CHARS,
  SLIDE_DECK_TOOL,
  SLIDE_REVIEW_TOOL,
  type SlideAiRequest,
  type SlideAiResult,
  slideAiPrompt,
} from '@shared/slide-ai'
import { callToolWith } from './ai-engine-call'

const MAX_TOKENS = 8_192

/**
 * Revisione, modifica o creazione di una presentazione. Come per i documenti, i dati personali
 * vengono sostituiti da segnaposto prima dell'invio e ripristinati nella risposta. Nulla viene
 * scritto qui: il renderer mostra l'anteprima e salva solo dopo conferma.
 */
export async function runSlideAi(request: SlideAiRequest): Promise<SlideAiResult> {
  const kind = request.kind
  if (kind !== 'review' && kind !== 'edit' && kind !== 'create') throw new Error('Operazione sconosciuta.')
  const markdown = String(request.markdown ?? '')
  const topic = String(request.topic ?? '').trim()
  if (kind !== 'create' && !markdown.trim()) throw new Error('La presentazione è vuota.')
  if (kind === 'create' && !topic) throw new Error('Scrivi l’argomento della presentazione.')
  if (markdown.length > SLIDE_AI_MAX_CHARS)
    throw new Error(
      `Presentazione troppo lunga (${markdown.length.toLocaleString('it-IT')} caratteri, massimo ${SLIDE_AI_MAX_CHARS.toLocaleString('it-IT')}).`,
    )

  const session = createPrivacySession()
  const built = slideAiPrompt({
    kind,
    markdown: markdown ? session.redact(markdown) : undefined,
    topic: topic ? session.redact(topic.slice(0, 500)) : undefined,
    hint: request.hint ? session.redact(String(request.hint).slice(0, 500)) : undefined,
  })

  if (built.tool === 'review') {
    const { input } = await callToolWith(built.system, built.prompt, SLIDE_REVIEW_TOOL, MAX_TOKENS, 'slides')
    const review = parseSlideReview(input)
    return {
      kind: 'review',
      summary: session.restore(review.summary),
      findings: review.findings.map((f) => ({ ...f, text: session.restore(f.text) })),
      redactions: session.summary(),
    }
  }

  const { input } = await callToolWith(built.system, built.prompt, SLIDE_DECK_TOOL, MAX_TOKENS, 'slides')
  const deck = parseSlideDeck(input)
  return {
    kind: kind === 'create' ? 'create' : 'edit',
    summary: session.restore(deck.summary),
    markdown: session.restore(deck.markdown),
    redactions: session.summary(),
  }
}
