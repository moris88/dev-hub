import { detectDelimiter, parseCsv } from './csv'
import { newId } from './factories'
import type { Contact } from './types'

export const CONTACT_NAME_MAX = 120
export const CONTACT_FIELD_MAX = 300
export const CONTACT_NOTES_MAX = 4000
export const CONTACT_TAGS_MAX = 10
export const CONTACT_IMPORT_MAX_CHARS = 5_000_000

export interface ContactInput {
  name: string
  email: string
  phone: string
  company: string
  notes: string
  tags: string[]
  callBack: boolean
}

export interface ContactSaveInput extends Partial<ContactInput> {
  id?: string | null
  name: string
}

export interface ContactImportResult {
  imported: number
  skipped: number
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** Tag da testo libero separato da virgole: senza # iniziali, senza doppioni (ignora maiuscole), al massimo CONTACT_TAGS_MAX. */
export function parseTagList(raw: unknown): string[] {
  const parts = Array.isArray(raw) ? raw.map(String) : typeof raw === 'string' ? raw.split(',') : []
  const out: string[] = []
  for (const p of parts) {
    const t = p.trim().replace(/^#+/, '').trim().slice(0, 30)
    if (t && !out.some((o) => o.toLowerCase() === t.toLowerCase())) out.push(t)
    if (out.length >= CONTACT_TAGS_MAX) break
  }
  return out
}

/** Ripulisce i campi del form o di un import. */
export function cleanContactInput(raw: Partial<ContactInput>): ContactInput {
  return {
    name: text(raw.name, CONTACT_NAME_MAX),
    email: text(raw.email, CONTACT_FIELD_MAX),
    phone: text(raw.phone, CONTACT_FIELD_MAX),
    company: text(raw.company, CONTACT_FIELD_MAX),
    notes: text(raw.notes, CONTACT_NOTES_MAX),
    tags: parseTagList(raw.tags),
    callBack: raw.callBack === true,
  }
}

/** Errore leggibile per il form, o null se il contatto è valido. */
export function validateContact(input: Pick<ContactInput, 'name' | 'email'>): string | null {
  if (!input.name.trim()) return 'Il nome è obbligatorio.'
  if (input.email.trim() && !EMAIL_RE.test(input.email.trim())) return 'Indirizzo email non valido.'
  return null
}

/** Contatto dal disco: campi sanificati, id e date sempre presenti. */
export function normalizeContact(raw: unknown): Contact {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const now = new Date().toISOString()
  return {
    ...cleanContactInput(o as Partial<ContactInput>),
    id: typeof o.id === 'string' && o.id ? o.id : newId(),
    createdAt: typeof o.createdAt === 'string' ? o.createdAt : now,
    updatedAt: typeof o.updatedAt === 'string' ? o.updatedAt : now,
  }
}

const HEADER_MAP: [keyof ContactInput, string[]][] = [
  ['name', ['nome', 'name', 'nominativo', 'nome completo', 'full name']],
  ['email', ['email', 'e-mail', 'mail', 'indirizzo email']],
  ['phone', ['telefono', 'phone', 'tel', 'cellulare', 'mobile', 'numero']],
  ['company', ['azienda', 'company', 'organizzazione', 'organization', 'org', 'societa']],
  ['notes', ['note', 'notes', 'nota', 'commenti']],
  ['tags', ['tag', 'tags', 'etichette', 'gruppi']],
]

const norm = (s: string): string => s.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

/**
 * Export di Google Contacts: nome su più colonne, e-mail e telefoni numerati («E-mail 1 - Value»),
 * etichette separate da «:::» (le voci di sistema «* …» si scartano).
 */
function parseGoogleRows(header: string[], rows: string[][]): { contacts: ContactInput[]; skipped: number } {
  const at = (name: string): number => header.indexOf(name)
  const many = (re: RegExp): number[] => header.flatMap((h, i) => (re.test(h) ? [i] : []))
  const first = at('first name')
  const middle = at('middle name')
  const last = at('last name')
  const org = at('organization name')
  const notes = at('notes')
  const labels = at('labels')
  const emails = many(/^e-mail \d+ - value$/)
  const phones = many(/^phone \d+ - value$/)
  const contacts: ContactInput[] = []
  let skipped = 0
  for (const row of rows) {
    const val = (i: number): string => (i >= 0 ? (row[i] ?? '').trim() : '')
    const name = [val(first), val(middle), val(last)].filter(Boolean).join(' ')
    const tags = val(labels)
      .split(':::')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('* '))
    const contact = cleanContactInput({
      name,
      email: emails.map((i) => val(i)).find(Boolean) ?? '',
      phone: phones.map((i) => val(i)).find(Boolean) ?? '',
      company: val(org),
      notes: val(notes),
      tags: parseTagList(tags),
    })
    if (contact.name) contacts.push(contact)
    else if (row.some((cell) => cell.trim())) skipped++
  }
  return { contacts, skipped }
}

/** CSV con intestazioni in italiano o inglese; il separatore si riconosce da solo (anche il punto e virgola di Excel). */
export function parseContactsCsv(input: string): { contacts: ContactInput[]; skipped: number } {
  const rows = parseCsv(input, detectDelimiter(input)).filter((r) => r.some((c) => c.trim()))
  if (rows.length === 0) return { contacts: [], skipped: 0 }
  const header = (rows[0] ?? []).map(norm)
  const col = new Map<keyof ContactInput, number>()
  for (const [key, names] of HEADER_MAP) {
    const idx = header.findIndex((h) => names.map(norm).includes(h))
    if (idx >= 0) col.set(key, idx)
  }
  if (!col.has('name')) {
    if (header.includes('first name') || header.includes('last name'))
      return parseGoogleRows(header, rows.slice(1))
    throw new Error('Intestazioni non riconosciute: serve una colonna Nome o Name.')
  }
  const contacts: ContactInput[] = []
  let skipped = 0
  for (const row of rows.slice(1)) {
    const get = (k: keyof ContactInput): string => {
      const i = col.get(k)
      return i === undefined ? '' : (row[i] ?? '')
    }
    const c = cleanContactInput({
      name: get('name'),
      email: get('email'),
      phone: get('phone'),
      company: get('company'),
      notes: get('notes'),
      tags: parseTagList(get('tags')),
    })
    if (c.name) contacts.push(c)
    else skipped++
  }
  return { contacts, skipped }
}

/** Righe piegate: una riga che inizia con spazio o tab continua la precedente. */
function unfold(input: string): string[] {
  const lines: string[] = []
  for (const raw of input.split(/\r?\n/)) {
    if ((raw.startsWith(' ') || raw.startsWith('\t')) && lines.length > 0)
      lines[lines.length - 1] += raw.slice(1)
    else lines.push(raw)
  }
  return lines
}

const unescapeVcard = (v: string): string =>
  v
    .replace(/\\n/gi, '\n')
    .replace(/\\([,;\\])/g, '$1')
    .trim()

const VCARD_KEYS = new Set(['FN', 'N', 'EMAIL', 'TEL', 'ORG', 'NOTE', 'CATEGORIES'])

/** vCard 2.1/3.0/4.0: nome (FN o N), primo EMAIL e TEL, ORG, NOTE, CATEGORIES. Le schede senza nome vanno tra gli scartati. */
export function parseVcard(input: string): { contacts: ContactInput[]; skipped: number } {
  const contacts: ContactInput[] = []
  let skipped = 0
  let card: Record<string, string> | null = null
  for (const line of unfold(input)) {
    const upper = line.trim().toUpperCase()
    if (upper === 'BEGIN:VCARD') {
      card = {}
      continue
    }
    if (upper === 'END:VCARD') {
      if (card) {
        const c = card
        const u = (v?: string): string => unescapeVcard(v ?? '')
        const nParts = (c.N ?? '').split(';')
        const fromN = [nParts[1], nParts[0]]
          .map((p) => u(p))
          .filter(Boolean)
          .join(' ')
        const contact = cleanContactInput({
          name: u(c.FN) || fromN,
          email: u(c.EMAIL),
          phone: u(c.TEL),
          company: u((c.ORG ?? '').split(';')[0]),
          notes: u(c.NOTE),
          tags: parseTagList(u(c.CATEGORIES)),
        })
        if (contact.name) contacts.push(contact)
        else skipped++
      }
      card = null
      continue
    }
    if (!card) continue
    const idx = line.indexOf(':')
    if (idx < 0) continue
    const head = line.slice(0, idx).split(';')[0] ?? ''
    const key = (head.split('.').pop() ?? '').toUpperCase()
    if (VCARD_KEYS.has(key) && !(key in card)) card[key] = line.slice(idx + 1)
  }
  return { contacts, skipped }
}

/** Sceglie il formato dal nome del file o dal contenuto. */
export function parseContactsFile(
  fileName: string,
  input: string,
): { contacts: ContactInput[]; skipped: number } {
  if (input.length > CONTACT_IMPORT_MAX_CHARS) throw new Error('File troppo grande (massimo 5 MB).')
  const vcard = /\.(vcf|vcard)$/i.test(fileName) || /BEGIN:VCARD/i.test(input.slice(0, 200))
  return vcard ? parseVcard(input) : parseContactsCsv(input)
}

/** Operazioni massive sulla rubrica: si applicano alla selezione in un solo passaggio. */
export type ContactBulkOp =
  | { kind: 'addTags'; tags: string[] }
  | { kind: 'removeTags'; tags: string[] }
  | { kind: 'remove' }

export interface ContactBulkInput {
  ids: string[]
  op: ContactBulkOp
}

/** Tetto di contatti per volta: oltre si lavora a blocchi. */
export const CONTACT_BULK_MAX = 5000

/** Valida la richiesta che arriva dal renderer. Lancia un errore in italiano se non è valida. */
export function parseContactBulk(raw: unknown): ContactBulkInput {
  const r = (raw ?? {}) as { ids?: unknown; op?: { kind?: unknown; tags?: unknown; value?: unknown } }
  const ids = Array.isArray(r.ids)
    ? [...new Set(r.ids.filter((x): x is string => typeof x === 'string'))]
    : []
  if (ids.length === 0) throw new Error('Nessun contatto selezionato.')
  if (ids.length > CONTACT_BULK_MAX) throw new Error(`Al massimo ${CONTACT_BULK_MAX} contatti per volta.`)
  const kind = r.op?.kind
  if (kind === 'addTags' || kind === 'removeTags') {
    const tags = parseTagList(r.op?.tags)
    if (tags.length === 0) throw new Error('Scrivi almeno un tag.')
    return { ids, op: { kind, tags } }
  }
  if (kind === 'remove') return { ids, op: { kind } }
  throw new Error('Operazione non riconosciuta.')
}

/** Applica un'operazione a un contatto. Restituisce null se il contatto va eliminato. */
export function applyContactBulk(contact: Contact, op: ContactBulkOp): Contact | null {
  if (op.kind === 'remove') return null
  if (op.kind === 'addTags') return { ...contact, tags: parseTagList([...contact.tags, ...op.tags]) }
  const drop = new Set(op.tags.map((t) => t.toLowerCase()))
  return { ...contact, tags: contact.tags.filter((t) => !drop.has(t.toLowerCase())) }
}
