// Posta: presets dei server, validazione delle caselle, normalizzazione delle email e testi delle segnalazioni.
// Puro e testato: niente Electron, niente rete.
import type { MailAccount, MailMessage, MailSecurity } from './types'

export const MAIL_TEXT_MAX = 500_000
export const MAIL_ATTACHMENTS_MAX = 100
export const MAIL_FETCH_LIMIT = 50
export const MAIL_ACCOUNT_NAME_MAX = 80

const ID_PATTERN = /^[a-zA-Z0-9-]{1,64}$/
const HOST_PATTERN = /^[a-zA-Z0-9.-]{1,253}$/
const USER_PATTERN = /^[^\s]{1,254}$/

export const MAIL_SECURITY_LABEL: Record<MailSecurity, string> = {
  ssl: 'SSL/TLS',
  starttls: 'STARTTLS',
  none: 'Nessuna',
}

export const isMailSecurity = (value: unknown): value is MailSecurity =>
  value === 'ssl' || value === 'starttls' || value === 'none'

/** Valori suggeriti: restano modificabili, perché cambiano con il tipo di account e il datacenter. */
export interface MailPreset {
  id: string
  label: string
  imapHost: string
  imapPort: number
  imapSecurity: MailSecurity
  smtpHost: string
  smtpPort: number
  smtpSecurity: MailSecurity
  note: string
}

export const MAIL_PRESETS: MailPreset[] = [
  {
    id: 'custom',
    label: 'Altro (manuale)',
    imapHost: '',
    imapPort: 993,
    imapSecurity: 'ssl',
    smtpHost: '',
    smtpPort: 465,
    smtpSecurity: 'ssl',
    note: 'Inserisci i parametri del tuo provider.',
  },
  {
    id: 'zoho',
    label: 'Zoho Mail (.com)',
    imapHost: 'imap.zoho.com',
    imapPort: 993,
    imapSecurity: 'ssl',
    smtpHost: 'smtp.zoho.com',
    smtpPort: 465,
    smtpSecurity: 'ssl',
    note: 'Account organizzativo con dominio proprio: usa imappro.zoho.com e smtppro.zoho.com. Con la verifica in due passaggi serve una password specifica per l’app. IMAP va attivato nelle impostazioni di Zoho.',
  },
  {
    id: 'zoho-eu',
    label: 'Zoho Mail (.eu)',
    imapHost: 'imap.zoho.eu',
    imapPort: 993,
    imapSecurity: 'ssl',
    smtpHost: 'smtp.zoho.eu',
    smtpPort: 465,
    smtpSecurity: 'ssl',
    note: 'Datacenter europeo. Per account organizzativi usa imappro.zoho.eu e smtppro.zoho.eu.',
  },
  {
    id: 'gmail',
    label: 'Gmail',
    imapHost: 'imap.gmail.com',
    imapPort: 993,
    imapSecurity: 'ssl',
    smtpHost: 'smtp.gmail.com',
    smtpPort: 465,
    smtpSecurity: 'ssl',
    note: 'Serve una password per le app. Le password normali non funzionano.',
  },
  {
    id: 'outlook',
    label: 'Outlook / Microsoft 365',
    imapHost: 'outlook.office365.com',
    imapPort: 993,
    imapSecurity: 'ssl',
    smtpHost: 'smtp.office365.com',
    smtpPort: 587,
    smtpSecurity: 'starttls',
    note: 'Negli account aziendali l’amministratore può disattivare IMAP e SMTP.',
  },
]

/** Dati di una casella come arrivano dal form (senza password). */
export interface MailAccountInput {
  id?: string
  name: string
  imapHost: string
  imapPort: number
  imapSecurity: MailSecurity
  smtpHost: string
  smtpPort: number
  smtpSecurity: MailSecurity
  user: string
}

/** Il primo problema trovato, in italiano, oppure null se i dati sono validi. */
export function validateMailAccountInput(input: MailAccountInput): string | null {
  if (!input || typeof input !== 'object') return 'Dati della casella non validi.'
  if (input.id !== undefined && !ID_PATTERN.test(input.id)) return 'Identificativo della casella non valido.'
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  if (!name) return 'Dai un nome alla casella.'
  if (name.length > MAIL_ACCOUNT_NAME_MAX) return `Il nome è troppo lungo (massimo ${MAIL_ACCOUNT_NAME_MAX} caratteri).`
  if (!HOST_PATTERN.test(String(input.imapHost ?? '').trim())) return 'Server di posta in arrivo (IMAP) non valido.'
  if (!HOST_PATTERN.test(String(input.smtpHost ?? '').trim())) return 'Server di posta in uscita (SMTP) non valido.'
  if (!isPort(input.imapPort)) return 'Porta IMAP non valida (1–65535).'
  if (!isPort(input.smtpPort)) return 'Porta SMTP non valida (1–65535).'
  if (!isMailSecurity(input.imapSecurity)) return 'Sicurezza IMAP non valida.'
  if (!isMailSecurity(input.smtpSecurity)) return 'Sicurezza SMTP non valida.'
  if (!USER_PATTERN.test(String(input.user ?? '').trim())) return 'Inserisci l’indirizzo o l’utente della casella.'
  return null
}

const isPort = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 65535

/** Dati della casella salvati su disco: campi puliti, valori di default per quelli mancanti. */
export function normalizeMailAccount(raw: Partial<MailAccount>): MailAccount {
  const now = new Date().toISOString()
  const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
  const createdAt = typeof raw.createdAt === 'string' ? raw.createdAt : now
  return {
    id: typeof raw.id === 'string' && ID_PATTERN.test(raw.id) ? raw.id : '',
    name: text(raw.name, MAIL_ACCOUNT_NAME_MAX),
    imapHost: text(raw.imapHost, 253),
    imapPort: isPort(raw.imapPort) ? raw.imapPort : 993,
    imapSecurity: isMailSecurity(raw.imapSecurity) ? raw.imapSecurity : 'ssl',
    smtpHost: text(raw.smtpHost, 253),
    smtpPort: isPort(raw.smtpPort) ? raw.smtpPort : 465,
    smtpSecurity: isMailSecurity(raw.smtpSecurity) ? raw.smtpSecurity : 'ssl',
    user: text(raw.user, 254),
    lastFetchAt: typeof raw.lastFetchAt === 'string' ? raw.lastFetchAt : null,
    createdAt,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : createdAt,
  }
}

/** Email salvata su disco: corpo e allegati tagliati ai limiti, link validi soltanto. */
export function normalizeMailMessage(raw: Partial<MailMessage>): MailMessage {
  const now = new Date().toISOString()
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
  const attachments = Array.isArray(raw.attachments)
    ? raw.attachments
        .filter((a): a is { name: string; size: number } => !!a && typeof a.name === 'string')
        .slice(0, MAIL_ATTACHMENTS_MAX)
        .map((a) => ({ name: a.name.slice(0, 200), size: typeof a.size === 'number' ? a.size : 0 }))
    : []
  const links = Array.isArray(raw.links)
    ? raw.links.filter(
        (l) =>
          !!l &&
          (l.kind === 'task' || l.kind === 'note' || l.kind === 'doc') &&
          typeof l.id === 'string' &&
          ID_PATTERN.test(l.id),
      )
    : []
  const createdAt = typeof raw.createdAt === 'string' ? raw.createdAt : now
  return {
    id: typeof raw.id === 'string' && ID_PATTERN.test(raw.id) ? raw.id : '',
    accountId: typeof raw.accountId === 'string' && ID_PATTERN.test(raw.accountId) ? raw.accountId : null,
    source: raw.source === 'imap' ? 'imap' : 'import',
    messageId: str(raw.messageId, 998),
    from: str(raw.from, 500),
    to: str(raw.to, 2000),
    cc: str(raw.cc, 2000),
    subject: str(raw.subject, 998),
    date: typeof raw.date === 'string' && !Number.isNaN(Date.parse(raw.date)) ? raw.date : null,
    text: str(raw.text, MAIL_TEXT_MAX),
    attachments,
    links,
    receivedAt: typeof raw.receivedAt === 'string' ? raw.receivedAt : createdAt,
    createdAt,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : createdAt,
    deletedAt: typeof raw.deletedAt === 'string' ? raw.deletedAt : null,
  }
}

export const messageSubject = (m: Pick<MailMessage, 'subject'>): string => m.subject.trim() || '(senza oggetto)'

export type ReportKind = 'task' | 'note' | 'doc'

export const isReportKind = (value: unknown): value is ReportKind =>
  value === 'task' || value === 'note' || value === 'doc'

export const REPORT_LABEL: Record<ReportKind, string> = {
  task: 'Task',
  note: 'Nota',
  doc: 'Documento',
}

/** Titolo della segnalazione, così si riconosce a colpo d'occhio anche nella lista dei task. */
export function reportTitle(m: Pick<MailMessage, 'subject'>): string {
  return `Segnalazione: ${messageSubject(m)}`.slice(0, 300)
}

/** Corpo della segnalazione: intestazioni essenziali e testo dell'email, come Markdown semplice. */
export function reportBody(m: MailMessage): string {
  const lines = [
    'Segnalazione da email',
    '',
    `Da: ${m.from || 'non indicato'}`,
    `A: ${m.to || 'non indicato'}`,
    ...(m.cc ? [`Cc: ${m.cc}`] : []),
    `Data: ${m.date ?? 'non indicata'}`,
    `Oggetto: ${messageSubject(m)}`,
  ]
  if (m.attachments.length) lines.push(`Allegati: ${m.attachments.map((a) => a.name).join(', ')}`)
  lines.push('', '---', '', m.text.trim() || '(corpo vuoto)')
  return lines.join('\n')
}

/** Segno della segnalazione nella lista delle email: quali elementi l'hanno già creata. */
export function linkedLabel(m: Pick<MailMessage, 'links'>): string {
  if (m.links.length === 0) return ''
  const kinds = [...new Set(m.links.map((l) => REPORT_LABEL[l.kind]))]
  return `Segnalata: ${kinds.join(', ')}`
}

/** Esito del test di una casella: posta in arrivo e in uscita, con un messaggio leggibile per ciascuna. */
export interface MailTestResult {
  imap: { ok: boolean; message: string }
  smtp: { ok: boolean; message: string }
}

/** Messaggio da inviare dalla casella scelta (l'invio parte solo dopo la conferma). */
export interface MailSendInput {
  accountId: string
  to: string
  cc: string
  subject: string
  text: string
  /** Message-ID dell'email a cui si risponde, per tenere il filo nella casella del destinatario. */
  replyToMessageId: string | null
}
