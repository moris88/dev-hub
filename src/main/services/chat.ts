import type Anthropic from '@anthropic-ai/sdk'
import type { AiEngine } from '@shared/ai-engine'
import {
  applyClear,
  applyCompact,
  applyFork,
  applyRename,
  applyRetry,
  applyUndo,
  attachmentsText,
  buildDataContext,
  CHAT_SYSTEM,
  type ChatFile,
  type ChatMessage,
  type ChatPicks,
  type ChatSources,
  type ChatState,
  type ChatSummary,
  chatTitle,
  chatUsage,
  conversationMarkdown,
  conversationOf,
  emptyChat,
  estimateTokens,
  formatUsage,
  HELP_TEXT,
  normalizePicks,
  normalizeSources,
  parseSlashCommand,
  sourceBreakdown,
  summaryOf,
  transcript,
  withNotice,
} from '@shared/chat'
import { ATTACH_MAX_FILES, ATTACH_TOTAL_MAX_CHARS, normalizeAttachments } from '@shared/chat-attachments'
import { newDoc, newEmail, newId, newNote, newTask, nowIso } from '@shared/factories'
import { client, explain } from './ai'
import { callToolWith, textWith } from './ai-engine-call'
import { recordUsage } from './ai-usage'
import { getStorage } from './app-config'
import { readAttachment } from './chat-files'
import { runEmailAi } from './email'

const MAX_ANSWER_TOKENS = 4_096
const MAX_SUMMARY_TOKENS = 2_000
const MAX_QUESTION_CHARS = 20_000

let busy = false

const message = (role: ChatMessage['role'], content: string, kind?: ChatMessage['kind']): ChatMessage => ({
  id: newId(),
  role,
  content,
  createdAt: nowIso(),
  ...(kind ? { kind } : {}),
})

/** Dati letti da disco a ogni domanda: l'AI vede sempre lo stato attuale dell'app. */
async function dataContext(sources?: ChatSources, picks?: ChatPicks): Promise<string> {
  const storage = getStorage()
  const [data, sqlQueries, sqlConnections, sqlCsv, diagrams, timers, alarms, gitRepos, apiCollections] =
    await Promise.all([
      storage.loadAll(),
      storage.listSqlQueries(),
      storage.listSqlConnections(),
      storage.listSqlCsv(),
      storage.listDiagrams(),
      storage.listTimers(),
      storage.listAlarms(),
      storage.listGitRepos(),
      storage.listApiCollections(),
    ])
  return buildDataContext(
    {
      projects: data.projects,
      sprints: data.sprints,
      tasks: data.tasks,
      notes: data.notes,
      documents: data.documents,
      emails: data.emails,
      estimates: data.estimates,
      snippets: data.snippets,
      requests: data.requests,
      sqlQueries,
      sqlConnections,
      sqlCsv,
      diagrams,
      prompts: data.prompts,
      contacts: data.contacts,
      alarms,
      timers,
      gitRepos,
      apiCollections,
    },
    new Date(),
    undefined,
    normalizeSources(sources),
    normalizePicks(picks),
  )
}

async function toState(file: ChatFile, context?: string): Promise<ChatState> {
  const text = context ?? (await dataContext(file.sources, file.picks))
  const attachments = normalizeAttachments(file.attachments)
  return {
    ...file,
    attachments,
    usage: chatUsage(
      file,
      estimateTokens(CHAT_SYSTEM) + estimateTokens(text) + estimateTokens(attachmentsText(file)),
    ),
  }
}

async function requireChat(id: string): Promise<ChatFile> {
  const file = await getStorage().readChat(id)
  if (!file) throw new Error('Conversazione non trovata: forse è stata eliminata.')
  return file
}

export async function listChats(): Promise<ChatSummary[]> {
  return (await getStorage().listChats()).map(summaryOf)
}

export async function loadChatState(id: string): Promise<ChatState> {
  return toState(await requireChat(id))
}

/** Nuova conversazione. Se la più recente è ancora vuota la si riusa, così non se ne accumulano. */
export async function createChat(): Promise<ChatState> {
  const storage = getStorage()
  const [latest] = await storage.listChats()
  if (latest && latest.messages.length === 0 && !latest.summary) return toState(latest)
  const at = nowIso()
  // La nuova conversazione parte con le stesse fonti dell'ultima.
  const chat: ChatFile = {
    ...emptyChat(newId()),
    ...(latest?.sources ? { sources: latest.sources } : {}),
    ...(latest?.picks ? { picks: latest.picks } : {}),
    createdAt: at,
    updatedAt: at,
  }
  await storage.writeChat(chat)
  return toState(chat)
}

/** Sceglie quali dati dell'app entrano nel contesto di una conversazione. */
export async function setChatSources(id: string, sources: unknown, picks?: unknown): Promise<ChatState> {
  const file = await requireChat(id)
  const chosen = normalizePicks(picks)
  const next: ChatFile = {
    ...file,
    sources: normalizeSources(sources),
    ...(Object.keys(chosen).length ? { picks: chosen } : { picks: undefined }),
  }
  await getStorage().writeChat(next)
  return toState(next)
}

/** Aggiunge PDF o Markdown alla conversazione: il testo estratto entra nel contesto. */
export async function attachFiles(id: string, paths: string[]): Promise<ChatState> {
  if (busy) throw new Error('Sto ancora rispondendo: attendi la fine della risposta.')
  const file = await requireChat(id)
  const current = normalizeAttachments(file.attachments)
  const added = []
  for (const path of paths) {
    if (current.length + added.length >= ATTACH_MAX_FILES)
      throw new Error(`Puoi allegare al massimo ${ATTACH_MAX_FILES} file per conversazione.`)
    added.push(await readAttachment(path))
  }
  const all = [...current, ...added]
  if (all.reduce((n, a) => n + a.text.length, 0) > ATTACH_TOTAL_MAX_CHARS)
    throw new Error('Gli allegati superano la dimensione massima del contesto: togline qualcuno.')
  const next: ChatFile = { ...file, attachments: all }
  await getStorage().writeChat(next)
  return toState(next)
}

export async function detachFile(id: string, attachmentId: string): Promise<ChatState> {
  if (busy) throw new Error('Sto ancora rispondendo: attendi la fine della risposta.')
  const file = await requireChat(id)
  const next: ChatFile = {
    ...file,
    attachments: normalizeAttachments(file.attachments).filter((a) => a.id !== attachmentId),
  }
  await getStorage().writeChat(next)
  return toState(next)
}

export async function removeChat(id: string): Promise<void> {
  if (busy) throw new Error('Sto ancora rispondendo: attendi la fine della risposta.')
  await getStorage().removeChat(id)
}

const textOf = (blocks: Anthropic.ContentBlock[]): string =>
  blocks
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('\n')
    .trim()

async function compact(file: ChatFile, instructions: string, engine: AiEngine): Promise<ChatFile> {
  if (!file.summary && conversationOf(file).length === 0) {
    return {
      ...file,
      messages: [...file.messages, message('assistant', "Non c'è nulla da compattare.", 'notice')],
    }
  }
  try {
    const { text: summary } = await textWith(
      engine,
      'chat',
      "Riassumi la conversazione seguente tra un utente e il suo assistente di Dev Hub, in italiano. Conserva decisioni, fatti sui progetti/task/note citati, preferenze dell'utente e domande ancora aperte; elimina i convenevoli. Scrivi un elenco puntato compatto, senza introduzioni.",
      `${transcript(file)}${instructions ? `\n\nIstruzioni dell'utente per il riassunto: ${instructions}` : ''}`,
      MAX_SUMMARY_TOKENS,
    )
    if (!summary) throw new Error('Il riassunto è vuoto: riprova.')
    const compacted = applyCompact(file, summary, nowIso())
    return {
      ...compacted,
      messages: [
        message(
          'assistant',
          'Conversazione compattata: da ora uso il riassunto al posto dei messaggi precedenti.',
          'notice',
        ),
      ],
    }
  } catch (error) {
    throw explain(error)
  }
}

/** Gestisce una riga digitata dall'utente: comando slash oppure domanda all'AI. `notify` avvisa la UI che i dati sono cambiati (/task, /note, /export). */
export async function sendChat(
  id: string,
  rawText: string,
  notify?: () => void,
  engine: AiEngine = 'api',
): Promise<ChatState> {
  const text = rawText.trim()
  if (!text) return loadChatState(id)
  if (text.length > MAX_QUESTION_CHARS) throw new Error('Messaggio troppo lungo: accorcialo.')
  if (busy) throw new Error('Sto ancora rispondendo: attendi la fine della risposta.')
  busy = true
  try {
    const storage = getStorage()
    let file = await requireChat(id)
    let question = text
    const command = parseSlashCommand(text)
    const say = async (content: string): Promise<ChatState> => {
      const next = withNotice(file, content, newId(), nowIso())
      await storage.writeChat(next)
      return toState(next)
    }

    if (command?.name === 'retry') {
      const retry = applyRetry(file)
      if (!retry) return say("Non c'è nessuna domanda da rifare.")
      file = retry.file
      question = retry.question
    } else if (command) {
      if (command.name === 'fork') {
        const copy = applyFork(file, newId(), nowIso())
        await storage.writeChat(copy)
        return toState(copy)
      }
      if (command.name === 'clear') {
        const next = applyClear(file, nowIso())
        await storage.writeChat(next)
        return toState(next)
      }
      if (command.name === 'compact') {
        const next = await compact(file, command.args, engine)
        await storage.writeChat(next)
        return toState(next)
      }
      if (command.name === 'rename') {
        if (!command.args) return say('Scrivi il nuovo titolo: `/rename Piano sprint 12`.')
        const next = applyRename(file, command.args, nowIso())
        await storage.writeChat(next)
        return toState(next)
      }
      if (command.name === 'undo') {
        const next = applyUndo(file, nowIso())
        if (!next) return say("Non c'è niente da annullare.")
        await storage.writeChat(next)
        return toState(next)
      }
      if (command.name === 'usage') {
        const data = await storage.loadAll()
        const chatData = { ...data, emails: data.emails }
        const sources = normalizeSources(file.sources)
        const context = await dataContext(file.sources, file.picks)
        const usage = chatUsage(file, estimateTokens(CHAT_SYSTEM) + estimateTokens(context))
        return say(
          formatUsage(usage, sourceBreakdown(chatData, new Date(), sources, normalizePicks(file.picks))),
        )
      }
      if (command.name === 'export') {
        if (conversationOf(file).length === 0 && !file.summary) return say("Non c'è niente da esportare.")
        const title = `Conversazione AI: ${file.title || nowIso().slice(0, 10)}`
        await storage.saveDocument(
          newDoc({ title, content: conversationMarkdown(file, title), tags: ['assistente-ai'] }),
        )
        notify?.()
        return say(`Conversazione salvata in Documenti come «${title}».`)
      }
      if (command.name === 'task') {
        if (!command.args) return say('Scrivi il titolo: `/task Rispondere al cliente`.')
        const title = command.args.replace(/\s+/g, ' ').slice(0, 300)
        const tasks = await storage.readCollection('tasks')
        await storage.writeCollection('tasks', [...tasks, newTask({ title })])
        notify?.()
        return say(`Task creato: «${title}» (da fare, priorità media).`)
      }
      if (command.name === 'note') {
        if (!command.args) return say('Scrivi il testo: `/note Chiamare Mario`.')
        await storage.saveNote(newNote({ content: command.args.slice(0, 20_000) }))
        notify?.()
        return say(`Nota creata: «${chatTitle(command.args)}».`)
      }
      if (command.name === 'email') {
        if (!command.args)
          return say('Scrivi la bozza: `/email Ciao Mario, ti mando il report entro venerdì`.')
        const draft = command.args
        const refined = await runEmailAi({
          kind: 'generate',
          input: {
            mode: 'refine',
            persona: 'dev',
            tone: 'friendly',
            detail: 'balanced',
            language: 'it',
            structure: 'paragraphs',
            keywords: '',
            context: '',
            draft,
            instructions: '',
            extraPrompt: '',
          },
        })
        // L'oggetto è un di più: se la seconda chiamata fallisce la bozza rifinita si tiene lo stesso.
        const subject = await runEmailAi({
          kind: 'subject',
          input: { context: '', draft, result: refined.text, language: 'it' },
        })
          .then((r) => r.text)
          .catch(() => '')
        const saved = await storage.saveEmail(
          newEmail({
            draft,
            result: refined.text,
            resultSource: 'refine',
            subject,
            title: subject || chatTitle(draft),
          }),
        )
        notify?.()
        const redacted = Object.keys(refined.redactions).length
          ? '\n\n_Dati sensibili oscurati prima dell’invio ad Anthropic e rimessi nel testo._'
          : ''
        return say(
          `${subject ? `**Oggetto:** ${subject}\n\n` : ''}${refined.text}\n\n_Salvata nella sezione Email come «${saved.title}»: lì puoi cambiare tono, lingua e struttura._${redacted}`,
        )
      }
      if (command.name === 'help') return say(HELP_TEXT)
      return say(`Comando sconosciuto. ${HELP_TEXT}`)
    }

    const { userSystem } = engine === 'api' ? await client() : { userSystem: '' }
    const context = await dataContext(file.sources, file.picks)
    const userMessage = message('user', question)
    const history = [...conversationOf(file), userMessage]
    const system: Anthropic.TextBlockParam[] = [
      ...(userSystem ? [{ type: 'text' as const, text: userSystem }] : []),
      { type: 'text', text: CHAT_SYSTEM },
      // I dati restano uguali tra una domanda e l'altra: la cache evita di pagarli di nuovo a ogni messaggio.
      { type: 'text', text: `DATI ATTUALI DELL'APP\n\n${context}`, cache_control: { type: 'ephemeral' } },
      ...(file.summary
        ? [{ type: 'text' as const, text: `RIASSUNTO DELLA CONVERSAZIONE PRECEDENTE\n\n${file.summary}` }]
        : []),
      ...(file.attachments?.length
        ? [
            {
              type: 'text' as const,
              text: attachmentsText({ ...file, attachments: normalizeAttachments(file.attachments) }),
              cache_control: { type: 'ephemeral' as const },
            },
          ]
        : []),
    ]
    let answer: string
    if (engine === 'claude-code') {
      // Claude Code non ha cache né cronologia strutturata: sistema e conversazione diventano testo.
      const { input } = await callToolWith(
        'claude-code',
        system.map((b) => b.text).join('\n\n'),
        `${history.map((m) => `${m.role === 'user' ? 'UTENTE' : 'ASSISTENTE'}: ${m.content}`).join('\n\n')}\n\nRispondi all'ultimo messaggio dell'utente.`,
        CHAT_ANSWER_TOOL,
        MAX_ANSWER_TOKENS,
      )
      const text = (input as { answer?: unknown } | null)?.answer
      answer = typeof text === 'string' && text.trim() ? text.trim() : '(nessuna risposta)'
    } else
      try {
        const { anthropic, model } = await client()
        const response = await anthropic.messages
          .stream({
            model,
            max_tokens: MAX_ANSWER_TOKENS,
            system,
            messages: history.map((m) => ({ role: m.role, content: m.content })),
          })
          .finalMessage()
        recordUsage('chat', model, response.usage)
        answer = textOf(response.content) || '(nessuna risposta)'
        if (response.stop_reason === 'max_tokens') answer += '\n\n_(risposta troncata: chiedi di continuare)_'
      } catch (error) {
        throw explain(error)
      }
    const next: ChatFile = {
      ...file,
      title: file.title || chatTitle(question),
      messages: [...file.messages, userMessage, message('assistant', answer)],
      updatedAt: nowIso(),
    }
    await storage.writeChat(next)
    return toState(next, context)
  } finally {
    busy = false
  }
}

/** Risposta dell'assistente quando si usa Claude Code (testo Markdown libero). */
const CHAT_ANSWER_TOOL = {
  name: 'submit_chat_answer',
  description:
    "Rispondi in italiano all'ultimo messaggio dell'utente usando i dati forniti. Il testo può usare Markdown.",
  input_schema: {
    type: 'object' as const,
    properties: { answer: { type: 'string', description: 'La risposta in Markdown.' } },
    required: ['answer'],
  },
}
