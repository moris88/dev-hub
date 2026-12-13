/** Allegati PDF dei requisiti e RECAP.md: l'AI legge i PDF una volta, poi si usa solo RECAP.md. */
import { promises as fs } from 'node:fs'
import path from 'node:path'
import {
  ATTACH_DIR,
  attachmentName,
  MAX_ATTACH_BYTES,
  MAX_ATTACHMENTS,
  MAX_RECAP_SOURCE_CHARS,
  RECAP_FILE,
} from '@shared/planning/paths'
import type { PlanningSession } from '@shared/planning/types'
import { explain } from '../ai'
import { callToolWith } from '../ai-engine-call'
import { pdfText } from '../chat-files'
import { change, planFolder, readSession, touchesBlockedRepo, workFolder } from './session'

const RECAP_SYSTEM = `Leggi i documenti PDF allegati ai requisiti di un lavoro software ed estrai SOLO le informazioni utili a pianificarlo e svilupparlo: obiettivi, funzionalità, regole, dati, vincoli, schermate, casi limite, scadenze, riferimenti.
Scrivi RECAP.md in Markdown, in italiano, con titoli per argomento e per ogni informazione il documento da cui viene. Niente informazioni inventate; se qualcosa è ambiguo o contraddittorio segnalalo in una sezione «Punti da chiarire». Rispondi solo con lo strumento submit_recap.`

const RECAP_TOOL = {
  name: 'submit_recap',
  description: 'Il contenuto di RECAP.md.',
  input_schema: {
    type: 'object' as const,
    properties: { content: { type: 'string', description: 'Markdown di RECAP.md.' } },
    required: ['content'],
  },
}

async function attachDir(folder: string, session: PlanningSession, create: boolean) {
  if (!session.dir)
    throw new Error('Questo planning è stato creato prima delle cartelle dedicate: niente allegati.')
  const base = await planFolder(folder, session.dir, create)
  if (!base) return null
  const dir = path.join(base, ATTACH_DIR)
  let stat = await fs.lstat(dir).catch(() => null)
  if (!stat) {
    if (!create) return null
    await fs.mkdir(dir)
    stat = await fs.lstat(dir)
  }
  if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('«allegati» non è una cartella normale.')
  return dir
}

async function current(input: unknown, id: unknown) {
  const folder = await workFolder(input)
  const session = await readSession(folder)
  if (!session || session.id !== id) throw new Error('La sessione nella cartella è cambiata: riaprila.')
  if (session.step !== 'requirements') throw new Error('Gli allegati si gestiscono nel passo dei requisiti.')
  return { folder, session }
}

/** Copia i PDF scelti nella cartella del planning (nomi ripuliti, senza sovrascrivere). */
export async function addAttachments(input: unknown, id: unknown, files: string[]): Promise<PlanningSession> {
  const { folder, session } = await current(input, id)
  const dir = (await attachDir(folder, session, true)) as string
  const added: string[] = []
  for (const file of files) {
    let name = attachmentName(file)
    if (!name) throw new Error(`«${path.basename(file)}» non è un PDF.`)
    const stat = await fs.stat(file)
    if (!stat.isFile() || stat.size > MAX_ATTACH_BYTES) throw new Error(`«${name}» supera i 20 MB.`)
    if (session.attachments.length + added.length >= MAX_ATTACHMENTS)
      throw new Error(`Al massimo ${MAX_ATTACHMENTS} allegati.`)
    for (let n = 2; session.attachments.includes(name) || added.includes(name); n++)
      name = `${(attachmentName(file) as string).slice(0, -4)}-${n}.pdf`
    await fs.copyFile(file, path.join(dir, name), fs.constants.COPYFILE_EXCL)
    added.push(name)
  }
  return change(folder, id, (s) => ({ ...s, attachments: [...s.attachments, ...added] }))
}

export async function removeAttachment(input: unknown, id: unknown, name: unknown): Promise<PlanningSession> {
  const { folder, session } = await current(input, id)
  if (typeof name !== 'string' || !session.attachments.includes(name))
    throw new Error('Allegato non trovato.')
  const dir = await attachDir(folder, session, false)
  if (dir) await fs.rm(path.join(dir, name), { force: true })
  return change(folder, id, (s) => ({ ...s, attachments: s.attachments.filter((a) => a !== name) }))
}

/** Legge i PDF e fa scrivere RECAP.md all'AI. Si rifà solo su richiesta. */
export async function writeRecap(input: unknown, id: unknown): Promise<PlanningSession> {
  const { folder, session } = await current(input, id)
  if (!session.attachments.length) throw new Error('Non ci sono allegati.')
  if (await touchesBlockedRepo(folder))
    throw new Error(
      'Questa cartella tocca una repo «Non inviare all’AI»: puoi cambiarlo in Impostazioni → Git.',
    )
  const dir = (await attachDir(folder, session, false)) ?? ''
  const parts: string[] = []
  for (const name of session.attachments) {
    const { text } = await pdfText(new Uint8Array(await fs.readFile(path.join(dir, name)))).catch(() => ({
      text: '',
    }))
    parts.push(
      `<documento nome="${name}">\n${text.trim() || '(nessun testo: forse è una scansione)'}\n</documento>`,
    )
  }
  const source = parts.join('\n\n').slice(0, MAX_RECAP_SOURCE_CHARS)
  const prompt = `Requisiti scritti dall'utente:\n${session.requirements.functional}\n\n${source}`
  let content: string
  try {
    const { input: raw } = await callToolWith(RECAP_SYSTEM, prompt, RECAP_TOOL, 8000, 'planning')
    const value = raw && typeof raw === 'object' ? (raw as { content?: unknown }).content : null
    if (typeof value !== 'string' || !value.trim()) throw new Error('L’AI non ha scritto RECAP.md: riprova.')
    content = `${value.trim()}\n`
  } catch (e) {
    throw explain(e)
  }
  const base = (await planFolder(folder, session.dir, true)) as string
  await fs.writeFile(path.join(base, RECAP_FILE), content, 'utf-8')
  return change(folder, id, (s) => ({ ...s, recap: content, recapOf: [...s.attachments] }))
}
