import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  callTool: vi.fn(),
  create: vi.fn(),
  recordUsage: vi.fn(),
  listGitRepos: vi.fn(),
  runGitOk: vi.fn(),
  model: 'claude-test-settings',
  engine: '',
}))

vi.mock('../src/main/services/ai', () => ({
  callTool: h.callTool,
  client: async () => ({
    anthropic: { messages: { create: h.create } },
    model: h.model,
    userSystem: '',
  }),
  explain: (e: unknown) => (e instanceof Error ? e : new Error(String(e))),
}))
vi.mock('../src/main/services/ai-engine-call', () => ({
  callToolWith: (engine: string, ...rest: unknown[]) => {
    h.engine = engine
    return h.callTool(...rest)
  },
}))
vi.mock('../src/main/services/ai-usage', () => ({ recordUsage: h.recordUsage }))
vi.mock('../src/main/services/app-config', () => ({
  getStorage: () => ({ listGitRepos: h.listGitRepos }),
}))
vi.mock('../src/main/services/git-run', () => ({ runGitOk: h.runGitOk }))

import {
  promptAnswer,
  promptCheck,
  promptContext,
  promptGenerate,
  promptImprove,
  promptRegenerate,
  promptRun,
} from '../src/main/services/prompt-ai'

beforeEach(() => {
  h.callTool.mockReset()
  h.create.mockReset()
  h.recordUsage.mockReset()
  h.listGitRepos.mockReset()
  h.runGitOk.mockReset()
})

describe('generatore', () => {
  it('restituisce domande quando servono', async () => {
    h.callTool.mockResolvedValue({ input: { questions: ['Quale linguaggio?'] }, model: h.model })
    const step = await promptGenerate({ kind: 'review', goal: 'revisione di una PR' })
    expect(step).toEqual({ kind: 'questions', questions: ['Quale linguaggio?'] })
    expect(h.callTool.mock.calls[0][2].name).toBe('submit_prompt_questions')
  })

  it('crea direttamente il prompt se non servono domande', async () => {
    h.callTool.mockResolvedValueOnce({ input: { questions: [] }, model: h.model }).mockResolvedValueOnce({
      input: { title: 'Revisione', text: '<ruolo>x</ruolo> {{file}}', variables: ['file'] },
      model: h.model,
    })
    const step = await promptGenerate({ kind: 'review', goal: 'revisione' })
    expect(step).toMatchObject({ kind: 'draft', title: 'Revisione', variables: ['file'] })
  })

  it('con le risposte produce la bozza finale', async () => {
    h.callTool.mockResolvedValue({ input: { title: 'T', text: 'testo', variables: [] }, model: h.model })
    await promptAnswer({
      kind: 'email',
      goal: 'sollecito',
      questions: ['A chi?'],
      answers: ['al cliente'],
    })
    expect(h.callTool.mock.calls[0][1]).toContain('al cliente')
  })

  it('rifiuta un obiettivo vuoto e un tipo non valido', async () => {
    await expect(promptGenerate({ kind: 'review', goal: '  ' })).rejects.toThrow('Descrivi')
    await expect(promptGenerate({ kind: 'nope', goal: 'x' })).rejects.toThrow('Tipo di prompt')
  })

  it('il miglioramento passa dal tool dedicato', async () => {
    h.callTool.mockResolvedValue({ input: { text: 'nuovo {{a}}', variables: ['a'] }, model: h.model })
    const out = await promptImprove({ text: 'vecchio {{a}}', feedback: 'più breve' })
    expect(out).toEqual({ text: 'nuovo {{a}}', variables: ['a'] })
    expect(h.callTool.mock.calls[0][2].name).toBe('submit_prompt_improve')
  })
})

describe('prova sul posto', () => {
  it('usa il modello delle impostazioni e registra il consumo come prompt', async () => {
    h.create.mockResolvedValue({
      content: [{ type: 'text', text: 'risposta' }],
      stop_reason: 'end_turn',
      usage: { input_tokens: 12, output_tokens: 7 },
    })
    const out = await promptRun({ text: 'ciao' })
    expect(h.create.mock.calls[0][0].model).toBe(h.model)
    expect(h.recordUsage).toHaveBeenCalledWith('prompt', h.model, { input_tokens: 12, output_tokens: 7 })
    expect(out).toMatchObject({ text: 'risposta', inputTokens: 12, outputTokens: 7, model: h.model })
  })

  it('una risposta troncata è un errore', async () => {
    h.create.mockResolvedValue({
      content: [{ type: 'text', text: 'parziale' }],
      stop_reason: 'max_tokens',
      usage: { input_tokens: 1, output_tokens: 1 },
    })
    await expect(promptRun({ text: 'x' })).rejects.toThrow('Risposta troncata')
  })
})

describe('contesto da repo', () => {
  it('non invia nulla di una repo marcata come bloccata', async () => {
    h.listGitRepos.mockResolvedValue([{ id: 'r1', path: 'C:/x', aiBlocked: true, aiExclude: [] }])
    await expect(promptContext({ source: 'diff', repoId: 'r1' })).rejects.toThrow('Non inviare')
    expect(h.runGitOk).not.toHaveBeenCalled()
  })

  it('esclude file con segreti e oscura i dati personali', async () => {
    h.listGitRepos.mockResolvedValue([{ id: 'r2', path: 'C:/y', aiBlocked: false, aiExclude: [] }])
    h.runGitOk.mockResolvedValue({
      stdout: [
        'diff --git a/a.ts b/a.ts',
        '--- a/a.ts',
        '+++ b/a.ts',
        '@@ -0,0 +1 @@',
        '+const x = "ciao"',
        'diff --git a/.env b/.env',
        '--- a/.env',
        '+++ b/.env',
        '@@ -0,0 +1 @@',
        '+TOKEN=abc',
      ].join('\n'),
    })
    const out = await promptContext({ source: 'diff', repoId: 'r2' })
    expect(out.excluded.some((e) => e.startsWith('.env'))).toBe(true)
    expect(out.text).toContain('const x')
    expect(out.text).not.toContain('TOKEN=abc')
  })

  it('testo di un proprio dato: oscurato e tagliato', async () => {
    const out = await promptContext({
      source: 'note',
      text: 'Mail di mario.rossi@example.com per il progetto',
    })
    expect(out.text).not.toContain('mario.rossi@example.com')
    expect(out.excluded).toEqual([])
  })
})

describe('controllo e rigenerazione', () => {
  it('il controllo usa il motore scelto e normalizza la risposta', async () => {
    h.callTool.mockResolvedValue({
      input: {
        score: 14,
        summary: 'Manca il formato.',
        items: [
          { level: 'alta', problem: 'Nessun formato', suggestion: 'Aggiungi <formato_uscita>' },
          { level: 'boh', problem: 'x', suggestion: 'y' },
          { level: 'bassa', problem: '', suggestion: 'vuoto' },
        ],
      },
      model: h.model,
    })
    const out = await promptCheck({ kind: 'review', text: 'Rivedi {{file}}', engine: 'claude-code' })
    expect(h.engine).toBe('claude-code')
    expect(h.callTool.mock.calls[0][2].name).toBe('submit_prompt_check')
    expect(out.score).toBe(10)
    expect(out.items).toHaveLength(2)
    expect(out.items[1].level).toBe('media')
  })

  it('motore sconosciuto = API; prompt vuoto rifiutato', async () => {
    await expect(promptCheck({ kind: 'review', text: '  ' })).rejects.toThrow('vuoto')
    h.callTool.mockResolvedValue({ input: { score: 7, summary: 'Ok', items: [] }, model: h.model })
    await promptCheck({ kind: 'review', text: 'x', engine: 'altro' })
    expect(h.engine).toBe('api')
  })

  it('la rigenerazione passa i consigli e restituisce la proposta', async () => {
    h.callTool.mockResolvedValue({
      input: { text: '<compito>{{file}}</compito>', variables: ['file'] },
      model: h.model,
    })
    const out = await promptRegenerate({
      kind: 'review',
      text: 'Rivedi {{file}}',
      advice: ['Aggiungi il formato'],
    })
    expect(out.variables).toEqual(['file'])
    expect(h.callTool.mock.calls[0][1]).toContain('Aggiungi il formato')
  })
})
