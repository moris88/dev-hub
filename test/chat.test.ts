import { describe, expect, it } from 'vitest'
import {
  ALL_SOURCES,
  applyClear,
  applyCompact,
  buildDataContext,
  CHAT_SYSTEM,
  type ChatFile,
  chatTitle,
  chatUsage,
  conversationOf,
  emptyChat,
  estimateTokens,
  groupCounts,
  normalizePicks,
  normalizeSources,
  parseSlashCommand,
  pickableItems,
  transcript,
} from '../src/shared/chat'
import { newDoc, newEmail, newNote, newProject, newSprint, newTask } from '../src/shared/factories'

const NOW = new Date('2026-12-03T10:00:00Z')

describe('parseSlashCommand', () => {
  it('riconosce i comandi', () => {
    expect(parseSlashCommand('/clear')).toEqual({ name: 'clear', args: '' })
    expect(parseSlashCommand('  /COMPACT tieni le scadenze ')).toEqual({
      name: 'compact',
      args: 'tieni le scadenze',
    })
    expect(parseSlashCommand('/help')?.name).toBe('help')
    expect(parseSlashCommand('/fork')).toEqual({ name: 'fork', args: '' })
    expect(parseSlashCommand('/task Fare   cose')).toEqual({ name: 'task', args: 'Fare   cose' })
    expect(parseSlashCommand('/rename Nuovo')?.name).toBe('rename')
    expect(parseSlashCommand('/boh')?.name).toBe('unknown')
    expect(parseSlashCommand('/boh')?.name).toBe('unknown')
  })
  it('ignora il testo normale', () => {
    expect(parseSlashCommand('quanti task ho?')).toBeNull()
    expect(parseSlashCommand('guarda /clear')).toBeNull()
  })
})

describe('contesto dati', () => {
  const project = { ...newProject(), name: 'Alfa' }
  const t = {
    ...newTask(),
    title: 'Scrivere API',
    projectId: project.id,
    dueDate: '2026-12-05',
    description: 'Endpoint ordini',
  }
  const done = { ...newTask(), title: 'Vecchio', completed: true, status: 'done' as const }
  const gone = { ...newTask(), title: 'Cestinato', deletedAt: '2026-12-01T00:00:00Z' }
  const note = { ...newNote(), title: 'Idea', content: 'Provare Playwright' }
  const data = {
    projects: [project],
    sprints: [],
    tasks: [t, done, gone],
    notes: [note],
    documents: [],
    estimates: [],
  }

  it('include progetti, task e note ed esclude il cestino', () => {
    const text = buildDataContext(data, NOW)
    expect(text).toContain('Data odierna: 2026-12-03')
    expect(text).toContain('Alfa')
    expect(text).toContain('Scrivere API')
    expect(text).toContain('scadenza 2026-12-05')
    expect(text).toContain('progetto "Alfa"')
    expect(text).toContain('Provare Playwright')
    expect(text).not.toContain('Cestinato')
  })
  it('separa task aperti e completati', () => {
    const text = buildDataContext(data, NOW)
    expect(text.indexOf('Task aperti (1)')).toBeLessThan(text.indexOf('Vecchio'))
  })
  it('riduce i dettagli quando supera il limite', () => {
    const many = Array.from({ length: 200 }, (_, i) => ({
      ...newTask(),
      title: `Task ${i}`,
      description: 'x'.repeat(500),
    }))
    const big = { ...data, tasks: many }
    const full = buildDataContext(big, NOW, 10_000_000)
    const reduced = buildDataContext(big, NOW, 30_000)
    expect(reduced.length).toBeLessThanOrEqual(30_000 + 40)
    expect(reduced.length).toBeLessThan(full.length)
  })
  it("include i documenti dell'utente e ignora quelli nel cestino", () => {
    const d = { ...newDoc(), title: 'Guida deploy', content: 'Usare pnpm build', tags: ['ops'] }
    const trashed = { ...newDoc(), title: 'Segreto cestinato', deletedAt: '2026-12-01T00:00:00Z' }
    const text = buildDataContext({ ...data, documents: [d, trashed] }, NOW)
    expect(text).toContain('Documenti Markdown (1)')
    expect(text).toContain('Guida deploy')
    expect(text).toContain('Usare pnpm build')
    expect(text).toContain('tag ops')
    expect(text).not.toContain('Segreto cestinato')
  })
  it('include le email con i dati personali oscurati e ignora quelle nel cestino', () => {
    const e = {
      ...newEmail(),
      title: 'Risposta Rossi',
      subject: 'Conferma',
      draft: 'Scrivi a mario.rossi@example.it',
      result: 'Gentile Mario, scrivimi a mario.rossi@example.it',
    }
    const trashed = { ...newEmail(), title: 'Email cestinata', deletedAt: '2026-12-01T00:00:00Z' }
    const text = buildDataContext({ ...data, emails: [e, trashed] }, NOW)
    expect(text).toContain('Email (1)')
    expect(text).toContain('Risposta Rossi')
    expect(text).toContain('[EMAIL_1]')
    expect(text).not.toContain('mario.rossi@example.it')
    expect(text).not.toContain('Email cestinata')
  })
  it('esclude i gruppi di dati deselezionati e lo dichiara', () => {
    const base = { ...data, emails: [{ ...newEmail(), title: 'Risposta Rossi' }] }
    const all = buildDataContext(base, NOW)
    expect(all).toContain('## Task aperti')
    expect(all).toContain('## Email')
    expect(all).not.toContain('NON inclusi')
    const text = buildDataContext(base, NOW, undefined, {
      ...normalizeSources({}),
      tasks: false,
      emails: false,
      documents: false,
    })
    expect(text).not.toContain('## Task')
    expect(text).not.toContain('## Email')
    expect(text).not.toContain('## Documenti')
    expect(text).toContain('## Progetti')
    expect(text).toContain("NON inclusi per scelta dell'utente: task, documenti, email")
    expect(estimateTokens(text)).toBeLessThan(estimateTokens(all))
  })

  it('include solo gli elementi scelti e dichiara la selezione parziale', () => {
    const second = { ...newTask(), title: 'Altro task segreto' }
    const sprint = newSprint(project.id, { name: 'Sprint 12' })
    const base = { ...data, sprints: [sprint], tasks: [...data.tasks, second], notes: [note] }
    const text = buildDataContext(base, NOW, undefined, ALL_SOURCES, {
      tasks: [second.id],
      notes: [],
      sprints: [sprint.id],
    })
    expect(text).toContain('Altro task segreto')
    expect(text).not.toContain('Scrivere API')
    expect(text).not.toContain('Provare Playwright')
    expect(text).toContain('Sprint 12')
    // Il nome del progetto resta disponibile anche se i progetti non sono inclusi per intero.
    expect(text).toContain('task (1 su 3)')
    expect(text).toContain('note (0 su 1)')
    expect(text).toContain('vedi solo una selezione')
    // Senza selezione non compare nessun avviso di parzialità.
    expect(buildDataContext(base, NOW)).not.toContain('vedi solo una selezione')
  })

  it('i task scelti mantengono il nome del loro progetto anche con i progetti esclusi', () => {
    const text = buildDataContext(
      data,
      NOW,
      undefined,
      { ...ALL_SOURCES, projects: false },
      { tasks: [t.id] },
    )
    expect(text).toContain('progetto "Alfa"')
    expect(text).not.toContain('## Progetti')
  })

  it('pickableItems e groupCounts: elementi, etichette di gruppo e conteggi', () => {
    const items = pickableItems({
      ...data,
      tasks: [{ ...t, tags: ['ops'] }, done],
      sprints: [],
      emails: [{ ...newEmail(), title: 'Risposta Rossi' }],
    })
    expect(items.tasks.map((i) => i.label)).toEqual(['Scrivere API', 'Vecchio'])
    expect(items.tasks[0]?.facets).toEqual(['tag: ops', 'progetto: Alfa'])
    expect(items.emails[0]?.label).toBe('Risposta Rossi')
    expect(items.tasks.some((i) => i.label === 'Cestinato')).toBe(false)
    const counts = groupCounts({ ...data, tasks: [t, done] }, { tasks: [t.id, 'inesistente'] })
    expect(counts.tasks).toEqual({ shown: 1, total: 2 })
    expect(counts.notes).toEqual({ shown: 1, total: 1 })
  })

  it('normalizePicks scarta gruppi e valori non validi', () => {
    expect(normalizePicks({ tasks: ['a', 'a', 5, 'b'], boh: ['x'], notes: 'no' })).toEqual({
      tasks: ['a', 'b'],
    })
    expect(normalizePicks(undefined)).toEqual({})
  })

  it('normalizeSources completa i campi mancanti con "incluso"', () => {
    expect(normalizeSources(undefined)).toEqual(ALL_SOURCES)
    expect(normalizeSources({ notes: false, tasks: 'no' })).toEqual({ ...ALL_SOURCES, notes: false })
  })

  it('regge dati vecchi senza campi nuovi', () => {
    const old = { ...t, tags: undefined, subtasks: undefined, timeEntries: undefined } as never
    expect(() => buildDataContext({ ...data, tasks: [old] }, NOW)).not.toThrow()
  })
  it('il prompt di sistema dichiara la sola lettura', () => {
    expect(CHAT_SYSTEM).toMatch(/sola lettura/)
  })
})

describe('cronologia e contesto', () => {
  const file: ChatFile = {
    ...emptyChat(),
    summary: 'Parlato di Alfa.',
    messages: [
      { id: '1', role: 'user', content: 'Ciao', createdAt: 'a' },
      { id: '2', role: 'assistant', content: 'Eccomi', createdAt: 'b' },
      { id: '3', role: 'assistant', content: 'Avviso', createdAt: 'c', kind: 'notice' },
    ],
  }
  it('gli avvisi locali non fanno parte della conversazione', () => {
    expect(conversationOf(file).map((m) => m.id)).toEqual(['1', '2'])
    expect(transcript(file)).toContain('Riassunto precedente')
    expect(transcript(file)).not.toContain('Avviso')
  })
  it('/clear azzera tutto', () => {
    const cleared = applyClear({ ...file, id: 'c1', title: 'T' }, '2026-12-03T10:00:00Z')
    expect(cleared.messages).toEqual([])
    expect(cleared.summary).toBe('')
    expect(cleared.id).toBe('c1') // resta la stessa conversazione
  })
  it('il titolo è la prima domanda accorciata', () => {
    expect(chatTitle('  Ciao   a\ntutti ')).toBe('Ciao a tutti')
    expect(chatTitle('x'.repeat(80))).toHaveLength(50)
  })
  it('/compact sostituisce i messaggi con il riassunto', () => {
    const compact = applyCompact(file, '  Riassunto nuovo ', 'x')
    expect(compact.messages).toEqual([])
    expect(compact.summary).toBe('Riassunto nuovo')
  })
  it('segnala quando il contesto diventa grande', () => {
    expect(chatUsage(emptyChat(), 10_000).level).toBe('ok')
    expect(chatUsage(emptyChat(), 130_000).level).toBe('large')
    expect(chatUsage(emptyChat(), 180_000).level).toBe('full')
    expect(estimateTokens('a'.repeat(350))).toBe(100)
  })
})
