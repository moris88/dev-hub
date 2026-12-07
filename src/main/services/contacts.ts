import {
  applyContactBulk,
  type ContactImportResult,
  type ContactSaveInput,
  cleanContactInput,
  normalizeContact,
  parseContactBulk,
  parseContactsFile,
  validateContact,
} from '@shared/contacts'
import { newId } from '@shared/factories'
import type { Contact } from '@shared/types'
import { getStorage } from './app-config'

/** Crea o modifica un contatto. */
export async function contactSave(input: ContactSaveInput, notify: () => void): Promise<Contact> {
  const cleaned = cleanContactInput(input)
  const problem = validateContact(cleaned)
  if (problem) throw new Error(problem)
  const storage = getStorage()
  const existing = input.id ? (await storage.listContacts()).find((c) => c.id === input.id) : undefined
  const now = new Date().toISOString()
  const saved = await storage.saveContact(
    normalizeContact({
      ...cleaned,
      id: existing?.id ?? newId(),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    }),
  )
  notify()
  return saved
}

/** Operazione massiva sulla selezione: un solo caricamento, un solo avviso di modifica. Restituisce quanti contatti sono cambiati. */
export async function contactBulk(raw: unknown, notify: () => void): Promise<number> {
  const input = parseContactBulk(raw)
  const storage = getStorage()
  const selected = new Set(input.ids)
  const now = new Date().toISOString()
  let changed = 0
  for (const c of await storage.listContacts()) {
    if (!selected.has(c.id)) continue
    const next = applyContactBulk(c, input.op)
    if (next === null) await storage.removeContact(c.id)
    else await storage.saveContact(normalizeContact({ ...next, updatedAt: now }))
    changed++
  }
  if (changed > 0) notify()
  return changed
}

export async function contactRemove(id: string, notify: () => void): Promise<void> {
  await getStorage().removeContact(id)
  notify()
}

/** Importa da CSV o vCard. Salta le schede senza nome e le email già presenti in rubrica. */
export async function contactImport(
  fileName: string,
  text: string,
  notify: () => void,
): Promise<ContactImportResult> {
  const { contacts, skipped } = parseContactsFile(fileName, text)
  const storage = getStorage()
  const known = new Set((await storage.listContacts()).map((c) => c.email.toLowerCase()).filter(Boolean))
  let imported = 0
  let duplicates = 0
  for (const raw of contacts) {
    const key = raw.email.toLowerCase()
    if (key && known.has(key)) {
      duplicates++
      continue
    }
    if (key) known.add(key)
    // Un'email non valida non blocca l'import: resta il nome, senza indirizzo.
    const email = validateContact(raw) ? '' : raw.email
    const now = new Date().toISOString()
    await storage.saveContact(
      normalizeContact({ ...raw, email, id: newId(), createdAt: now, updatedAt: now }),
    )
    imported++
  }
  if (imported > 0) notify()
  return { imported, skipped: skipped + duplicates }
}
