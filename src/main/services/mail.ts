import { randomUUID } from 'node:crypto'
import type { RedactionSummary } from '@shared/email/redact'
import { createPrivacySession } from '@shared/email/redact'
import { newDoc, newNote, newTask } from '@shared/factories'
import {
  buildReplyPrompt,
  conversationForSummary,
  conversationOf,
  emailForReply,
  isReportKind,
  MAIL_FETCH_LIMIT,
  MAIL_REPLY_CONTEXT_MAX,
  MAIL_REPLY_INSTRUCTIONS_MAX,
  MAIL_REPLY_README_MAX,
  MAIL_REPLY_SYSTEM,
  MAIL_REPLY_TOOL,
  MAIL_SUMMARY_SYSTEM,
  MAIL_SUMMARY_TOOL,
  MAIL_TEXT_MAX,
  type MailAccountInput,
  type MailReplyContext,
  type MailReplyDraft,
  type MailReplyInput,
  type MailSendInput,
  type MailTestResult,
  mailIdKey,
  messageSubject,
  missingOnServer,
  normalizeMailAccount,
  normalizeMailMessage,
  parseMailReply,
  parseMailSummary,
  type ReportKind,
  reportBody,
  reportTitle,
  validateMailAccountInput,
} from '@shared/mail'
import type { MailAccount, MailDirection, MailMessage, MailRemote } from '@shared/types'
import { ImapFlow, type ImapFlow as ImapFlowClient } from 'imapflow'
import { type ParsedMail, simpleParser } from 'mailparser'
import nodemailer from 'nodemailer'
import { callToolWith } from './ai-engine-call'
import { getStorage } from './app-config'
import { addAttachment, copyAttachments, readAttachment } from './attachments'
import { readReadme } from './git-readme'
import { htmlToMarkdown } from './mail-markdown'
import { mailPasswordSaved, readMailPassword, removeMailPassword, saveMailPassword } from './mail-secrets'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const SEND_SUBJECT_MAX = 998

/** Messaggio leggibile senza dettagli tecnici o parti della password. */
function describe(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error)
  return text.replace(/\s+/g, ' ').slice(0, 300) || 'Errore sconosciuto.'
}

function imapClient(input: {
  host: string
  port: number
  security: MailAccountInput['imapSecurity']
  user: string
  password: string
}): ImapFlowClient {
  const client = new ImapFlow({
    host: input.host,
    port: input.port,
    secure: input.security === 'ssl',
    auth: { user: input.user, pass: input.password },
    logger: false,
    // Il certificato va verificato: un server che non lo presenta valido non è un server di posta sicuro.
    tls: { rejectUnauthorized: true },
  })
  // Gli errori di connessione arrivano già come promesse rifiutate (connect, fetch): questo ascoltatore
  // evita che un errore emesso senza richieste in corso faccia cadere il processo principale.
  client.on('error', () => undefined)
  return client
}

function smtpTransport(input: {
  host: string
  port: number
  security: MailAccountInput['smtpSecurity']
  user: string
  password: string
}) {
  return nodemailer.createTransport({
    host: input.host,
    port: input.port,
    secure: input.security === 'ssl',
    requireTLS: input.security === 'starttls',
    auth: { user: input.user, pass: input.password },
    tls: { rejectUnauthorized: true },
  })
}

/** Prova le due connessioni con i dati del form, senza salvare nulla. La password resta nel form. */
export async function mailTest(input: MailAccountInput & { password: string }): Promise<MailTestResult> {
  const problem = validateMailAccountInput(input)
  if (problem) throw new Error(problem)
  const password = input.password
  const result: MailTestResult = {
    imap: { ok: false, message: '' },
    smtp: { ok: false, message: '' },
  }
  const imap = imapClient({
    host: input.imapHost.trim(),
    port: input.imapPort,
    security: input.imapSecurity,
    user: input.user.trim(),
    password,
  })
  try {
    await imap.connect()
    await imap.logout()
    result.imap = { ok: true, message: 'Posta in arrivo raggiungibile.' }
  } catch (error) {
    result.imap = { ok: false, message: describe(error) }
  }
  try {
    await smtpTransport({
      host: input.smtpHost.trim(),
      port: input.smtpPort,
      security: input.smtpSecurity,
      user: input.user.trim(),
      password,
    }).verify()
    result.smtp = { ok: true, message: 'Posta in uscita raggiungibile.' }
  } catch (error) {
    result.smtp = { ok: false, message: describe(error) }
  }
  return result
}

/** Crea o aggiorna una casella. La password, se fornita, si cifra; se manca si tiene quella salvata. */
export async function mailAccountSave(
  input: MailAccountInput & { password: string | null },
  notify: () => void,
): Promise<MailAccount> {
  const problem = validateMailAccountInput(input)
  if (problem) throw new Error(problem)
  const storage = getStorage()
  const now = new Date().toISOString()
  const existing = input.id ? (await storage.listMailAccounts()).find((a) => a.id === input.id) : undefined
  const id = existing?.id ?? randomUUID()
  const account = normalizeMailAccount({
    ...existing,
    id,
    name: input.name.trim(),
    imapHost: input.imapHost.trim(),
    imapPort: input.imapPort,
    imapSecurity: input.imapSecurity,
    smtpHost: input.smtpHost.trim(),
    smtpPort: input.smtpPort,
    smtpSecurity: input.smtpSecurity,
    user: input.user.trim(),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  })
  if (input.password) await saveMailPassword(id, input.password)
  else if (!(await mailPasswordSaved(id))) throw new Error('Inserisci la password della casella.')
  const saved = await storage.saveMailAccount(account)
  notify()
  return saved
}

export async function mailAccountRemove(id: string, notify: () => void): Promise<void> {
  await getStorage().removeMailAccount(id)
  await removeMailPassword(id)
  notify()
}

async function credentialsFor(accountId: string): Promise<{ account: MailAccount; password: string }> {
  const account = (await getStorage().listMailAccounts()).find((a) => a.id === accountId)
  if (!account) throw new Error('Casella non trovata.')
  const password = await readMailPassword(accountId)
  if (!password) throw new Error('Password non disponibile: modifica la casella e inseriscila di nuovo.')
  return { account, password }
}

/** Radice della conversazione: il primo Message-ID di References, altrimenti In-Reply-To, altrimenti l'email stessa. */
function threadRootOf(parsed: ParsedMail, own: string): string {
  const refs = Array.isArray(parsed.references)
    ? parsed.references
    : parsed.references
      ? [parsed.references]
      : []
  const first = refs.find((r) => typeof r === 'string' && r.trim() !== '')
  if (first) return first.trim()
  if (typeof parsed.inReplyTo === 'string' && parsed.inReplyTo.trim()) return parsed.inReplyTo.trim()
  return own
}

/** Dal messaggio analizzato alla forma salvata su disco. */
function toMessage(
  parsed: ParsedMail,
  origin: {
    source: 'imap' | 'import'
    direction: MailDirection
    accountId: string | null
    fallbackId: string
    remote: MailRemote | null
  },
) {
  const now = new Date().toISOString()
  const date = parsed.date && !Number.isNaN(parsed.date.getTime()) ? parsed.date.toISOString() : null
  const text = (parsed.text ?? '').slice(0, MAIL_TEXT_MAX)
  const messageId = parsed.messageId ?? origin.fallbackId
  return normalizeMailMessage({
    id: randomUUID(),
    accountId: origin.accountId,
    source: origin.source,
    direction: origin.direction,
    threadRoot: threadRootOf(parsed, messageId),
    messageId,
    from: parsed.from?.text ?? '',
    to: parsed.to
      ? Array.isArray(parsed.to)
        ? parsed.to.map((t) => t.text).join(', ')
        : parsed.to.text
      : '',
    cc: parsed.cc
      ? Array.isArray(parsed.cc)
        ? parsed.cc.map((t) => t.text).join(', ')
        : parsed.cc.text
      : '',
    subject: parsed.subject ?? '',
    date,
    text,
    markdown: '',
    attachments: (parsed.attachments ?? []).map((a, index) => ({
      name: a.filename ?? 'allegato',
      size: a.size ?? 0,
      index,
      savedId: null,
    })),
    remote: origin.remote,
    links: [],
    receivedAt: now,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  })
}

/**
 * Salva le immagini incorporate (cid:) tra gli allegati dell'app, collegate all'email, e converte
 * l'HTML in Markdown che le richiama. Un'immagine che non si salva resta come testo alternativo.
 */
async function withMarkdown(message: MailMessage, parsed: ParsedMail): Promise<MailMessage> {
  if (typeof parsed.html !== 'string' || !parsed.html.trim()) return message
  // Con «Scarica le immagini» spento le immagini nuove non si salvano: restano segnaposto scaricabili dagli allegati.
  const loadImages = (await getStorage().readSettings()).mailImages
  const images = new Map<string, string>()
  const saved = new Map<number, string>()
  for (const [index, part] of (parsed.attachments ?? []).entries()) {
    const cid = part.cid ?? part.contentId?.replace(/^<|>$/g, '')
    if (!cid || !part.contentType.startsWith('image/') || !parsed.html.includes(`cid:${cid}`)) continue
    const att = message.attachments.find((a) => a.index === index)
    if (!loadImages && !att?.savedId) continue
    const file = att?.savedId
      ? { id: att.savedId }
      : await addAttachment(
          message.id,
          part.filename ?? `immagine-${index + 1}`,
          new Uint8Array(part.content),
        ).catch(() => null)
    if (!file) continue
    saved.set(index, file.id)
    images.set(cid, `devhub-att:${message.id}/${file.id}`)
  }
  return {
    ...message,
    markdown: htmlToMarkdown(parsed.html, images, loadImages),
    attachments: message.attachments.map((a) => {
      const id = saved.get(a.index)
      return id ? { ...a, savedId: id } : a
    }),
  }
}

/** Nomi comuni della cartella delle email inviate, se il server non dichiara la sua. */
const SENT_FOLDER_NAMES = [
  'Sent',
  'Sent Items',
  'Sent Messages',
  'Inviate',
  'Posta inviata',
  'Elementi inviati',
  '[Gmail]/Sent Mail',
]

/** Cartella delle email inviate: quella marcata \\Sent, altrimenti una dai nomi comuni. */
async function sentFolderPath(client: ImapFlowClient): Promise<string | null> {
  const boxes = await client.list()
  const marked = boxes.find((b) => b.specialUse === '\\Sent')
  if (marked) return marked.path
  return (
    boxes.find((b) => SENT_FOLDER_NAMES.includes(b.name) || SENT_FOLDER_NAMES.includes(b.path))?.path ?? null
  )
}

/** Scarica le ultime email ricevute e inviate della casella, in sola lettura. Le già presenti non si duplicano. */
/**
 * Allinea le eliminazioni: legge solo gli header (Message-ID) di tutta la cartella, in sola
 * lettura, e manda nel cestino dell'app le email scaricate che sul server non ci sono più.
 * Non cancella nulla definitivamente: dal Cestino si possono ripristinare.
 */
async function trashMissing(
  client: ImapFlowClient,
  storage: ReturnType<typeof getStorage>,
  accountId: string,
  folder: { path: string; direction: MailDirection },
  total: number,
): Promise<number> {
  const serverIds = new Set<string>()
  if (total > 0)
    for await (const msg of client.fetch('1:*', { envelope: true, uid: true }))
      serverIds.add(mailIdKey(msg.envelope?.messageId ?? `uid-${folder.direction}-${msg.uid}@${accountId}`))
  const gone = missingOnServer(await storage.listMailMessages(), accountId, folder.path, serverIds)
  const now = new Date().toISOString()
  for (const m of gone) await storage.saveMailMessage({ ...m, deletedAt: now, updatedAt: now })
  return gone.length
}

export async function mailFetch(
  accountId: string,
  notify: () => void,
): Promise<{ added: number; checked: number; removed: number }> {
  const { account, password } = await credentialsFor(accountId)
  const storage = getStorage()
  const known = new Map(
    (await storage.listMailMessages())
      .filter((m) => m.accountId === accountId)
      .map((m) => [m.messageId, m] as const),
  )
  const client = imapClient({
    host: account.imapHost,
    port: account.imapPort,
    security: account.imapSecurity,
    user: account.user,
    password,
  })
  let added = 0
  let checked = 0
  let removed = 0
  try {
    await client.connect()
    const folders: { path: string; direction: MailDirection }[] = [{ path: 'INBOX', direction: 'in' }]
    const sent = await sentFolderPath(client).catch(() => null)
    if (sent) folders.push({ path: sent, direction: 'out' })
    for (const folder of folders) {
      const lock = await client.getMailboxLock(folder.path, { readOnly: true })
      try {
        const total = client.mailbox && typeof client.mailbox === 'object' ? client.mailbox.exists : 0
        if (total > 0) {
          const start = Math.max(1, total - MAIL_FETCH_LIMIT + 1)
          for await (const msg of client.fetch(`${start}:${total}`, {
            source: true,
            uid: true,
          })) {
            checked++
            if (!msg.source) continue
            const parsed = await simpleParser(msg.source, {
              keepCidLinks: true,
            })
            const fallbackId = `uid-${folder.direction}-${msg.uid}@${account.id}`
            const message = toMessage(parsed, {
              source: 'imap',
              direction: folder.direction,
              accountId,
              fallbackId,
              remote: { folder: folder.path, uid: msg.uid },
            })
            const prev = known.get(message.messageId)
            if (prev) {
              // Email scaricate prima dei thread: si completa solo la radice della conversazione.
              // ...e le email scaricate prima del Markdown ricevono corpo formattato e immagini incorporate.
              const needsMarkdown = !prev.markdown && typeof parsed.html === 'string' && parsed.html.trim()
              if (prev.threadRoot === null || needsMarkdown) {
                const next = needsMarkdown ? await withMarkdown(prev, parsed) : prev
                await storage.saveMailMessage({
                  ...next,
                  threadRoot: prev.threadRoot ?? message.threadRoot,
                  updatedAt: new Date().toISOString(),
                })
              }
              continue
            }
            const full = await withMarkdown(message, parsed)
            known.set(full.messageId, full)
            // Alla prima sincronizzazione di una casella la posta già presente è vecchia: non conta come nuova.
            await storage.saveMailMessage({
              ...full,
              unseen: account.lastFetchAt !== null && full.direction === 'in',
            })
            added++
          }
        }
        removed += await trashMissing(client, storage, account.id, folder, total)
      } finally {
        lock.release()
      }
    }
  } catch (error) {
    // Il server può chiudere la connessione a metà (timeout, limiti): si dice all'utente, senza bloccare l'app.
    throw new Error(`Sincronizzazione della posta non riuscita: ${describe(error)}. Riprova tra poco.`)
  } finally {
    await client.logout().catch(() => undefined)
  }
  await storage.saveMailAccount({
    ...account,
    lastFetchAt: new Date().toISOString(),
  })
  notify()
  return { added, checked, removed }
}

/** Importa un'email da un file .eml (o testo grezzo). Un'email già importata non si duplica. */

export async function mailReport(
  messageId: string,
  kind: ReportKind,
  notify: () => void,
  edited?: { title: string; content: string },
): Promise<{ kind: ReportKind; id: string; missing: string[] }> {
  if (!isReportKind(kind)) throw new Error('Tipo di segnalazione non valido.')
  const storage = getStorage()
  const message = (await storage.listMailMessages()).find((m) => m.id === messageId && !m.deletedAt)
  if (!message) throw new Error('Email non trovata.')
  const override =
    edited && typeof edited.title === 'string' && typeof edited.content === 'string' ? edited : null
  const title = override?.title.trim() ? override.title.trim().slice(0, 300) : reportTitle(message)
  const content = override ? override.content : reportBody(message)
  // Gli allegati dell'email vanno con l'elemento: quelli che non si scaricano non bloccano la creazione.
  const { message: withFiles, missing } = await ensureSaved(
    message,
    message.attachments.map((x) => x.index),
    false,
  )
  const savedIds = withFiles.attachments.flatMap((x) => (x.savedId ? [x.savedId] : []))
  let id: string
  if (kind === 'task') {
    const task = newTask({ title, description: content })
    task.attachments = await copyAttachments(message.id, task.id, savedIds)
    const tasks = await storage.readCollection('tasks')
    await storage.writeCollection('tasks', [...tasks, task])
    id = task.id
  } else if (kind === 'note') {
    const note = newNote({ title, content })
    note.attachments = await copyAttachments(message.id, note.id, savedIds)
    id = (await storage.saveNote(note)).id
  } else {
    // I documenti non hanno allegati: i file restano nell'app collegati all'email e si elencano nel testo.
    const names = withFiles.attachments.filter((x) => x.savedId).map((x) => `- ${x.name}`)
    const list = names.length
      ? `\n\n## Allegati dell'email\n\n${names.join('\n')}\n\nI file sono in Impostazioni → Allegati.`
      : ''
    const doc = newDoc({ title, content: content + list, tags: ['email'] })
    id = (await storage.saveDocument(doc)).id
  }
  await storage.saveMailMessage({
    ...withFiles,
    links: [...withFiles.links, { kind, id }],
    updatedAt: new Date().toISOString(),
  })
  notify()
  return { kind, id, missing }
}

export async function mailSetTrashed(messageId: string, trashed: boolean, notify: () => void): Promise<void> {
  const storage = getStorage()
  const message = (await storage.listMailMessages()).find((m) => m.id === messageId)
  if (!message) throw new Error('Email non trovata.')
  await storage.saveMailMessage({
    ...message,
    deletedAt: trashed ? new Date().toISOString() : null,
    updatedAt: new Date().toISOString(),
  })
  notify()
}

/** Segna un'email arrivata come vista (quando la si apre). */
export async function mailMarkSeen(messageId: string, notify: () => void): Promise<void> {
  const storage = getStorage()
  const message = (await storage.listMailMessages()).find((m) => m.id === messageId)
  if (!message?.unseen) return
  await storage.saveMailMessage({ ...message, unseen: false })
  notify()
}

/** Invia un messaggio dalla casella scelta. Va chiamata solo dopo la conferma dell'utente. */
export async function mailSend(input: MailSendInput): Promise<{ messageId: string }> {
  const to = input.to.trim()
  const subject = input.subject.trim()
  if (!to.split(',').every((a) => EMAIL_PATTERN.test(a.trim())))
    throw new Error('Indirizzo del destinatario non valido.')
  if (!subject) throw new Error('Scrivi un oggetto.')
  if (subject.length > SEND_SUBJECT_MAX) throw new Error('Oggetto troppo lungo.')
  if (!input.text.trim()) throw new Error('Il messaggio è vuoto.')
  if (input.text.length > MAIL_TEXT_MAX) throw new Error('Messaggio troppo lungo.')
  const { account, password } = await credentialsFor(input.accountId)
  const transport = smtpTransport({
    host: account.smtpHost,
    port: account.smtpPort,
    security: account.smtpSecurity,
    user: account.user,
    password,
  })
  try {
    const info = await transport.sendMail({
      from: account.user,
      to,
      ...(input.cc.trim() ? { cc: input.cc.trim() } : {}),
      subject,
      text: input.text,
      ...(input.html ? { html: input.html } : {}),
      ...(input.replyToMessageId
        ? {
            inReplyTo: input.replyToMessageId,
            references: input.replyToMessageId,
          }
        : {}),
    })
    return { messageId: info.messageId }
  } catch (error) {
    throw new Error(`Invio non riuscito: ${describe(error)}`)
  }
}

/** Testo che partirebbe verso l'AI: email e, se scelto, README della repo. Con `redact` i dati personali sono oscurati. */
async function replyContext(input: MailReplyInput): Promise<{
  text: string
  session: ReturnType<typeof createPrivacySession> | null
  repoName: string | null
}> {
  const storage = getStorage()
  const message = (await storage.listMailMessages()).find((m) => m.id === input.messageId && !m.deletedAt)
  if (!message) throw new Error('Email non trovata.')
  let repo: { name: string; readme: string | null } | null = null
  if (input.repoId) {
    const found = (await storage.listGitRepos()).find((r) => r.id === input.repoId)
    if (!found) throw new Error('Repo non trovata.')
    if (found.aiBlocked)
      throw new Error('Questa repo è segnata come «Non inviare all’AI»: nulla di lei viene inviato.')
    const readme = await readReadme(found.id).catch(() => null)
    repo = {
      name: found.name,
      readme: readme?.content.slice(0, MAIL_REPLY_README_MAX) ?? null,
    }
  }
  const prompt = buildReplyPrompt({
    email: emailForReply(message).slice(0, MAIL_REPLY_CONTEXT_MAX + 1000),
    repo,
    instructions: input.instructions.slice(0, MAIL_REPLY_INSTRUCTIONS_MAX),
  })
  const session = input.redact ? createPrivacySession() : null
  return {
    text: session ? session.redact(prompt) : prompt,
    session,
    repoName: repo?.name ?? null,
  }
}

/** Importa più file .eml scelti dall'utente. Ogni file oltre il limite o non regolare viene saltato. */

export async function mailReplyContext(input: MailReplyInput): Promise<MailReplyContext> {
  const c = await replyContext(input)
  return {
    text: c.text,
    redacted: Boolean(c.session),
    redactions: (c.session?.summary() ?? {}) as RedactionSummary,
    repoName: c.repoName,
  }
}

/** Bozza di risposta dall'AI. Non invia nulla: la bozza torna al renderer per la revisione. */
export async function mailReplyDraft(input: MailReplyInput): Promise<MailReplyDraft> {
  const c = await replyContext(input)
  const { input: raw } = await callToolWith(MAIL_REPLY_SYSTEM, c.text, MAIL_REPLY_TOOL, 2048)
  const draft = parseMailReply(raw)
  // I segnaposto tornano ai valori reali solo sulla bozza che l'utente vede.
  return {
    subject: c.session ? c.session.restore(draft.subject) : draft.subject,
    text: c.session ? c.session.restore(draft.text) : draft.text,
    redactions: (c.session?.summary() ?? {}) as RedactionSummary,
  }
}

/**
 * Riassume con l'AI la conversazione dell'email (almeno due messaggi) e la salva come documento.
 * I dati personali partono sempre oscurati; i valori veri tornano solo nel documento locale.
 */
export async function mailSummarize(
  messageId: string,
  notify: () => void,
): Promise<{ id: string; count: number }> {
  const storage = getStorage()
  const all = await storage.listMailMessages()
  const selected = all.find((m) => m.id === messageId && !m.deletedAt)
  if (!selected) throw new Error('Email non trovata.')
  const thread = conversationOf(all, selected)
  if (thread.length < 2) throw new Error('Il riassunto serve per conversazioni con almeno due email.')
  const session = createPrivacySession()
  const prompt = session.redact(conversationForSummary(thread))
  const { input: raw } = await callToolWith(MAIL_SUMMARY_SYSTEM, prompt, MAIL_SUMMARY_TOOL, 4096)
  const parsed = parseMailSummary(raw)
  const title = session.restore(parsed.title) || `Riassunto: ${messageSubject(thread[0])}`
  const doc = newDoc({
    title: title.slice(0, 300),
    content: `${session.restore(parsed.summary)}\n\n---\n\nRiassunto con AI di ${thread.length} email («${messageSubject(thread[0])}»).`,
    tags: ['email', 'riassunto-ai'],
  })
  const id = (await storage.saveDocument(doc)).id
  await storage.saveMailMessage({
    ...selected,
    links: [...selected.links, { kind: 'doc', id }],
    updatedAt: new Date().toISOString(),
  })
  notify()
  return { id, count: thread.length }
}

/** Elimina per sempre un'email dal cestino dell'app. La casella del server non viene toccata. */
export async function mailPurge(messageId: string, notify: () => void): Promise<void> {
  const storage = getStorage()
  const message = (await storage.listMailMessages()).find((m) => m.id === messageId)
  if (!message) throw new Error('Email non trovata.')
  if (!message.deletedAt) throw new Error('Sposta prima l’email nel cestino.')
  await storage.removeMailMessage(messageId)
  notify()
}

/** Cartella e UID di un'email sul server, cercati dal Message-ID (per le email scaricate prima del riferimento). */
async function findRemote(client: ImapFlowClient, message: MailMessage): Promise<MailRemote | null> {
  if (!message.messageId.startsWith('<')) return null
  const folders = [message.direction === 'out' ? await sentFolderPath(client) : 'INBOX']
  for (const folder of folders) {
    if (!folder) continue
    const lock = await client.getMailboxLock(folder, { readOnly: true })
    try {
      const found = await client.search({ header: { 'message-id': message.messageId } }, { uid: true })
      const uid = found ? found[found.length - 1] : undefined
      if (uid !== undefined) return { folder, uid }
    } finally {
      lock.release()
    }
  }
  return null
}

/**
 * Porta tra gli allegati dell'app gli allegati scelti dell'email: quelli già presenti si riusano,
 * gli altri si scaricano dal server con una sola lettura. Salva l'email aggiornata. Con `strict`
 * lancia al primo problema, altrimenti elenca in `missing` i file non scaricati.
 */
async function ensureSaved(
  message: MailMessage,
  indexes: number[],
  strict: boolean,
): Promise<{ message: MailMessage; missing: string[] }> {
  const wanted = message.attachments.filter((a) => indexes.includes(a.index))
  const todo: typeof wanted = []
  for (const att of wanted) {
    // Già scaricato: se il file esiste ancora nell'app non si riscarica.
    const present = att.savedId
      ? await readAttachment(message.id, att.savedId).then(
          () => true,
          () => false,
        )
      : false
    if (!present) todo.push(att)
  }
  if (todo.length === 0) return { message, missing: [] }
  const saved = new Map<number, string>()
  const missing: string[] = []
  let remote: MailRemote | null = message.remote
  try {
    if (!message.accountId) throw new Error('Email senza casella: impossibile scaricare l’allegato.')
    const { account, password } = await credentialsFor(message.accountId)
    const client = imapClient({
      host: account.imapHost,
      port: account.imapPort,
      security: account.imapSecurity,
      user: account.user,
      password,
    })
    await client.connect()
    try {
      // Email scaricate prima di questa funzione: si ritrova sul server dal Message-ID.
      remote ??= await findRemote(client, message)
      if (!remote) throw new Error('Email non più presente nella casella: impossibile scaricare l’allegato.')
      const lock = await client.getMailboxLock(remote.folder, {
        readOnly: true,
      })
      try {
        const msg = await client.fetchOne(String(remote.uid), { source: true }, { uid: true })
        if (!msg) throw new Error('Email non trovata sul server.')
        if (!msg.source) throw new Error('Email non trovata sul server.')
        const parsed = await simpleParser(msg.source)
        for (const att of todo) {
          const part = parsed.attachments?.[att.index]
          if (!part) {
            if (strict) throw new Error('Allegato non trovato sul server.')
            missing.push(att.name)
            continue
          }
          const file = await addAttachment(
            message.id,
            part.filename ?? att.name,
            new Uint8Array(part.content),
          )
          saved.set(att.index, file.id)
        }
      } finally {
        lock.release()
      }
    } finally {
      await client.logout().catch(() => undefined)
    }
  } catch (error) {
    if (strict) throw error
    for (const att of todo) if (!saved.has(att.index) && !missing.includes(att.name)) missing.push(att.name)
  }
  if (saved.size === 0) return { message, missing }
  const next: MailMessage = {
    ...message,
    remote,
    attachments: message.attachments.map((a) => {
      const id = saved.get(a.index)
      return id ? { ...a, savedId: id } : a
    }),
    updatedAt: new Date().toISOString(),
  }
  await getStorage().saveMailMessage(next)
  return { message: next, missing }
}

/** Scarica un allegato dell'email dal server solo al clic e lo salva tra gli allegati dell'app, collegato all'email. */
export async function mailDownloadAttachment(
  messageId: string,
  index: number,
  notify: () => void,
): Promise<string> {
  const message = (await getStorage().listMailMessages()).find((m) => m.id === messageId && !m.deletedAt)
  if (!message) throw new Error('Email non trovata.')
  if (!message.attachments.some((a) => a.index === index)) throw new Error('Allegato non trovato.')
  const next = (await ensureSaved(message, [index], true)).message
  const savedId = next.attachments.find((a) => a.index === index)?.savedId
  if (!savedId) throw new Error('Allegato non scaricato.')
  if (next !== message) notify()
  return savedId
}

/** Nome e contenuto di un allegato dell'email, scaricandolo nell'app se serve (per «Salva sul PC»). */
export async function mailAttachmentFile(
  messageId: string,
  index: number,
  notify: () => void,
): Promise<{ name: string; data: Uint8Array }> {
  const savedId = await mailDownloadAttachment(messageId, index, notify)
  const message = (await getStorage().listMailMessages()).find((m) => m.id === messageId)
  const name = message?.attachments.find((a) => a.index === index)?.name ?? 'allegato'
  return { name, data: await readAttachment(messageId, savedId) }
}
