import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { createPrivacySession, type RedactionSummary } from '@shared/email/redact'
import { newDoc, newNote, newTask } from '@shared/factories'
import {
  buildReplyPrompt,
  emailForReply,
  isReportKind,
  MAIL_FETCH_LIMIT,
  MAIL_REPLY_CONTEXT_MAX,
  MAIL_REPLY_INSTRUCTIONS_MAX,
  MAIL_REPLY_README_MAX,
  MAIL_REPLY_SYSTEM,
  MAIL_REPLY_TOOL,
  MAIL_TEXT_MAX,
  type MailAccountInput,
  type MailReplyContext,
  type MailReplyDraft,
  type MailReplyInput,
  type MailSendInput,
  type MailTestResult,
  normalizeMailAccount,
  normalizeMailMessage,
  parseMailReply,
  type ReportKind,
  reportBody,
  reportTitle,
  validateMailAccountInput,
} from '@shared/mail'
import type { MailAccount, MailMessage } from '@shared/types'
import { ImapFlow, type ImapFlow as ImapFlowClient } from 'imapflow'
import { type ParsedMail, simpleParser } from 'mailparser'
import nodemailer from 'nodemailer'
import { callTool } from './ai'
import { getStorage } from './app-config'
import { readReadme } from './git-readme'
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
  return new ImapFlow({
    host: input.host,
    port: input.port,
    secure: input.security === 'ssl',
    auth: { user: input.user, pass: input.password },
    logger: false,
    // Il certificato va verificato: un server che non lo presenta valido non è un server di posta sicuro.
    tls: { rejectUnauthorized: true },
  })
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

/** Dal messaggio analizzato alla forma salvata su disco. */
function toMessage(
  parsed: ParsedMail,
  origin: { source: 'imap' | 'import'; accountId: string | null; fallbackId: string },
) {
  const now = new Date().toISOString()
  const date = parsed.date && !Number.isNaN(parsed.date.getTime()) ? parsed.date.toISOString() : null
  const text = (parsed.text ?? '').slice(0, MAIL_TEXT_MAX)
  return normalizeMailMessage({
    id: randomUUID(),
    accountId: origin.accountId,
    source: origin.source,
    messageId: parsed.messageId ?? origin.fallbackId,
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
    attachments: (parsed.attachments ?? []).map((a) => ({
      name: a.filename ?? 'allegato',
      size: a.size ?? 0,
    })),
    links: [],
    receivedAt: now,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  })
}

/** Scarica le ultime email della posta in arrivo, in sola lettura. Le già presenti non si duplicano. */
export async function mailFetch(
  accountId: string,
  notify: () => void,
): Promise<{ added: number; checked: number }> {
  const { account, password } = await credentialsFor(accountId)
  const storage = getStorage()
  const known = new Set(
    (await storage.listMailMessages()).filter((m) => m.accountId === accountId).map((m) => m.messageId),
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
  await client.connect()
  try {
    const lock = await client.getMailboxLock('INBOX', { readOnly: true })
    try {
      const total = client.mailbox && typeof client.mailbox === 'object' ? client.mailbox.exists : 0
      if (total > 0) {
        const start = Math.max(1, total - MAIL_FETCH_LIMIT + 1)
        for await (const msg of client.fetch(`${start}:${total}`, { source: true, uid: true })) {
          checked++
          if (!msg.source) continue
          const parsed = await simpleParser(msg.source)
          const fallbackId = `uid-${msg.uid}@${account.id}`
          const message = toMessage(parsed, { source: 'imap', accountId, fallbackId })
          if (known.has(message.messageId)) continue
          known.add(message.messageId)
          await storage.saveMailMessage(message)
          added++
        }
      }
    } finally {
      lock.release()
    }
  } finally {
    await client.logout().catch(() => undefined)
  }
  await storage.saveMailAccount({ ...account, lastFetchAt: new Date().toISOString() })
  notify()
  return { added, checked }
}

/** Importa un'email da un file .eml (o testo grezzo). Un'email già importata non si duplica. */
export async function mailImportRaw(raw: string | Buffer, notify: () => void): Promise<MailMessage> {
  const parsed = await simpleParser(raw)
  const storage = getStorage()
  const messageId = parsed.messageId ?? `import-${randomUUID()}`
  const existing = (await storage.listMailMessages()).find(
    (m) => m.messageId === messageId && m.source === 'import',
  )
  if (existing) return existing
  const message = toMessage(parsed, { source: 'import', accountId: null, fallbackId: messageId })
  const saved = await storage.saveMailMessage(message)
  notify()
  return saved
}

/** Segnala un'email: crea un task, una nota o un documento con il contenuto dell'email, e lo ricorda sulla voce. */
export async function mailReport(
  messageId: string,
  kind: ReportKind,
  notify: () => void,
  edited?: { title: string; content: string },
): Promise<{ kind: ReportKind; id: string }> {
  if (!isReportKind(kind)) throw new Error('Tipo di segnalazione non valido.')
  const storage = getStorage()
  const message = (await storage.listMailMessages()).find((m) => m.id === messageId && !m.deletedAt)
  if (!message) throw new Error('Email non trovata.')
  const override =
    edited && typeof edited.title === 'string' && typeof edited.content === 'string' ? edited : null
  const title = override?.title.trim() ? override.title.trim().slice(0, 300) : reportTitle(message)
  const content = override ? override.content : reportBody(message)
  let id: string
  if (kind === 'task') {
    const task = newTask({ title, description: content })
    const tasks = await storage.readCollection('tasks')
    await storage.writeCollection('tasks', [...tasks, task])
    id = task.id
  } else if (kind === 'note') {
    const note = newNote({ title, content })
    id = (await storage.saveNote(note)).id
  } else {
    const doc = newDoc({ title, content, tags: ['email'] })
    id = (await storage.saveDocument(doc)).id
  }
  await storage.saveMailMessage({
    ...message,
    links: [...message.links, { kind, id }],
    updatedAt: new Date().toISOString(),
  })
  notify()
  return { kind, id }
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
      ...(input.replyToMessageId
        ? { inReplyTo: input.replyToMessageId, references: input.replyToMessageId }
        : {}),
    })
    return { messageId: info.messageId }
  } catch (error) {
    throw new Error(`Invio non riuscito: ${describe(error)}`)
  }
}

/** Importa più file .eml scelti dall'utente. Ogni file oltre il limite o non regolare viene saltato. */
export async function mailImportFiles(paths: string[], notify: () => void): Promise<{ imported: number }> {
  let imported = 0
  for (const file of paths.slice(0, 50)) {
    const stat = await fs.stat(file)
    if (!stat.isFile() || stat.size > 25_000_000) continue
    await mailImportRaw(await fs.readFile(file), () => undefined)
    imported++
  }
  notify()
  return { imported }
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
    repo = { name: found.name, readme: readme?.content.slice(0, MAIL_REPLY_README_MAX) ?? null }
  }
  const prompt = buildReplyPrompt({
    email: emailForReply(message).slice(0, MAIL_REPLY_CONTEXT_MAX + 1000),
    repo,
    instructions: input.instructions.slice(0, MAIL_REPLY_INSTRUCTIONS_MAX),
  })
  const session = input.redact ? createPrivacySession() : null
  return { text: session ? session.redact(prompt) : prompt, session, repoName: repo?.name ?? null }
}

/** Anteprima di ciò che partirebbe verso l'AI, prima della conferma. */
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
  const { input: raw } = await callTool(MAIL_REPLY_SYSTEM, c.text, MAIL_REPLY_TOOL, 2048)
  const draft = parseMailReply(raw)
  // I segnaposto tornano ai valori reali solo sulla bozza che l'utente vede.
  return {
    subject: c.session ? c.session.restore(draft.subject) : draft.subject,
    text: c.session ? c.session.restore(draft.text) : draft.text,
    redactions: (c.session?.summary() ?? {}) as RedactionSummary,
  }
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
