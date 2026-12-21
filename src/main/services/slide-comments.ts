import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { isMarkdownName } from '@shared/repo-docs'
import {
  SLIDE_AUTHOR_MAX,
  SLIDE_COMMENT_MAX,
  type SlideComment,
  type SlideCommentInput,
} from '@shared/slides'
import { app } from 'electron'

/** Commenti di tutte le presentazioni, in un solo file: chiave = cartella + file. */
type CommentStore = Record<string, SlideComment[]>

const storeFile = () => path.join(app.getPath('userData'), 'slide-comments.json')

function keyOf(root: string, rel: string): string {
  if (!path.isAbsolute(root)) throw new Error('Cartella non valida.')
  if (!isMarkdownName(rel) || rel.split(/[\\/]/).includes('..')) throw new Error('File non valido.')
  return `${path.resolve(root)}\u0000${rel}`
}

async function readStore(): Promise<CommentStore> {
  const raw = await fs.readFile(storeFile(), 'utf8').catch(() => '')
  if (!raw) return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as CommentStore) : {}
  } catch {
    // Un file rovinato non deve bloccare la sezione: si riparte vuoti, senza cancellare il file.
    return {}
  }
}

/** Le modifiche passano una alla volta: leggere, cambiare e riscrivere non devono intrecciarsi. */
let queue: Promise<unknown> = Promise.resolve()
function serial<T>(job: () => Promise<T>): Promise<T> {
  const next = queue.then(job, job)
  queue = next.catch(() => undefined)
  return next
}

async function writeStore(store: CommentStore): Promise<void> {
  const file = storeFile()
  const tmp = `${file}.tmp`
  await fs.writeFile(tmp, JSON.stringify(store, null, 2), 'utf8')
  await fs.rename(tmp, file)
}

/** Commenti della presentazione, dalla slide più vecchia alla più recente. */
export async function listSlideComments(root: string, rel: string): Promise<SlideComment[]> {
  const store = await readStore()
  return store[keyOf(root, rel)] ?? []
}

/** Aggiunge un commento a una slide e restituisce l'elenco aggiornato. */
export async function addSlideComment(
  root: string,
  rel: string,
  input: SlideCommentInput,
): Promise<SlideComment[]> {
  const text = typeof input.text === 'string' ? input.text.trim() : ''
  const author = typeof input.author === 'string' ? input.author.trim().slice(0, SLIDE_AUTHOR_MAX) : ''
  if (!text) throw new Error('Il commento è vuoto.')
  if (text.length > SLIDE_COMMENT_MAX)
    throw new Error(`Commento troppo lungo (massimo ${SLIDE_COMMENT_MAX} caratteri).`)
  if (!Number.isInteger(input.slide) || input.slide < 0) throw new Error('Slide non valida.')

  return serial(async () => {
    const store = await readStore()
    const key = keyOf(root, rel)
    const list = store[key] ?? []
    list.push({
      id: randomUUID(),
      slide: input.slide,
      text,
      author,
      createdAt: new Date().toISOString(),
      resolved: false,
    })
    store[key] = list
    await writeStore(store)
    return list
  })
}

/** Segna un commento come risolto/aperto oppure lo elimina (con `remove`). */
export async function updateSlideComment(
  root: string,
  rel: string,
  id: string,
  change: { resolved: boolean } | 'remove',
): Promise<SlideComment[]> {
  return serial(async () => {
    const store = await readStore()
    const key = keyOf(root, rel)
    const list = store[key] ?? []
    const index = list.findIndex((c) => c.id === id)
    if (index === -1) throw new Error('Commento non trovato.')
    if (change === 'remove') list.splice(index, 1)
    else {
      const found = list[index]
      if (found) list[index] = { ...found, resolved: change.resolved }
    }
    store[key] = list
    await writeStore(store)
    return list
  })
}
