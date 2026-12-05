/** Strutture obbligatorie dei file Markdown del Planning e lettura di dubbi e task. Codice puro. */
import type { DocName, PlanningTask, Question, TaskStatus } from './types'

export const DOUBTS = 'Dubbi e Domande per l’utente'

export const DOC_SECTIONS: Partial<Record<DocName, string[]>> = {
  PLAN: [
    'Riepilogo requisito',
    'File/Codice esistente da modificare',
    'Nuovo codice/componenti da creare',
    'Nuovi pacchetti npm da installare',
    'Punti di attenzione e rischi',
    DOUBTS,
  ],
  CLAUDE: [
    'Architettura della repository',
    'Stack tecnologico',
    'Comandi CLI',
    'Punti critici',
    'Convenzioni di codice e best practice',
  ],
  README: ['Presentazione del progetto', 'Funzionalità principali', 'Installazione e avvio'],
  ENDING: ['Changelog', 'File creati e modificati', 'Note di rilascio'],
  TESTING: ['Preparazione', 'Passi di test'],
}

const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[*_`#]/g, '')
    .replace(/^\d+[.)]\s*/, '')
    .trim()

const headings = (markdown: string): string[] =>
  markdown
    .replace(/^```[\s\S]*?^```/gm, '')
    .split('\n')
    .map((l) => /^#{2,3}\s+(.*)$/.exec(l.trim())?.[1])
    .filter((h): h is string => !!h)
    .map(plain)

export const TODO_LEGEND =
  'Legenda: `[ ]` Da fare · `[~]` In esecuzione · `[X]` Terminato · `[#]` Richiede azione utente'

const MARK: Record<TaskStatus, string> = { todo: ' ', running: '~', done: 'X', manual: '#' }
const STATUS: Record<string, TaskStatus> = {
  ' ': 'todo',
  '~': 'running',
  x: 'done',
  X: 'done',
  '#': 'manual',
}
const TASK_LINE = /^\s{0,1}(?:[-*]|\d+\.)\s+\[([ xX~#])\]\s+(.+)$/

/** I task di TODO.md, in ordine; le righe rientrate sotto a un task ne sono le note. */
export function parseTodo(markdown: string): PlanningTask[] {
  const tasks: PlanningTask[] = []
  let current: PlanningTask | null = null
  for (const line of markdown.replace(/\r\n?/g, '\n').split('\n')) {
    const m = TASK_LINE.exec(line)
    if (m) {
      current = {
        id: `t${tasks.length + 1}`,
        title: (m[2] as string).trim().slice(0, 500),
        status: STATUS[m[1] as string] ?? 'todo',
        files: [],
        note: '',
        result: '',
        checks: [],
      }
      tasks.push(current)
    } else if (current && /^\s{2,}\S/.test(line)) {
      current.note = `${current.note}${current.note ? '\n' : ''}${line.trim()}`
    } else if (line.trim()) current = null
  }
  return tasks
}

/** Un TODO appena scritto: legenda in testa e tutti i task da fare. */
export function freshTodo(markdown: string): string {
  const body = markdown
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((l) => !/^\s*(>\s*)?\**legenda\b/i.test(l))
    .map((l) => (TASK_LINE.test(l) ? l.replace(/\[[ xX~#]\]/, `[${MARK.todo}]`) : l))
    .join('\n')
    .trim()
  const lines = body.split('\n')
  const title = lines[0]?.startsWith('# ') ? (lines.shift() as string) : '# TODO'
  return `${title}\n\n${TODO_LEGEND}\n\n${lines.join('\n').trim()}\n`
}

/** Cosa manca perché il documento rispetti la struttura richiesta; elenco vuoto se è a posto. */
export function docProblems(name: DocName, markdown: string): string[] {
  if (!markdown.trim()) return ['Il documento è vuoto.']
  const found = headings(markdown)
  const missing = (DOC_SECTIONS[name] ?? [])
    .filter((s) => !found.some((h) => h.startsWith(plain(s))))
    .map((s) => `Manca la sezione «${s}».`)
  if (name === 'TODO') {
    if (!parseTodo(markdown).length) missing.push('Non ci sono task nel formato «- [ ] titolo».')
    if (!/legenda/i.test(markdown)) missing.push('Manca la legenda in testa.')
  }
  if (name === 'TESTING' && !/^\s*\d+[.)]\s+\S/m.test(markdown))
    missing.push('I passi di test vanno numerati (1., 2., …).')
  return missing
}

/** Sostituisce il contenuto di una sezione «##»; se non c'è la aggiunge in fondo. */
export function withSection(markdown: string, name: string, body: string): string {
  const lines = split(markdown)
  const heading = lines.findIndex((l) => /^##\s/.test(l) && plain(l).startsWith(plain(name)))
  if (heading < 0) return `${markdown.trimEnd()}\n\n## ${name}\n\n${body}\n`
  const next = lines.findIndex((l, i) => i > heading && /^#{1,2}\s/.test(l))
  const rest = next < 0 ? [] : lines.slice(next)
  return `${[...lines.slice(0, heading + 1), '', body, '', ...rest].join('\n').trimEnd()}\n`
}

export const MAX_CLARIFICATIONS = 100

/** Righe della sezione dubbi: dopo il titolo, fino al titolo successivo. Null se la sezione non c'è. */
function doubtsRange(lines: string[]): { start: number; end: number } | null {
  const heading = lines.findIndex((l) => /^#{2,3}\s/.test(l) && plain(l).startsWith(plain(DOUBTS)))
  if (heading < 0) return null
  const next = lines.findIndex((l, i) => i > heading && /^#{1,3}\s/.test(l))
  return { start: heading + 1, end: next < 0 ? lines.length : next }
}

/** Le voci di elenco, ognuna con le sue righe rientrate; il resto delle righe resta a sé. */
function listItems(lines: string[]): { text: string | null; lines: string[] }[] {
  const out: { text: string | null; lines: string[] }[] = []
  for (const line of lines) {
    const item = /^(?:[-*]|\d+[.)])\s+(.*)$/.exec(line)
    const last = out.at(-1)
    if (item) out.push({ text: (item[1] as string).trim(), lines: [line] })
    else if (last && last.text !== null && /^\s{2,}\S/.test(line)) {
      last.text += ` ${line.trim()}`
      last.lines.push(line)
    } else out.push({ text: null, lines: [line] })
  }
  return out
}

const split = (markdown: string) => markdown.replace(/\r\n?/g, '\n').split('\n')
const isNoDoubt = (q: string) => /^nessun[oa]?\b.{0,40}$/i.test(q.replace(/[*_.]/g, ''))

/** Le domande della sezione dubbi di PLAN.md: una per voce di elenco. */
export function parseQuestions(markdown: string): string[] {
  const lines = split(markdown)
  const range = doubtsRange(lines)
  if (!range) return []
  return listItems(lines.slice(range.start, range.end))
    .map((i) => i.text)
    .filter((q): q is string => !!q && !isNoDoubt(q))
}

/** Domande della nuova bozza, con le risposte già date alle stesse domande (vince l'ultima). */
export function mergeQuestions(markdown: string, previous: { text: string; answer: string }[]): Question[] {
  const answers = new Map(previous.filter((q) => q.answer.trim()).map((q) => [plain(q.text), q.answer]))
  return parseQuestions(markdown).map((text, i) => ({
    id: `q${i + 1}`,
    text,
    answer: answers.get(plain(text)) ?? '',
  }))
}

export const sameQuestion = (a: string, b: string): boolean => plain(a) === plain(b)

/** Aggiunge o aggiorna nella memoria le domande che hanno una risposta. */
export function remember(memory: Question[], questions: Question[]): Question[] {
  const out = memory.map((m) => ({ ...m }))
  let last = Math.max(0, ...out.map((m) => Number(m.id.slice(1)) || 0))
  for (const q of questions) {
    if (!q.answer.trim()) continue
    const known = out.find((m) => sameQuestion(m.text, q.text))
    if (known) known.answer = q.answer
    else out.push({ id: `c${++last}`, text: q.text, answer: q.answer })
  }
  return out.slice(-MAX_CLARIFICATIONS)
}

/** Il piano senza la sezione dei dubbi: così, riscrivendolo, il modello non la ricopia. */
export function withoutDoubts(markdown: string): string {
  const lines = split(markdown)
  const range = doubtsRange(lines)
  if (!range) return markdown
  lines.splice(range.start - 1, range.end - range.start + 1)
  return lines.join('\n')
}

/** Toglie dai dubbi di un piano appena scritto le domande che hanno già una risposta. */
export function dropAnswered(markdown: string, memory: Question[]): string {
  const lines = split(markdown)
  const range = doubtsRange(lines)
  if (!range) return markdown
  const answered = (q: string) => memory.some((m) => m.answer.trim() && sameQuestion(m.text, q))
  const items = listItems(lines.slice(range.start, range.end))
  const kept = items.filter((i) => i.text === null || !answered(i.text))
  if (kept.length === items.length) return markdown
  const body = kept.flatMap((i) => i.lines)
  if (!kept.some((i) => i.text !== null)) body.splice(0, body.length, 'Nessun dubbio.', '')
  lines.splice(range.start, range.end - range.start, ...body)
  return lines.join('\n')
}
