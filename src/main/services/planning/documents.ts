/** Bozze e file Markdown del Planning: si scrive nella cartella solo quando l'utente approva. */
import { createHash, randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import {
  docProblems,
  freshTodo,
  mergeQuestions,
  parseTodo,
  remember,
  sameQuestion,
} from '@shared/planning/docs'
import { MAX_DOC_CHARS, nextStep } from '@shared/planning/machine'
import { docRel } from '@shared/planning/paths'
import type { ApproveResult, DocName, PlanningSession, Question } from '@shared/planning/types'
import { change, planFolder, readSession, sessionDir, workFolder } from './session'

type Editable = 'PLAN' | 'TODO' | 'ENDING' | 'TESTING' | 'CLAUDE' | 'README'

export const fingerprint = (content: string) =>
  createHash('sha256').update(content).digest('hex').slice(0, 16)

/** Il documento deve essere uno di quelli del passo in cui ci si trova. */
export function editable(session: PlanningSession, name: unknown): Editable {
  const ok =
    (name === 'PLAN' && session.step === 'plan') ||
    (name === 'TODO' && session.step === 'todo') ||
    ((name === 'ENDING' || name === 'TESTING') && session.step === 'closing') ||
    ((name === 'CLAUDE' || name === 'README') &&
      (session.step === 'survey' || (session.step === 'closing' && !!session.closing.validatedAt)))
  if (!ok) throw new Error('Questo documento non si modifica in questo passo.')
  return name as Editable
}

export function withDraft(session: PlanningSession, name: DocName, content: string): PlanningSession {
  const drafts = { ...session.drafts, [name]: content }
  if (name !== 'PLAN') return { ...session, drafts }
  const clarifications = remember(session.clarifications, session.questions)
  return { ...session, drafts, clarifications, questions: mergeQuestions(content, clarifications) }
}

export const saveDraft = (folder: unknown, id: unknown, name: unknown, content: unknown) =>
  change(folder, id, (s) => {
    const doc = editable(s, name)
    if (typeof content !== 'string' || content.length > MAX_DOC_CHARS)
      throw new Error('Il documento è troppo lungo.')
    return withDraft(s, doc, content)
  })

/** Risposte ai dubbi attuali (id `q…`) o correzioni alla memoria (id `c…`); vuota = dimentica. */
export const saveAnswers = (folder: unknown, id: unknown, answers: unknown) =>
  change(folder, id, (s) => {
    const given = new Map(
      (Array.isArray(answers) ? answers : []).map((a) => [
        String(a?.id),
        String(a?.answer ?? '').slice(0, 4000),
      ]),
    )
    const apply = (q: Question) => ({ ...q, answer: given.get(q.id) ?? q.answer })
    const questions = s.questions.map(apply)
    const corrected = s.clarifications.map(apply)
    const dropped = [...questions, ...corrected].filter((q) => given.has(q.id) && !q.answer.trim())
    const clarifications = remember(
      corrected,
      questions.filter((q) => given.has(q.id)),
    ).filter((m) => !dropped.some((q) => sameQuestion(q.text, m.text)))
    return {
      ...s,
      clarifications,
      // una correzione alla memoria vale anche per la stessa domanda ancora in elenco
      questions: questions.map((q) => {
        const known = corrected.find((m) => given.has(m.id) && sameQuestion(m.text, q.text))
        return known ? { ...q, answer: known.answer } : q
      }),
    }
  })

/** La cartella del planning in corso (o quella indicata): lì stanno PLAN, TODO, ENDING, TESTING e BUGS. */
async function docFile(folder: string, name: DocName, dir: string | undefined, create: boolean) {
  const where = dir ?? (await readSession(folder))?.dir ?? ''
  const rel = docRel(where, name)
  if (rel !== `${name}.md`) await planFolder(folder, where, create)
  return path.join(folder, rel)
}

/** Il documento, se esiste; un link o una cartella con quel nome bloccano tutto. */
export async function readRootDoc(folder: string, name: DocName, dir?: string): Promise<string | null> {
  const file = await docFile(folder, name, dir, false)
  const stat = await fs.lstat(file).catch(() => null)
  if (!stat) return null
  if (!stat.isFile()) throw new Error(`${name}.md non è un file normale: non lo tocco.`)
  if (stat.size > MAX_DOC_CHARS * 4) throw new Error(`${name}.md è troppo grande.`)
  return (await fs.readFile(file, 'utf-8')).replace(/^﻿/, '')
}

/** Scrittura atomica; il contenuto sostituito resta in archivio. */
export async function writeRootDoc(
  folder: string,
  name: DocName,
  content: string,
  previous: string | null,
  dir?: string,
) {
  const target = await docFile(folder, name, dir, true)
  if (previous !== null) {
    const dir = path.join((await sessionDir(folder, true)) as string, 'archive', 'docs')
    await fs.mkdir(dir, { recursive: true })
    await fs.writeFile(path.join(dir, `${Date.now()}-${name}.md`), previous, { flag: 'wx' })
  }
  const tmp = path.join(path.dirname(target), `.${name}.${randomUUID()}.tmp`)
  await fs.writeFile(tmp, content, { encoding: 'utf-8', flag: 'wx' })
  await fs.rename(tmp, target)
}

/** Parte dal file già presente nella cartella invece di farne scrivere uno nuovo. */
export async function adoptDoc(input: unknown, id: unknown, name: unknown): Promise<PlanningSession> {
  const folder = await workFolder(input)
  const session = await readSession(folder)
  if (!session) throw new Error('Nessun planning in questa cartella.')
  const doc = editable(session, name)
  // quello nella cartella del planning, altrimenti quello nella radice del progetto
  const content = (await readRootDoc(folder, doc)) ?? (await readRootDoc(folder, doc, ''))
  if (content === null) throw new Error(`${doc}.md non c’è più.`)
  if (content.length > MAX_DOC_CHARS) throw new Error(`${doc}.md è troppo lungo.`)
  return change(folder, id, (s) => withDraft(s, editable(s, doc), content))
}

/**
 * «Approva e salva»: controlla la struttura, scrive il file e, per PLAN e TODO, passa al passo
 * successivo. Un file diverso già presente si sostituisce solo con `overwrite`.
 */
export async function approveDoc(
  input: unknown,
  id: unknown,
  name: unknown,
  overwrite: unknown,
): Promise<ApproveResult> {
  const folder = await workFolder(input)
  let exists = false
  let write: (() => Promise<void>) | null = null
  const current = await readSession(folder)
  if (!current || current.id !== id) throw new Error('La sessione nella cartella è cambiata: riaprila.')
  const doc = editable(current, name)
  const draft = current.drafts[doc] ?? ''
  const context = doc === 'CLAUDE' || doc === 'README' ? doc : null
  // la proposta di aggiornamento di un file esistente ne conserva la struttura, qualunque sia
  const base = context && current.step === 'closing' ? current.closing.base[context] : undefined
  const problems = base ? (draft.trim() ? [] : ['Il documento è vuoto.']) : docProblems(doc, draft)
  if (problems.length) throw new Error(problems.join(' '))
  const previous = await readRootDoc(folder, doc)
  if (base && (previous === null || fingerprint(previous) !== base))
    throw new Error(`${doc}.md è cambiato dopo la proposta: rigenera l’aggiornamento.`)
  let content = doc === 'TODO' ? freshTodo(draft) : `${draft.trimEnd()}\n`
  if (base && previous?.includes('\r\n')) content = content.replace(/\r?\n/g, '\r\n')
  if (previous !== null && previous !== content) {
    if (overwrite !== true) return { session: current, exists: true }
    exists = true
  }
  if (previous !== content) write = () => writeRootDoc(folder, doc, content, previous)
  await write?.()
  const hash = fingerprint(content)
  const session = await change(folder, id, (s) => {
    editable(s, doc)
    const docs = { ...s.docs, [doc]: { hash, approvedAt: new Date().toISOString() } }
    if (doc === 'CLAUDE' || doc === 'README') {
      const { [doc]: _, ...drafts } = s.drafts
      if (s.step !== 'closing') return { ...s, docs, drafts }
      const { [doc]: __, ...bases } = s.closing.base
      const closing = { ...s.closing, base: bases, docs: { ...s.closing.docs, [doc]: 'updated' as const } }
      return { ...s, docs, drafts, closing }
    }
    if (doc === 'ENDING' || doc === 'TESTING') return { ...s, docs, drafts: { ...s.drafts, [doc]: content } }
    return nextStep({
      ...s,
      docs,
      drafts: { ...s.drafts, [doc]: content },
      tasks: doc === 'TODO' ? parseTodo(content) : s.tasks,
    })
  })
  return { session, exists }
}

/** Toglie un documento dalla cartella tenendone una copia in archivio. */
export async function removeRootDoc(folder: string, name: DocName, dir?: string): Promise<void> {
  const previous = await readRootDoc(folder, name, dir)
  if (previous === null) return
  const copies = path.join((await sessionDir(folder, true)) as string, 'archive', 'docs')
  await fs.mkdir(copies, { recursive: true })
  await fs.writeFile(path.join(copies, `${Date.now()}-${name}.md`), previous, { flag: 'wx' })
  await fs.unlink(await docFile(folder, name, dir, false))
}
