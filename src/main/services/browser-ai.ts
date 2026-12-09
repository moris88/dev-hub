import type Anthropic from '@anthropic-ai/sdk'
import {
  type BrowserAiResult,
  type BrowserPagePreview,
  browserAiPrompt,
  cleanPageText,
  parseBrowserAiRequest,
} from '@shared/browser-ai'
import { createPrivacySession } from '@shared/email/redact'
import { mergeSystem } from '@shared/system-prompt'
import type { BrowserWindow } from 'electron'
import { client, explain } from './ai'
import { recordUsage } from './ai-usage'
import { tabPageText } from './browser'

const MAX_TOKENS = 4_096

const textOf = (blocks: Anthropic.ContentBlock[]): string =>
  blocks
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('\n')
    .trim()

async function readPage(win: BrowserWindow | undefined, tabId: string) {
  const page = await tabPageText(win, tabId)
  const { text, truncated } = cleanPageText(page.text)
  if (!text) throw new Error('La pagina non contiene testo da leggere.')
  return { ...page, text, truncated }
}

/** Cosa partirebbe per la scheda: titolo, lunghezza, troncamento e dati da oscurare. Non chiama l'AI. */
export async function previewBrowserAi(
  win: BrowserWindow | undefined,
  tabId: string,
): Promise<BrowserPagePreview> {
  const page = await readPage(win, String(tabId ?? ''))
  const session = createPrivacySession()
  session.redact(page.text)
  return {
    title: page.title,
    url: page.url,
    chars: page.text.length,
    truncated: page.truncated,
    redactions: session.summary(),
  }
}

/**
 * Domanda o riassunto sulla pagina della scheda. Il testo lo legge il main (mai dal renderer),
 * i dati personali sono oscurati prima dell'invio e ripristinati nella risposta.
 */
export async function runBrowserAi(win: BrowserWindow | undefined, input: unknown): Promise<BrowserAiResult> {
  const request = parseBrowserAiRequest(input)
  const page = await readPage(win, request.tabId)
  const session = createPrivacySession()
  const { system, messages } = browserAiPrompt({
    kind: request.kind,
    title: session.redact(page.title),
    url: page.url,
    page: session.redact(page.text),
    truncated: page.truncated,
    question: session.redact(request.question),
    history: request.history.map((t) => ({ ...t, text: session.redact(t.text) })),
  })
  const { anthropic, model, userSystem } = await client()
  try {
    const response = await anthropic.messages
      .stream({
        model,
        max_tokens: MAX_TOKENS,
        system: mergeSystem(userSystem, system),
        messages: messages.map((m) => ({ role: m.role, content: m.text })),
      })
      .finalMessage()
    recordUsage('browser', model, response.usage)
    const text = session.restore(textOf(response.content))
    if (!text) throw new Error('Il modello non ha restituito alcuna risposta: riprova.')
    return {
      text,
      title: page.title,
      url: page.url,
      truncated: page.truncated,
      redactions: session.summary(),
    }
  } catch (error) {
    throw explain(error)
  }
}
