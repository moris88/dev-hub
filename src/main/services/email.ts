import { parseAiEngine } from '@shared/ai-engine'
import {
  type GenerateInput,
  generatePrompt,
  type PromptParts,
  reviewPrompt,
  revisePrompt,
  subjectPrompt,
  titlePrompt,
} from '@shared/email/prompts'
import { createPrivacySession, type PrivacySession } from '@shared/email/redact'
import type { EmailAiRequest, EmailAiResult } from '@shared/ipc'
import { textWith } from './ai-engine-call'

const MAX_TOKENS = 4_096
const MAX_FIELD_CHARS = 60_000

/** Campi di testo libero che l'utente scrive o incolla: sono quelli che possono contenere dati personali. */
const FREE_TEXT = ['context', 'draft', 'instructions', 'keywords', 'result', 'subject'] as const

function redactInput<T extends object>(input: T, session: PrivacySession): T {
  const out = { ...input } as Record<string, unknown>
  for (const key of FREE_TEXT) {
    const value = out[key]
    if (typeof value === 'string') {
      if (value.length > MAX_FIELD_CHARS) throw new Error('Testo troppo lungo: accorcialo.')
      out[key] = session.redact(value)
    }
  }
  return out as T
}

function promptFor(request: EmailAiRequest, session: PrivacySession): PromptParts {
  switch (request.kind) {
    case 'generate': {
      const input = redactInput(request.input, session) as GenerateInput
      if (input.mode === 'refine' && !input.draft.trim())
        throw new Error('Scrivi prima la bozza da rifinire.')
      if (input.mode === 'write' && !input.instructions.trim())
        throw new Error('Scrivi prima le indicazioni per l’email.')
      return generatePrompt(input)
    }
    case 'revise': {
      const input = redactInput(request.input, session)
      if (!input.result.trim() || !input.instructions.trim()) throw new Error('Mancano email o istruzioni.')
      return revisePrompt(input)
    }
    case 'subject':
      return subjectPrompt(redactInput(request.input, session))
    case 'title':
      return titlePrompt(redactInput(request.input, session))
    case 'review': {
      const input = redactInput(request.input, session)
      if (!input.draft.trim()) throw new Error('Non c’è nessun testo da rivedere.')
      return reviewPrompt(input)
    }
    default:
      throw new Error('Operazione email sconosciuta.')
  }
}

/** Toglie virgolette e prefissi che il modello a volte aggiunge a oggetto e titolo. */
const cleanLine = (text: string): string =>
  text
    .split('\n')[0]
    ?.replace(/^(oggetto|subject|titolo|title)\s*:\s*/i, '')
    .replace(/^["«“'`]+|["»”'`]+$/g, '')
    .trim() ?? ''

/**
 * Operazione AI sulle email con l'API Anthropic dell'app. I dati personali (email, telefoni, IBAN,
 * chiavi…) vengono sostituiti da segnaposto prima dell'invio e ripristinati nella risposta; il
 * riepilogo di cosa è stato oscurato torna all'interfaccia.
 */
export async function runEmailAi(request: EmailAiRequest): Promise<EmailAiResult> {
  const session = createPrivacySession()
  const { system, prompt } = promptFor(request, session)
  const engine = parseAiEngine(request.engine)
  const out = await textWith(engine, 'email', system, prompt, MAX_TOKENS)
  let text = session.restore(out.text)
  if (request.kind === 'subject' || request.kind === 'title') text = cleanLine(text)
  if (!text) throw new Error('Il modello non ha restituito alcuna risposta: riprova.')
  if (out.truncated && request.kind === 'generate') text += '\n\n_(risposta troncata: chiedi di continuare)_'
  return { text, redactions: session.summary() }
}
