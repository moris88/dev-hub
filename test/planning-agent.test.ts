import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  docProblems,
  dropAnswered,
  freshTodo,
  mergeQuestions,
  parseQuestions,
  parseTodo,
} from '@shared/planning/docs'
import type { PlanningProgress } from '@shared/planning/types'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../src/main/services/app-notify', () => ({ notifyApp: () => {} }))

const ai = vi.hoisted(() => ({
  prompts: [] as string[],
  tools: {} as Record<string, unknown>,
  text: '',
  stop: 'end_turn',
  hang: false,
}))
vi.mock('../src/main/services/app-config', () => ({
  getStorage: () => ({ listGitRepos: async () => [] }),
}))
vi.mock('../src/main/services/ai-usage', () => ({ recordUsage: vi.fn() }))
vi.mock('../src/main/services/ai', () => ({
  explain: (e: unknown) => e,
  callTool: async (_system: string, prompt: string, tool: { name: string }) => {
    ai.prompts.push(prompt)
    if (ai.hang) await new Promise(() => {})
    return { input: ai.tools[tool.name], model: 'm' }
  },
  client: async () => ({
    model: 'm',
    userSystem: '',
    anthropic: {
      messages: {
        stream: (body: { messages: { content: string }[] }) => {
          ai.prompts.push(body.messages[0]?.content ?? '')
          let listener: (t: string) => void = () => {}
          return {
            on: (_e: string, l: (t: string) => void) => {
              listener = l
            },
            finalMessage: async () => {
              listener(ai.text)
              return { content: [{ type: 'text', text: ai.text }], stop_reason: ai.stop, usage: {} }
            },
          }
        },
      },
    },
  }),
}))

import { generate } from '../src/main/services/planning/agent'
import { adoptDoc, approveDoc, saveAnswers, saveDraft } from '../src/main/services/planning/documents'
import { cancelRun } from '../src/main/services/planning/runs'
import * as planning from '../src/main/services/planning/session'

const PLAN = `# Piano
## Riepilogo requisito
x
## File/Codice esistente da modificare
x
## Nuovo codice/componenti da creare
x
## Nuovi pacchetti npm da installare
Nessuno
## Punti di attenzione e rischi
x
## Dubbi e Domande per l’utente
- Quale formato di data?
- Serve il filtro
  anche per ora?
`

describe('Planning: documenti', () => {
  it('legge e azzera i task del TODO', () => {
    const md = freshTodo('# TODO\n\n- [X] primo\n  file: a.ts\n- [#] secondo (manuale)\n')
    expect(md).toContain('Legenda:')
    expect(parseTodo(md)).toMatchObject([
      { title: 'primo', status: 'todo', note: 'file: a.ts' },
      { title: 'secondo (manuale)', status: 'todo' },
    ])
    expect(docProblems('TODO', md)).toEqual([])
    expect(freshTodo(md)).toBe(md)
  })

  it('controlla le sezioni e conserva le risposte ai dubbi', () => {
    expect(docProblems('PLAN', PLAN)).toEqual([])
    expect(docProblems('PLAN', '# P\n## Riepilogo requisito')).toHaveLength(5)
    expect(parseQuestions(PLAN)).toEqual(['Quale formato di data?', 'Serve il filtro anche per ora?'])
    expect(mergeQuestions(PLAN, [{ text: 'Quale formato di data?', answer: 'ISO' }])[0]?.answer).toBe('ISO')
    expect(parseQuestions('## Dubbi e Domande per l’utente\n- Nessun dubbio.')).toEqual([])
  })
})

describe('Planning: AI e salvataggio', () => {
  let tmp = ''
  let dir = ''
  const progress: PlanningProgress[] = []
  const send = (p: PlanningProgress) => progress.push(p)
  let planDir = ''
  let id = ''
  /** I documenti del planning stanno nella sua cartella (`planning/<nome>`), CLAUDE.md e README.md nella radice. */
  const at = async (name: string) => {
    const s = await planning.readSession(dir, id).catch(() => null)
    if (s) planDir = s.dir
    return /^(PLAN|TODO|BUGS|ENDING|TESTING)\.md$/.test(name)
      ? path.join(dir, planDir, name)
      : path.join(dir, name)
  }
  const read = async (name: string) => fs.readFile(await at(name), 'utf-8')

  beforeAll(async () => {
    tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-plan-ai-')))
  })
  afterAll(async () => {
    await fs.rm(tmp, { recursive: true, force: true })
  })
  beforeEach(async () => {
    dir = path.join(tmp, 'app')
    await fs.rm(dir, { recursive: true, force: true })
    await fs.mkdir(path.join(dir, 'src'), { recursive: true })
    await fs.writeFile(path.join(dir, 'README.md'), '# App')
    await fs.writeFile(path.join(dir, 'src/a.ts'), 'export const a = 1')
    await fs.writeFile(path.join(dir, '.env'), 'X=riservato')
    await fs.writeFile(path.join(dir, 'src/k.ts'), `const k = '${'sk-ant-'}api03-${'a1B2'.repeat(12)}'`)
    Object.assign(ai, { prompts: [], text: PLAN, stop: 'end_turn', hang: false })
    ai.tools = {
      select_planning_files: { paths: ['src/a.ts', 'src/k.ts', '.env', '../fuori'] },
      submit_survey: { feasibility: 'Si può fare', strengths: ['ordine'], risks: [], impacts: [] },
    }
    progress.length = 0
  })

  /** Il passo Contesto lo scrive l'app: qui basta che il file risulti pronto. */
  const contextReady = async (sid: string) => {
    await planning.change(dir, sid, (s) => ({
      ...s,
      contextAt: '2026-12-22T10:00:00.000Z',
      contextDoc: '# Progetto',
    }))
    await planning.advance(dir, sid)
  }

  async function ready(scenario: 'create' | 'modify', text = 'filtro per data') {
    const s = await planning.startSession(dir, scenario)
    id = s.id
    await contextReady(s.id)
    await planning.saveRequirements(dir, s.id, { functional: text, nonFunctional: '', extra: '' })
    return planning.advance(dir, s.id)
  }

  it('fa il sopralluogo senza leggere file riservati o con segreti', async () => {
    const s = await ready('modify')
    const out = await generate(dir, s.id, { runId: 'r1', kind: 'survey' }, send)
    expect(out.session.survey).toMatchObject({ feasibility: 'Si può fare', approved: false })
    expect(out.session.context.read).toEqual(['README.md', 'src/a.ts'])
    expect(out.session.context.omitted).toEqual([{ path: 'src/k.ts', reason: 'possibile segreto' }])
    expect(ai.prompts.join('')).not.toContain('riservato')
    expect(ai.prompts.join('')).not.toContain('a1B2a1B2')
    expect((await planning.advance(dir, s.id)).step).toBe('plan')
  })

  it('scrive PLAN e TODO solo dopo l’approvazione, senza sostituire file in silenzio', async () => {
    const s = await ready('create')
    const out = await generate(dir, s.id, { runId: 'r2', kind: 'PLAN' }, send)
    expect(out.warnings).toEqual([])
    expect(out.session.questions).toHaveLength(2)
    expect(progress.some((p) => p.type === 'text')).toBe(true)
    await expect(read('PLAN.md')).rejects.toThrow()
    await saveAnswers(dir, s.id, [{ id: 'q1', answer: 'ISO' }])

    await fs.writeFile(await at('PLAN.md'), 'mio')
    expect((await approveDoc(dir, s.id, 'PLAN', false)).exists).toBe(true)
    expect(await read('PLAN.md')).toBe('mio')
    const ok = await approveDoc(dir, s.id, 'PLAN', true)
    expect(ok.session.step).toBe('todo')
    expect(await read('PLAN.md')).toContain('Riepilogo requisito')
    const archive = path.join(dir, '.devhub/planning/archive/docs')
    const [copy] = await fs.readdir(archive)
    expect(await fs.readFile(path.join(archive, copy as string), 'utf-8')).toBe('mio')

    // il TODO parte dal file su disco, modifiche a mano comprese
    await fs.appendFile(await at('PLAN.md'), '\nNOTA-A-MANO\n')
    ai.text = '# TODO\n\n- [X] aggiungi il filtro\n'
    ai.stop = 'max_tokens'
    const todo = await generate(dir, s.id, { runId: 'r3', kind: 'TODO' }, send)
    expect(ai.prompts.at(-1)).toContain('NOTA-A-MANO')
    expect(todo.warnings.join(' ')).toMatch(/troncata/)
    const done = await approveDoc(dir, s.id, 'TODO', false)
    expect(done.session).toMatchObject({ step: 'execution', tasks: [{ status: 'todo' }] })
    expect(await read('TODO.md')).toContain('- [ ] aggiungi il filtro')
    await expect(saveDraft(dir, s.id, 'PLAN', 'x')).rejects.toThrow(/in questo passo/)
  })

  it('ricorda le risposte tra un piano rigenerato e l’altro', async () => {
    const s = await ready('create')
    await generate(dir, s.id, { runId: 'm1', kind: 'PLAN' }, send)
    await saveAnswers(dir, s.id, [{ id: 'q1', answer: 'ISO' }])
    // il nuovo piano non riporta più le domande: le risposte non si perdono
    ai.text = PLAN.replace(/- Quale[\s\S]*$/, '- Serve la paginazione?\n')
    const second = await generate(dir, s.id, { runId: 'm2', kind: 'PLAN' }, send)
    expect(ai.prompts.at(-1)).toContain('R: ISO')
    expect(ai.prompts.at(-1)).not.toContain('## Dubbi')
    await saveAnswers(dir, s.id, [{ id: second.session.questions[0]?.id ?? '', answer: 'sì' }])
    // il modello richiede due domande già risposte: vengono tolte
    ai.text = PLAN.replace('- Serve il filtro', '- Serve la paginazione?\n- Serve il filtro')
    const third = await generate(dir, s.id, { runId: 'm3', kind: 'PLAN' }, send)
    expect(ai.prompts.at(-1)).toContain('R: ISO')
    expect(ai.prompts.at(-1)).toContain('R: sì')
    expect(third.session.questions.map((q) => q.text)).toEqual(['Serve il filtro anche per ora?'])
    expect(third.session.drafts.PLAN).not.toContain('Quale formato')
    expect(third.session.clarifications.map((q) => q.answer)).toEqual(['ISO', 'sì'])
    // correggere e dimenticare
    const [first, other] = third.session.clarifications
    const fixed = await saveAnswers(dir, s.id, [
      { id: first?.id ?? '', answer: 'gg/mm/aaaa' },
      { id: other?.id ?? '', answer: '' },
    ])
    expect(fixed.clarifications.map((q) => q.answer)).toEqual(['gg/mm/aaaa'])
  })

  it('dice «Nessun dubbio» se restano solo domande già risposte', () => {
    const memory = parseQuestions(PLAN).map((text, i) => ({ id: `c${i + 1}`, text, answer: 'ok' }))
    const out = dropAnswered(PLAN, memory)
    expect(out).toContain('Nessun dubbio.')
    expect(parseQuestions(out)).toEqual([])
    expect(docProblems('PLAN', out)).toEqual([])
  })

  it('non approva un documento senza la struttura richiesta e non segue i link', async () => {
    const s = await ready('create')
    await saveDraft(dir, s.id, 'PLAN', '# solo titolo')
    await expect(approveDoc(dir, s.id, 'PLAN', true)).rejects.toThrow(/Manca la sezione/)
    if (process.platform === 'win32') return
    const outside = path.join(tmp, 'altro.md')
    await fs.writeFile(outside, PLAN)
    await fs.symlink(outside, await at('PLAN.md'))
    await expect(adoptDoc(dir, s.id, 'PLAN')).rejects.toThrow(/non è un file normale/)
    await saveDraft(dir, s.id, 'PLAN', `${PLAN}x`)
    await expect(approveDoc(dir, s.id, 'PLAN', true)).rejects.toThrow(/non è un file normale/)
    expect(await fs.readFile(outside, 'utf-8')).toBe(PLAN)
  })

  it('non invia requisiti con segreti e si può interrompere', async () => {
    const s = await ready('create', `usa ${'sk-ant-'}api03-${'z9Y8'.repeat(12)}`)
    await expect(generate(dir, s.id, { runId: 'r4', kind: 'PLAN' }, send)).rejects.toThrow(/segreto/)
    expect(ai.prompts).toEqual([])
    const clean = await planning.startSession(dir, 'create')
    await contextReady(clean.id)
    await planning.saveRequirements(dir, clean.id, { functional: 'x', nonFunctional: '', extra: '' })
    await planning.advance(dir, clean.id)
    ai.hang = true
    const run = generate(dir, clean.id, { runId: 'r5', kind: 'PLAN' }, send)
    await vi.waitFor(() => expect(ai.prompts.length).toBe(1))
    await expect(generate(dir, clean.id, { runId: 'r6', kind: 'PLAN' }, send)).rejects.toThrow(/in corso/)
    cancelRun('r5')
    await expect(run).rejects.toThrow(/interrotta/)
    expect((await planning.inspectFolder(dir)).sessions[0]?.drafts).toEqual({})
  })
})
