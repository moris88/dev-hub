import type Anthropic from '@anthropic-ai/sdk'
import { DOC_AI_MAX_CHARS, type DocAiRequest, type DocAiResult, docAiPrompt } from '@shared/doc-ai'
import { createPrivacySession } from '@shared/email/redact'
import { mergeSystem } from '@shared/system-prompt'
import { client, explain } from './ai'
import { recordUsage } from './ai-usage'

const MAX_TOKENS = 8_192

const textOf = (blocks: Anthropic.ContentBlock[]): string =>
  blocks
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('\n')
    .trim()

/**
 * Riscrive o riassume il testo di un documento con l'API Anthropic dell'app. Come per le email,
 * i dati personali (email, telefoni, IBAN, chiavi…) vengono sostituiti da segnaposto prima
 * dell'invio e ripristinati nella risposta.
 */
export async function runDocAi(request: DocAiRequest): Promise<DocAiResult> {
  const kind = request.kind
  if (kind !== 'rewrite' && kind !== 'summarize') throw new Error('Operazione sconosciuta.')
  const text = String(request.text ?? '')
  if (!text.trim()) throw new Error('Non c’è nessun testo su cui lavorare.')
  const max = DOC_AI_MAX_CHARS[kind]
  if (text.length > max)
    throw new Error(
      `Testo troppo lungo (${text.length.toLocaleString('it-IT')} caratteri, massimo ${max.toLocaleString('it-IT')}): ${kind === 'rewrite' ? 'seleziona una parte da riscrivere' : 'seleziona una parte da riassumere'}.`,
    )
  const session = createPrivacySession()
  const { system, prompt } = docAiPrompt({
    kind,
    text: session.redact(text),
    hint: request.hint ? session.redact(String(request.hint).slice(0, 500)) : undefined,
  })
  const { anthropic, model, userSystem } = await client()
  try {
    const response = await anthropic.messages
      .stream({
        model,
        max_tokens: MAX_TOKENS,
        system: mergeSystem(userSystem, system),
        messages: [{ role: 'user', content: prompt }],
      })
      .finalMessage()
    recordUsage('documents', model, response.usage)
    const answer = session.restore(textOf(response.content))
    if (!answer) throw new Error('Il modello non ha restituito alcuna risposta: riprova.')
    // Una riscrittura troncata sostituirebbe il testo con un pezzo: meglio fermarsi.
    if (response.stop_reason === 'max_tokens' && kind === 'rewrite')
      throw new Error('La riscrittura è stata troncata: seleziona una parte più corta e riprova.')
    return { text: answer, redactions: session.summary() }
  } catch (error) {
    throw explain(error)
  }
}
