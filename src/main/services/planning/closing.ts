/** Chiusura del planning: validazione dei test, ritorno all'esecuzione e pulizia finale. */

import { randomUUID } from 'node:crypto'
import { sameTasks } from '@shared/planning/changes'
import { unifiedDiff } from '@shared/planning/diff'
import { parseTodo } from '@shared/planning/docs'
import { parseDocList } from '@shared/planning/removable'
import type { ClosingInfo, ContextDoc, PlanningSession } from '@shared/planning/types'
import { fingerprint, readRootDoc, removeRootDoc, writeRootDoc } from './documents'
import { addBugs } from './execute'
import { changedFiles } from './files'
import { beginRun } from './runs'
import { change, discardSession, readSession, workFolder } from './session'

const MAX_PROBLEM = 4000

async function current(folder: string, id: unknown): Promise<PlanningSession> {
  const session = await readSession(folder)
  if (!session || session.id !== id) throw new Error('La sessione nella cartella è cambiata: riaprila.')
  if (session.step !== 'closing') throw new Error('Il planning non è nel passo di chiusura.')
  return session
}

/** Un'operazione sola per cartella, con la sessione ferma nel passo di chiusura. */
async function inClosing<T>(
  input: unknown,
  id: unknown,
  body: (folder: string, session: PlanningSession) => Promise<T>,
): Promise<T> {
  const folder = await workFolder(input)
  const { done } = beginRun(randomUUID(), folder)
  try {
    return await body(folder, await current(folder, id))
  } finally {
    done()
  }
}

/** Sola lettura: si può chiedere anche mentre l'AI sta scrivendo. */
export async function closingInfo(input: unknown, id: unknown): Promise<ClosingInfo> {
  const folder = await workFolder(input)
  const session = await current(folder, id)
  const doc = async (name: ContextDoc) => {
    const file = await readRootDoc(folder, name)
    const draft = session.drafts[name]
    return {
      exists: file !== null,
      patch: file !== null && draft !== undefined ? unifiedDiff(file, draft) : '',
    }
  }
  return {
    changes: await changedFiles(folder, session),
    docs: { CLAUDE: await doc('CLAUDE'), README: await doc('README') },
  }
}

const approved = (s: PlanningSession) => !!s.docs.ENDING?.approvedAt && !!s.docs.TESTING?.approvedAt

/** L'utente dichiara che i test sono andati bene. */
export const validate = (input: unknown, id: unknown) =>
  inClosing(input, id, (folder) =>
    change(folder, id, (s) => {
      if (!approved(s)) throw new Error('Prima approva ENDING.md e TESTING.md.')
      return { ...s, closing: { ...s.closing, validatedAt: new Date().toISOString() } }
    }),
  )

/** Qualcosa non funziona: diventa un bug e un nuovo task, e si torna all'esecuzione. */
export const reportProblem = (input: unknown, id: unknown, problem: unknown) =>
  inClosing(input, id, async (folder, session) => {
    const lines = (typeof problem === 'string' ? problem.slice(0, MAX_PROBLEM) : '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
    if (!lines.length) throw new Error('Descrivi il problema.')
    const todo = await readRootDoc(folder, 'TODO')
    if (todo === null || !sameTasks(todo, session.tasks))
      throw new Error('TODO.md manca o è stato cambiato a mano: sistemalo prima di aggiungere il task.')
    const title = `Correggi: ${(lines[0] as string).slice(0, 200)}`
    const content = `${todo.trimEnd()}\n- [ ] ${title}\n${lines.map((l) => `  ${l}`).join('\n')}\n`
    const added = parseTodo(content).at(-1)
    if (!added) throw new Error('Non riesco ad aggiungere il task a TODO.md.')
    await writeRootDoc(folder, 'TODO', content, null)
    await addBugs(folder, [{ description: lines.join(' ').slice(0, 500), file: '', severity: 'alta' }])
    return change(folder, id, (s) => {
      const { ENDING: _e, TESTING: _t, ...docs } = s.docs
      const { ENDING: _de, TESTING: _dt, CLAUDE: _dc, README: _dr, ...drafts } = s.drafts
      const last = Math.max(0, ...s.tasks.map((t) => Number(t.id.replace(/\D/g, '')) || 0))
      return {
        ...s,
        step: 'execution' as const,
        phase: 'idle' as const,
        drafts,
        docs: { ...docs, TODO: { hash: fingerprint(content), approvedAt: new Date().toISOString() } },
        tasks: [...s.tasks, { ...added, id: `t${last + 1}` }],
        closing: { validatedAt: null, docs: {}, base: {} },
      }
    })
  })

/** «Non aggiornare» CLAUDE.md o README.md: la proposta si scarta. */
export const skipDoc = (input: unknown, id: unknown, name: unknown) =>
  inClosing(input, id, (folder) => {
    if (name !== 'CLAUDE' && name !== 'README') throw new Error('Richiesta non valida.')
    return change(folder, id, (s) => {
      const { [name]: _, ...drafts } = s.drafts
      const { [name]: __, ...base } = s.closing.base
      return { ...s, drafts, closing: { ...s.closing, base, docs: { ...s.closing.docs, [name]: 'skipped' } } }
    })
  })

/** Chiude il planning: la sessione va in archivio e i .md scelti si tolgono dalla cartella (con copia). */
export async function finish(input: unknown, id: unknown, removeDocs: unknown): Promise<void> {
  const folder = await inClosing(input, id, async (folder, session) => {
    if (!approved(session) || !session.closing.validatedAt)
      throw new Error('Prima approva ENDING.md e TESTING.md e conferma i test.')
    for (const name of parseDocList(removeDocs)) await removeRootDoc(folder, name)
    await change(folder, id, (s) => ({ ...s, phase: 'completed' }))
    return folder
  })
  await discardSession(folder)
}
